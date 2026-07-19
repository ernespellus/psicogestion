/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Motor de sincronización offline-first.
//
// Estrategia (last-write-wins, con la caché local como fuente para la UI):
//   1. flushOutbox(): empuja a Supabase las mutaciones locales pendientes.
//   2. pullAll():     descarga el estado autoritativo y lo MEZCLA en la caché
//                     local (upsert, sin borrar registros locales no confirmados).
//
// La app funciona igual sin conexión: todo se lee/escribe en localDB y las
// operaciones quedan encoladas en el outbox hasta que vuelve la conectividad.

import { supabase, supabaseEnabled, getUserId } from "./supabaseClient";
import { localDB, OutboxOp, SyncError } from "../utils/localDB";
import { redactError } from "../utils/logSafety";
import {
  patientToRow, noteToRow, appointmentToRow, invoiceToRow, reportToRow,
  templateToRow, notificationToRow, genogramToRow, auditToRow,
  rowToPatient, rowToNote, rowToAppointment, rowToInvoice, rowToReport,
  rowToTemplate, rowToNotification, rowToGenogram, rowToAudit, rowToPortalToken,
  suggestionFeedbackToRow, rowToSuggestionFeedback,
  contactTaskToRow, rowToContactTask,
  referralAuditToRow, rowToReferralAudit,
  emaEntryToRow, rowToEmaEntry,
  expenseToRow, rowToExpense,
  sessionPackToRow, rowToSessionPack,
} from "./mappers";

let syncing = false;
let started = false;

const MAX_RETRIES = 10;

// ---------------------------------------------------------------------------
// Construye la fila a subir leyendo el estado actual de la caché local.
// ---------------------------------------------------------------------------
function buildRow(table: string, id: string, ownerId: string): Record<string, any> | null {
  switch (table) {
    case "patients": {
      const p = localDB.getPatients().find(x => x.id === id);
      return p ? { ...patientToRow(p), owner_id: ownerId } : null;
    }
    case "session_notes": {
      const n = localDB.getSessionNotes().find(x => x.id === id);
      return n ? { ...noteToRow(n), owner_id: ownerId } : null;
    }
    case "appointments": {
      const a = localDB.getAppointments().find(x => x.id === id);
      return a ? { ...appointmentToRow(a), owner_id: ownerId } : null;
    }
    case "invoices": {
      const i = localDB.getInvoices().find(x => x.id === id);
      return i ? { ...invoiceToRow(i), owner_id: ownerId } : null;
    }
    case "expenses": {
      const e = localDB.getExpenses().find(x => x.id === id);
      return e ? { ...expenseToRow(e), owner_id: ownerId } : null;
    }
    case "session_packs": {
      const p = localDB.getSessionPacks().find(x => x.id === id);
      return p ? { ...sessionPackToRow(p), owner_id: ownerId } : null;
    }
    case "reports": {
      const r = localDB.getReports().find(x => x.id === id);
      return r ? { ...reportToRow(r), owner_id: ownerId } : null;
    }
    case "templates": {
      const t = localDB.getTemplates().find(x => x.id === id);
      return t ? { ...templateToRow(t), owner_id: ownerId } : null;
    }
    case "notifications": {
      const nt = localDB.getNotifications().find(x => x.id === id);
      return nt ? { ...notificationToRow(nt), owner_id: ownerId } : null;
    }
    case "genograms": {
      // genograms se identifican por patient_id
      const g = localDB.getGenogram(id);
      return { ...genogramToRow(g), owner_id: ownerId };
    }
    case "audit_logs": {
      const a = localDB.getAuditLogs().find(x => x.id === id);
      return a ? { ...auditToRow(a), owner_id: ownerId } : null;
    }
    case "suggestion_feedback": {
      const f = localDB.getSuggestionFeedback().find(x => x.id === id);
      return f ? { ...suggestionFeedbackToRow(f), owner_id: ownerId } : null;
    }
    case "ema_entries": {
      const e = localDB.getAllEmaEntries().find(x => x.id === id);
      return e ? { ...emaEntryToRow(e), owner_id: ownerId } : null;
    }
    default:
      return null;
  }
}

