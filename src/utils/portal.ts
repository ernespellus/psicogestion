/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Lógica pura del portal mínimo del paciente (PSI-25): confirmar/cancelar/pedir
// cambio de UNA cita concreta mediante un token de un solo uso, sin sesión de
// Supabase (el token ES la autorización). 100% determinista, sin `node:crypto`
// ni Supabase — testeable con vitest e importable desde `server.ts` (mismo
// patrón que `src/utils/triage.ts`).
//
// Invariante del dominio (CLAUDE.md): cancelar una cita nunca la borra, solo
// cambia `status` a "canceled" (mismo flujo que cancelar desde la agenda).

export type TokenState = "valid" | "used" | "expired" | "not_found";
export type PortalAction = "confirm" | "cancel" | "reschedule";

const PORTAL_ACTIONS: PortalAction[] = ["confirm", "cancel", "reschedule"];

/** Clasifica una fila de token (o null si no existe) contra el instante actual. */
export function classifyToken(
  row: { used_at?: string | null; expires_at: string } | null,
  now: number,
): TokenState {
  if (!row) return "not_found";
  if (row.used_at) return "used";
  if (new Date(row.expires_at).getTime() <= now) return "expired";
  return "valid";
}

/**
 * Traduce la acción del paciente a la actualización de la cita.
 * - confirm/reschedule: no cambian `status` (se registran como notificación).
 * - cancel: `{status:"canceled"}` — mismo flujo que cancelar desde la agenda,
 *   NUNCA un borrado (invariante del proyecto).
 * Rechaza (idempotencia amable) actuar sobre citas ya `completed`/`canceled`.
 */
export function actionToAppointmentUpdate(
  action: PortalAction,
  currentStatus: string,
): { status?: "canceled"; rejected?: boolean } {
  if (currentStatus === "completed" || currentStatus === "canceled") {
    return { rejected: true };
  }
  if (action === "cancel") return { status: "canceled" };
  return {};
}

/** Datos MÍNIMOS que el portal expone: nunca id, dni, notas ni diagnósticos. */
export function toPortalView(
  appt: { patient_name: string; date: string; time: string; duration_minutes: number },
  clinicName?: string,
): { firstName: string; date: string; time: string; durationMinutes: number; clinicName?: string } {
  const firstName = (appt.patient_name || "").trim().split(/\s+/)[0] || "";
  return {
    firstName,
    date: appt.date,
    time: appt.time,
    durationMinutes: appt.duration_minutes,
    clinicName,
  };
}

export function isValidPortalAction(x: unknown): x is PortalAction {
  return typeof x === "string" && (PORTAL_ACTIONS as string[]).includes(x);
}
