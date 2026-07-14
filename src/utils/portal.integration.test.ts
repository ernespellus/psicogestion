/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Test de integración del flujo completo del portal del paciente (PSI-25).
//
// `server.ts` no es importable en tests (llama a `startServer()` al cargar el
// módulo y crea `supabaseAdmin` desde variables de entorno reales). Por eso,
// siguiendo el patrón sugerido por el diseño aprobado del ticket ("supabaseAdmin
// mockeado, objeto con from().update().eq() en memoria"), este test reproduce
// EXACTAMENTE la secuencia de los endpoints `GET/POST /api/portal/appointment/:token`
// de `server.ts` sobre un almacén en memoria, usando las mismas funciones puras
// (`classifyToken`, `actionToAppointmentUpdate`, `toPortalView`,
// `isValidPortalAction`) que usa el servidor. Verifica: un-solo-uso atómico,
// aislamiento entre pacientes/citas (el body nunca elige la cita), y los
// estados amables ante token usado/caducado.

import { describe, it, expect, beforeEach } from "vitest";
import { classifyToken, actionToAppointmentUpdate, toPortalView, isValidPortalAction, PortalAction } from "./portal";

interface PortalTokenRow {
  id: string;
  owner_id: string;
  token: string;
  patient_id: string;
  appointment_id: string;
  purpose: string;
  expires_at: string;
  used_at: string | null;
  action: string | null;
}

interface AppointmentRow {
  id: string;
  patient_name: string;
  date: string;
  time: string;
  duration_minutes: number;
  status: string;
}

// --- "Base de datos" en memoria (equivalente mínimo de supabaseAdmin) -------
let portalTokens: PortalTokenRow[];
let appointments: AppointmentRow[];
let notifications: { id: string; message: string; type: string }[];
let auditLogs: { id: string; action: string; patient_id: string }[];

function seed() {
  portalTokens = [
    {
      id: "tok-1", owner_id: "owner-1", token: "secreto-valido",
      patient_id: "pat-1", appointment_id: "appt-1", purpose: "appointment_confirm",
      expires_at: "2026-07-20T00:00:00.000Z", used_at: null, action: null,
    },
    {
      id: "tok-2", owner_id: "owner-1", token: "secreto-caducado",
      patient_id: "pat-1", appointment_id: "appt-1", purpose: "appointment_confirm",
      expires_at: "2020-01-01T00:00:00.000Z", used_at: null, action: null,
    },
  ];
  appointments = [
    { id: "appt-1", patient_name: "Sofía Martínez Ruiz", date: "2026-07-20", time: "10:00", duration_minutes: 50, status: "scheduled" },
    { id: "appt-2", patient_name: "Alejandro Gómez", date: "2026-07-21", time: "09:00", duration_minutes: 50, status: "scheduled" },
  ];
  notifications = [];
  auditLogs = [];
}

const NOW = new Date("2026-07-14T12:00:00.000Z").getTime();

/** Replica GET /api/portal/appointment/:token (server.ts). */
function handleGet(token: string) {
  const row = portalTokens.find(t => t.token === token) || null;
  const state = classifyToken(row, NOW);
  if (state !== "valid") return { state };
  const appt = appointments.find(a => a.id === row!.appointment_id);
  if (!appt) return { state: "not_found" };
  return { state: "valid", data: toPortalView(appt), action: null };
}

/** Replica POST /api/portal/appointment/:token (server.ts): claim atómico. */
function handlePost(token: string, body: { action?: unknown; patientId?: string; appointmentId?: string }) {
  if (!isValidPortalAction(body.action)) return { status: 400, body: { code: "BAD_ACTION" } };
  const action = body.action as PortalAction;

  // Un-solo-uso atómico: solo reclama si used_at is null Y expires_at > now.
  const row = portalTokens.find(t => t.token === token && t.used_at === null && new Date(t.expires_at).getTime() > NOW);
  if (!row) {
    const existing = portalTokens.find(t => t.token === token) || null;
    const state = classifyToken(existing, NOW);
    return { status: 200, body: { state: state === "valid" ? "used" : state } };
  }
  row.used_at = new Date(NOW).toISOString();
  row.action = action;

  // La cita SIEMPRE se deriva del token — cualquier patientId/appointmentId
  // del body (potencialmente de otro paciente) se ignora por completo.
  const appt = appointments.find(a => a.id === row.appointment_id)!;

  const upd = actionToAppointmentUpdate(action, appt.status);
  if (upd.rejected) return { status: 200, body: { state: "valid", info: "already_resolved" } };
  if (upd.status) appt.status = upd.status;

  auditLogs.push({ id: `audit-${auditLogs.length}`, action: `portal_cita_${action}`, patient_id: row.patient_id });
  notifications.push({ id: `notif-portal-${appt.id}-${action}`, message: `${appt.patient_name} ha actuado vía portal`, type: "portal_action" });

  return { status: 200, body: { state: "ok", action } };
}