const conflictKeyFor = (table: string) => (table === "genograms" ? "patient_id" : "id");

// ---------------------------------------------------------------------------
// Clasificación de errores de push (PSI-56).
// Un rechazo por integridad (23xxx: exclusion/unique/fk…) o por RLS (42501) es
// PERMANENTE: reintentar la misma fila fallará siempre. Todo lo demás (red,
// timeouts, 5xx, errores sin code) se trata como transitorio — clasificar de
// más un corte de red descartaría datos.
// ---------------------------------------------------------------------------
export function isPermanentSyncError(err: unknown): boolean {
  const code = (err as { code?: unknown } | null | undefined)?.code;
  if (typeof code !== "string") return false;
  return code.startsWith("23") || code === "42501";
}

/**
 * Convierte un rechazo permanente en un `SyncError` legible para el
 * profesional. El mensaje NUNCA incluye `err.message` crudo ni datos de la
 * fila (podrían contener PII); solo texto fijo por tipo de error.
 */
export function humanizeSyncError(op: OutboxOp, err: unknown): SyncError {
  const pgCode = String((err as { code?: unknown } | null | undefined)?.code ?? "");
  let code = "CONSTRAINT_VIOLATION";
  let message = "Un cambio quedó sin guardar porque la base de datos lo rechazó. Revisa el registro y vuelve a editarlo.";
  if (pgCode === "23P01" && op.table === "appointments") {
    code = "APPOINTMENT_OVERLAP";
    message = "Una cita quedó sin guardar porque solapa con otra en la agenda. Ábrela y cámbiala de hora.";
  } else if (pgCode === "42501") {
    code = "PERMISSION_DENIED";
    message = "Un cambio quedó sin guardar por falta de permisos en el servidor. Revisa la sesión.";
  }
  return { table: op.table, id: op.id, code, message, ts: Date.now() };
}

// ---------------------------------------------------------------------------
// PUSH: vacía el outbox contra Supabase
// ---------------------------------------------------------------------------
async function flushOutbox(ownerId: string): Promise<void> {
  if (!supabase) return;
  const ops = localDB.getOutbox();
  if (ops.length === 0) return;

  const done: OutboxOp[] = [];
  for (const op of ops) {
    // Descarta ops permanentemente fallidas en lugar de reintentar para siempre.
    if ((op.retries ?? 0) >= MAX_RETRIES) {
      console.error(`[sync] descartando op permanentemente fallida (${MAX_RETRIES} intentos): ${op.table}/${op.id}`);
      done.push(op);
      continue;
    }
    try {
      if (op.op === "delete") {
        const col = conflictKeyFor(op.table);
        const { error } = await supabase.from(op.table).delete().eq(col, op.id);
        if (error) throw error;
      } else {
        const row = buildRow(op.table, op.id, ownerId);
        if (row) {
          const { error } = await supabase
            .from(op.table)
            .upsert(row, { onConflict: conflictKeyFor(op.table) });
          if (error) throw error;
        }
      }
      done.push(op);
    } catch (err) {
      if (isPermanentSyncError(err)) {
        // Rechazo por constraint/RLS: reintentar es inútil. Se retira la op
        // (dead-letter) y se registra un SyncError sin PII para avisar en el
        // badge. El registro local NO se borra: el profesional lo corrige y
        // la nueva edición re-encola la op (enqueue limpia el SyncError).
        const syncError = humanizeSyncError(op, err);
        localDB.recordSyncError(syncError);
        done.push(op);
        console.warn(`[sync] rechazo permanente ${op.table}/${op.id}: ${syncError.code}`);
      } else {
        // Transitorio: incrementa el contador de reintentos y deja la op en el outbox.
        localDB.incrementOutboxRetries(op);
        console.warn(`[sync] fallo subiendo ${op.table}/${op.id} (intento ${(op.retries ?? 0) + 1}/${MAX_RETRIES}):`, redactError(err));
      }
    }
  }
  if (done.length) localDB.removeFromOutbox(done);
}

