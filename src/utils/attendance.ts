/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Utilidades de asistencia y detección de no-shows (PSI-51).
 *
 * - `markNoShowAppointments`: marca automáticamente las citas `scheduled`
 *   cuya hora de inicio ya ha pasado (margen configurable, por defecto 2 h)
 *   como `no_show`. Idempotente: no revierte un no_show ya marcado.
 * - `getAttendanceStats`: devuelve estadísticas de asistencia por paciente
 *   para mostrar en la ficha y en el briefing pre-sesión.
 */

import type { Appointment } from "../types";
import { localDB } from "./localDB";

/** Margen por defecto en milisegundos (2 horas). */
export const DEFAULT_NOSHOW_MARGIN_MS = 2 * 60 * 60 * 1000;

export interface AttendanceStats {
  total: number;       // citas cerradas (completed + no_show)
  completed: number;   // asistidas
  noShows: number;     // no-shows
  canceled: number;    // canceladas (informativo, no cuenta)
  rate: number;        // % de asistencia (completed / total), 0-1
  level: "Alta" | "Media" | "Baja";
}

/**
 * Calcula las estadísticas de asistencia de un paciente.
 * Las citas canceladas con antelación se excluyen del cálculo.
 */
export function getAttendanceStats(
  patientId: string,
  appointments: Appointment[],
): AttendanceStats {
  const closed = appointments.filter(
    a => a.patientId === patientId && (a.status === "completed" || a.status === "no_show"),
  );
  const canceled = appointments.filter(
    a => a.patientId === patientId && a.status === "canceled",
  );

  const completed = closed.filter(a => a.status === "completed").length;
  const noShows = closed.filter(a => a.status === "no_show").length;
  const total = closed.length;
  const rate = total > 0 ? completed / total : 0;

  let level: "Alta" | "Media" | "Baja" = "Alta";
  if (total >= 2) {
    if (rate >= 0.85) level = "Alta";
    else if (rate >= 0.6) level = "Media";
    else level = "Baja";
  }

  return { total, completed, noShows, canceled: canceled.length, rate, level };
}

/**
 * Marca como `no_show` las citas `scheduled` cuya hora de inicio ya ha pasado
 * en más de `marginMs`. Idempotente (no cambia un no_show ya existente).
 * Devuelve el número de citas marcadas.
 */
export function markNoShowAppointments(
  marginMs: number = DEFAULT_NOSHOW_MARGIN_MS,
): number {
  const now = Date.now();
  const appointments = localDB.getAppointments() as Appointment[];
  let marked = 0;

  for (const app of appointments) {
    if (app.status !== "scheduled") continue;

    const startMs = new Date(`${app.date}T${app.time || "00:00"}:00`).getTime();
    if (now >= startMs + marginMs) {
      localDB.saveAppointment({ ...app, status: "no_show" });
      marked++;
    }
  }

  return marked;
}