describe("Portal del paciente — flujo e2e (token de un solo uso)", () => {
  beforeEach(seed);

  it("token válido: POST confirm marca used_at, no cambia el status y genera notificación portal_action", () => {
    const res = handlePost("secreto-valido", { action: "confirm" });
    expect(res.body).toEqual({ state: "ok", action: "confirm" });
    expect(appointments.find(a => a.id === "appt-1")!.status).toBe("scheduled");
    expect(portalTokens.find(t => t.token === "secreto-valido")!.used_at).not.toBeNull();
    expect(notifications).toHaveLength(1);
    expect(notifications[0].type).toBe("portal_action");
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].action).toBe("portal_cita_confirm");
  });

  it("token válido: POST cancel cambia el status a canceled (nunca borra la cita)", () => {
    handlePost("secreto-valido", { action: "cancel" });
    expect(appointments.find(a => a.id === "appt-1")!.status).toBe("canceled");
    expect(appointments).toHaveLength(2); // la cita sigue existiendo: baja lógica, no borrado
  });

  it("segundo POST con el mismo token ya usado devuelve state=used", () => {
    handlePost("secreto-valido", { action: "confirm" });
    const second = handlePost("secreto-valido", { action: "cancel" });
    expect(second.body).toEqual({ state: "used" });
    // La segunda petición no debe haber cambiado el status tras el primer confirm.
    expect(appointments.find(a => a.id === "appt-1")!.status).toBe("scheduled");
  });

  it("token caducado devuelve state=expired en GET y en POST", () => {
    expect(handleGet("secreto-caducado")).toEqual({ state: "expired" });
    expect(handlePost("secreto-caducado", { action: "confirm" }).body).toEqual({ state: "expired" });
  });

  it("token inexistente devuelve state=not_found sin filtrar detalles", () => {
    expect(handleGet("no-existe")).toEqual({ state: "not_found" });
  });

  it("aislamiento: patientId/appointmentId ajenos en el body se ignoran; solo afecta a la cita del token", () => {
    const res = handlePost("secreto-valido", { action: "cancel", patientId: "pat-OTRO", appointmentId: "appt-2" });
    expect(res.body).toEqual({ state: "ok", action: "cancel" });
    // La cita del token (appt-1) se cancela...
    expect(appointments.find(a => a.id === "appt-1")!.status).toBe("canceled");
    // ...y la cita ajena mencionada en el body permanece intacta.
    expect(appointments.find(a => a.id === "appt-2")!.status).toBe("scheduled");
  });

  it("GET nunca expone patientId/dni/notas: solo firstName/date/time/duration", () => {
    const res = handleGet("secreto-valido") as { state: string; data: Record<string, unknown> };
    expect(Object.keys(res.data).sort()).toEqual(["clinicName", "date", "durationMinutes", "firstName", "time"]);
    expect(res.data.firstName).toBe("Sofía");
  });

  it("acción sobre cita ya completed se rechaza amablemente (already_resolved)", () => {
    appointments.find(a => a.id === "appt-1")!.status = "completed";
    const res = handlePost("secreto-valido", { action: "cancel" });
    expect(res.body).toEqual({ state: "valid", info: "already_resolved" });
  });

  it("acción inválida devuelve 400", () => {
    const res = handlePost("secreto-valido", { action: "borrar" });
    expect(res.status).toBe(400);
  });
});