// ---------------------------------------------------------------------------
// PULL: descarga el estado remoto y lo mezcla en la caché local
// ---------------------------------------------------------------------------
async function pullTable(
  table: string,
  mapRow: (r: any) => any,
  save: (obj: any) => void,
): Promise<void> {
  if (!supabase) return;
  const { data, error } = await supabase.from(table).select("*");
  if (error) { console.warn(`[sync] fallo descargando ${table}:`, error); return; }

  // No machacar registros que tienen una op pendiente en el outbox:
  // la versión local es más reciente y se subirá en el próximo flush.
  const idKey = conflictKeyFor(table);
  const pendingIds = new Set(
    localDB.getOutbox()
      .filter(o => o.table === table)
      .map(o => o.id)
  );

  localDB.applyRemote(() => {
    (data || []).forEach(r => {
      if (!pendingIds.has(r[idKey])) {
        save(mapRow(r));
      }
    });
  });
}

async function pullAll(): Promise<void> {
  await pullTable("patients", rowToPatient, p => localDB.savePatient(p));
  await pullTable("session_notes", rowToNote, n => localDB.saveSessionNote(n));
  await pullTable("appointments", rowToAppointment, a => localDB.saveAppointment(a));
  await pullTable("invoices", rowToInvoice, i => localDB.saveInvoice(i));
  await pullTable("reports", rowToReport, r => localDB.saveReport(r));
  await pullTable("templates", rowToTemplate, t => localDB.saveTemplate(t));
  await pullTable("notifications", rowToNotification, n => localDB.saveNotification(n));
  await pullTable("genograms", rowToGenogram, g => localDB.saveGenogram(g));
  await pullTable("audit_logs", rowToAudit, a => localDB.upsertAuditLog(a));
  // Solo lectura: el cliente no genera ni borra tokens del portal en v1 (los
  // crea el servidor al enviar el recordatorio); por eso no está en `buildRow`
  // ni en `RECONCILABLE`.
  await pullTable("portal_tokens", rowToPortalToken, t => localDB.savePortalToken(t));
  await pullTable("suggestion_feedback", rowToSuggestionFeedback, f => localDB.upsertSuggestionFeedback(f));
  await pullTable("contact_tasks", rowToContactTask, t => localDB.saveContactTask(t));
  await pullTable("referral_audit", rowToReferralAudit, a => localDB.saveReferralAuditEntry(a));
  await pullTable("ema_entries", rowToEmaEntry, e => localDB.saveEmaEntry(e));
  await pullTable("expenses", rowToExpense, e => localDB.saveExpense(e));
  await pullTable("session_packs", rowToSessionPack, p => localDB.saveSessionPack(p));
  materializeAssessmentResults();
  await reconcileDeletions();
}

// ---------------------------------------------------------------------------
// MATERIALIZACIÓN DE RESULTADOS DE ESCALAS AUTOADMINISTRADAS (PSI-26)
//
// El servidor NUNCA escribe directamente en `patients.past_evaluations`
// (evitaría la misma clase de carrera last-write-wins sobre un agregado jsonb
// propiedad del cliente que ya se corrigió en PSI-21). En su lugar guarda el
// resultado calculado en `portal_tokens.meta` (tabla de solo-lectura del
// cliente). Aquí, tras cada pull, el cliente del profesional busca tokens de
// `purpose:"assessment"` ya usados con `meta.result` y rellena la
// `PastEvaluation` pendiente (`meta.evaluationId`) que se pre-creó al enviar
// la escala. 100% cliente, idempotente (no re-procesa un token ya marcado ni
// una evaluación ya `pasado`).
// ---------------------------------------------------------------------------
export function materializeAssessmentResults(): void {
  const tokens = localDB.getPortalTokens();
  const materialized = new Set(localDB.getMaterializedAssessmentIds());

  for (const token of tokens) {
    if (token.purpose !== "assessment") continue;
    if (!token.usedAt) continue;
    if (materialized.has(token.id)) continue;
    if (!token.meta?.result || !token.meta.evaluationId) continue;

    const patient = localDB.getPatients().find(p => p.id === token.patientId);
    const evaluation = patient?.pastEvaluations?.find(e => e.id === token.meta!.evaluationId);

    if (patient && evaluation && evaluation.status !== "pasado") {
      const updatedPatient = {
        ...patient,
        pastEvaluations: (patient.pastEvaluations || []).map(e =>
          e.id === evaluation.id
            ? { ...e, status: "pasado" as const, results: [token.meta!.result!] }
            : e
        ),
      };
      localDB.savePatient(updatedPatient);
    }
    // Siempre se marca, exista o no la evaluación (evita reprocesar en bucle).
    localDB.markAssessmentMaterialized(token.id);
  }
}

// ---------------------------------------------------------------------------
// PROPAGACIÓN DE BORRADOS (tombstones del lado cliente)
// El pull anterior solo hace upsert; no elimina en local lo borrado en remoto.
// Aquí, para cada tabla con borrado, comparamos los ids remotos con los que
// alguna vez confirmamos en Supabase (`getSyncedIds`). Si un registro estaba
// sincronizado y ya no existe en remoto (y no está pendiente de subir), es que
// se borró en otro dispositivo → lo eliminamos también en local.
// No se toca lo que nunca se sincronizó (datos de ejemplo o creados offline).
// ---------------------------------------------------------------------------
const RECONCILABLE: { table: string; list: () => { id: string }[]; del: (id: string) => void }[] = [
  { table: "patients",      list: () => localDB.getPatients(),      del: id => localDB.deletePatient(id) },
  { table: "session_notes", list: () => localDB.getSessionNotes(),  del: id => localDB.deleteSessionNote(id) },
  { table: "appointments",  list: () => localDB.getAppointments(),  del: id => localDB.deleteAppointment(id) },
  { table: "invoices",      list: () => localDB.getInvoices(),      del: id => localDB.deleteInvoice(id) },
  { table: "reports",       list: () => localDB.getReports(),       del: id => localDB.deleteReport(id) },
  { table: "templates",     list: () => localDB.getTemplates(),     del: id => localDB.deleteTemplate(id) },
  { table: "expenses",      list: () => localDB.getExpenses(),      del: id => localDB.deleteExpense(id) },
  { table: "session_packs", list: () => localDB.getSessionPacks(), del: id => localDB.deleteSessionPack(id) },
];

async function reconcileDeletions(): Promise<void> {
  if (!supabase) return;
  for (const t of RECONCILABLE) {
    const { data, error } = await supabase.from(t.table).select("id");
    if (error) { console.warn(`[sync] reconcile ${t.table}:`, error); continue; }
    const remoteIds = new Set<string>((data || []).map((r: any) => r.id));
    const known = new Set(localDB.getSyncedIds(t.table));
    const pending = new Set(localDB.getOutbox().filter(o => o.table === t.table).map(o => o.id));
    localDB.applyRemote(() => {
      for (const local of t.list()) {
        if (known.has(local.id) && !remoteIds.has(local.id) && !pending.has(local.id)) {
          t.del(local.id); // borrado en remoto: propagar a local
        }
      }
    });
    // La "verdad" remota actual pasa a ser el conjunto conocido para el próximo ciclo.
    localDB.setSyncedIds(t.table, [...remoteIds]);
  }
}

// ---------------------------------------------------------------------------
// AJUSTES (app_settings) — fila única por usuario
// ---------------------------------------------------------------------------
async function syncSettings(ownerId: string): Promise<void> {
  if (!supabase) return;
  const local = localDB.getSettings();
  // Sube los ajustes locales (incluida la política de retención)
  await supabase.from("app_settings").upsert({
    user_id: ownerId,
    retention_years: local.retentionYears,
    session_duration_min: local.sessionDurationMin,
    clinic_name: local.clinicName || null,
    collegiate_number: local.collegiateNumber || null,
    default_session_price: local.defaultSessionPrice ?? 60,
    work_day_start_hour: local.workDayStartHour ?? 9,
    work_day_end_hour: local.workDayEndHour ?? 20,
    work_days: local.workDays ?? [1, 2, 3, 4, 5],
    custom_field_keys: local.customFieldKeys ?? [],
  }, { onConflict: "user_id" });
  // Y descarga la versión autoritativa
  const { data } = await supabase.from("app_settings").select("*").eq("user_id", ownerId).maybeSingle();
  if (data) {
    localDB.saveSettings({
      retentionYears: data.retention_years,
      sessionDurationMin: data.session_duration_min,
      clinicName: data.clinic_name ?? undefined,
      collegiateNumber: data.collegiate_number ?? undefined,
      defaultSessionPrice: data.default_session_price != null ? Number(data.default_session_price) : undefined,
      workDayStartHour: data.work_day_start_hour ?? undefined,
      workDayEndHour: data.work_day_end_hour ?? undefined,
      workDays: data.work_days ?? undefined,
      customFieldKeys: data.custom_field_keys && data.custom_field_keys.length > 0 ? data.custom_field_keys : undefined,
    });
  }
}

// ---------------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------------
export async function syncNow(): Promise<void> {
  if (!supabaseEnabled || syncing || !navigator.onLine) return;
  const ownerId = await getUserId();
  if (!ownerId) return; // sin sesión: seguimos en modo local
  syncing = true;
  try {
    await flushOutbox(ownerId);
    await pullAll();
    await syncSettings(ownerId);
  } catch (err) {
    console.warn("[sync] ciclo interrumpido:", err);
  } finally {
    syncing = false;
  }
}

// Suscripción realtime (opcional). Si Supabase tiene la replicación activada,
// cualquier cambio remoto (incluidos borrados hechos en otro dispositivo)
// dispara un syncNow() y se refleja sin recargar manualmente. Es best-effort:
// si realtime no está habilitado en el proyecto, el polling de 30s sigue cubriendo.
let realtimeSubscribed = false;
function subscribeRealtime(): void {
  if (!supabase || realtimeSubscribed) return;
  realtimeSubscribed = true;
  try {
    supabase
      .channel("psico-db-changes")
      .on("postgres_changes", { event: "*", schema: "public" }, () => { syncNow(); })
      .subscribe();
  } catch (err) {
    console.warn("[sync] realtime no disponible, se usa polling:", err);
  }
}

/** Arranca la sincronización periódica y por eventos (llamar una vez al inicio). */
export function startSync(): void {
  if (started || !supabaseEnabled) return;
  started = true;
  syncNow();
  subscribeRealtime();
  window.addEventListener("online", () => syncNow());
  setInterval(() => syncNow(), 30_000); // cada 30s cuando hay conexión
  // Re-sincroniza al recuperar el foco de la pestaña
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") syncNow();
  });
}

export function pendingSyncCount(): number {
  return localDB.getOutbox().length;
}

/** Rechazos permanentes registrados (dead-letter), para el badge de estado. */
export function getSyncErrors(): SyncError[] {
  return localDB.getSyncErrors();
}

/** Descarta un error de sync ya atendido por el profesional. */
export function dismissSyncError(table: string, id: string): void {
  localDB.clearSyncError(table, id);
}

/** Indica si la sincronización con Supabase está configurada (env presentes). */
export function isSyncEnabled(): boolean {
  return supabaseEnabled;
}

/** Indica si hay un ciclo de sincronización en curso ahora mismo. */
export function isSyncing(): boolean {
  return syncing;
}
