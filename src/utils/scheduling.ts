/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Validación de solapamientos de agenda (regla de negocio: sin dos citas activas
// en el mismo tramo horario). Lógica pura y testeable, sin dependencias de UI.

import { Appointment } from "../types";

// Estados que ocupan agenda. Las citas canceladas, realizadas o no presentadas no bloquean.
const ACTIVE_STATUSES: Appointment["status"][] = ["scheduled", "in_progress"];

/** Convierte "HH:MM" a minutos desde medianoche. Devuelve NaN si es inválido. */
function timeToMinutes(time: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!m) return NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return NaN;
  return h * 60 + min;
}

export interface AppointmentInterval {
  id?: string;
  date: string;             // YYYY-MM-DD
  time: string;             // HH:MM
  durationMinutes: number;
}

/**
 * Devuelve la primera cita ACTIVA que solapa con la candidata, o null si no hay
 * conflicto. Dos citas pegadas (fin == inicio) NO se consideran solapadas.
 * Excluye la propia cita por id (para edición).
 */
export function findAppointmentConflict(
  candidate: AppointmentInterval,
  all: Appointment[],
): Appointment | null {
  const startA = timeToMinutes(candidate.time);
  if (Number.isNaN(startA) || !candidate.date || candidate.durationMinutes <= 0) {
    return null; // datos incompletos: la validación de campos requeridos va aparte
  }
  const endA = startA + candidate.durationMinutes;

  for (const other of all) {
    if (candidate.id && other.id === candidate.id) continue;       // misma cita
    if (!ACTIVE_STATUSES.includes(other.status)) continue;          // ignora canceladas/realizadas
    if (other.date !== candidate.date) continue;                   // distinto día

    const startB = timeToMinutes(other.time);
    if (Number.isNaN(startB)) continue;
    const endB = startB + (other.durationMinutes || 0);

    // Solapan si A empieza antes de que B termine y B empieza antes de que A termine.
    if (startA < endB && startB < endA) return other;
  }
  return null;
}

/** Mensaje legible para mostrar al usuario ante un conflicto. */
export function conflictMessage(conflict: Appointment): string {
  const endMin = timeToMinutes(conflict.time) + (conflict.durationMinutes || 0);
  const endH = String(Math.floor(endMin / 60)).padStart(2, "0");
  const endM = String(endMin % 60).padStart(2, "0");
  const fecha = new Date(conflict.date).toLocaleDateString("es-ES");
  return `Choca con la cita de ${conflict.patientName} el ${fecha} de ${conflict.time} a ${endH}:${endM}.`;
}

// =============================================================================
// Motor predictivo: sugerencia del próximo hueco según el historial del paciente
// =============================================================================

export interface PatientTendency {
  suggestedTime: string;   // "HH:MM" más frecuente en sus citas realizadas
  suggestedDate: Date;     // proyección de la próxima cita (nunca en el pasado)
  intervalDays: number;    // intervalo medio entre sesiones, en días
  intervalLabel: "Semanal" | "Quincenal" | "Mensual"; // etiqueta legible
}

/**
 * Analiza las citas REALIZADAS de un paciente y proyecta cuándo convendría su
 * próxima sesión: hora más habitual + intervalo medio entre sesiones. Heurística
 * pura y testeable. Devuelve null si no hay datos suficientes (< 2 citas).
 */
export function analyzePatientTendencies(
  patientId: string,
  allAppointments: Appointment[],
  today: Date = new Date(),
): PatientTendency | null {
  const patientApps = allAppointments
    .filter(a => a.patientId === patientId && a.status === "completed")
    .sort((a, b) => b.date.localeCompare(a.date)); // más recientes primero

  if (patientApps.length < 2) return null;

  // Hora más frecuente.
  const timeCounts = patientApps.reduce<Record<string, number>>((acc, curr) => {
    acc[curr.time] = (acc[curr.time] || 0) + 1;
    return acc;
  }, {});
  const suggestedTime = Object.keys(timeCounts).reduce((a, b) =>
    timeCounts[a] >= timeCounts[b] ? a : b,
  );

  // Intervalo medio entre sesiones (en días).
  const DAY = 1000 * 60 * 60 * 24;
  let totalDays = 0;
  for (let i = 0; i < patientApps.length - 1; i++) {
    const diff = Math.abs(new Date(patientApps[i].date).getTime() - new Date(patientApps[i + 1].date).getTime());
    totalDays += Math.ceil(diff / DAY);
  }
  const intervalDays = Math.max(1, Math.round(totalDays / (patientApps.length - 1)));

  // Proyección desde la última cita; si cae en el pasado, avanza por intervalos
  // hasta el primer hueco igual o posterior a hoy.
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const suggestedDate = new Date(patientApps[0].date);
  suggestedDate.setHours(0, 0, 0, 0);
  do {
    suggestedDate.setDate(suggestedDate.getDate() + intervalDays);
  } while (suggestedDate < startOfToday);

  const intervalLabel = intervalDays <= 8 ? "Semanal" : intervalDays <= 16 ? "Quincenal" : "Mensual";

  return { suggestedTime, suggestedDate, intervalDays, intervalLabel };
}

// =============================================================================
// Adherencia automática: % de asistencia sobre citas cerradas (realizadas vs.
// no presentadas) del paciente. Las citas programadas/en curso/canceladas con
// antelación no cuentan para el cálculo.
// =============================================================================

/**
 * Calcula la adherencia de un paciente a partir de su historial de citas
 * realizadas ("completed") y no presentadas ("no_show"). Devuelve null si no
 * hay datos suficientes (< 2 citas cerradas) para no pisar un valor manual.
 */
export function calculateAdherence(
  patientId: string,
  allAppointments: Appointment[],
): "Alta" | "Media" | "Baja" | null {
  const closed = allAppointments.filter(
    a => a.patientId === patientId && (a.status === "completed" || a.status === "no_show"),
  );
  if (closed.length < 2) return null;

  const attended = closed.filter(a => a.status === "completed").length;
  const rate = attended / closed.length;

  if (rate >= 0.85) return "Alta";
  if (rate >= 0.6) return "Media";
  return "Baja";
}

// =============================================================================
// Lista de espera: al cancelarse una cita, propone pacientes con cita futura
// en una franja horaria similar para adelantar su sesión al hueco liberado.
// =============================================================================

// Tolerancia horaria para considerar que una franja "encaja" con el hueco.
const PULL_FORWARD_TOLERANCE_MIN = 60;

/**
 * Devuelve hasta 3 citas PROGRAMADAS de otros pacientes, posteriores al hueco
 * liberado y en una franja horaria similar (±60 min), candidatas a adelantarse.
 * Una por paciente (su cita futura más próxima). Pura y testeable.
 */
export function findPullForwardCandidates(
  freed: Appointment,
  all: Appointment[],
  today: Date = new Date(),
): Appointment[] {
  const freedStart = timeToMinutes(freed.time);
  if (Number.isNaN(freedStart)) return [];

  // Solo tiene sentido si el hueco liberado aún no ha pasado.
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  if (freed.date < todayStr) return [];

  const seenPatients = new Set<string>();
  return all
    .filter(a =>
      a.status === "scheduled" &&
      a.id !== freed.id &&
      a.patientId !== freed.patientId &&
      a.date > freed.date &&
      Math.abs(timeToMinutes(a.time) - freedStart) <= PULL_FORWARD_TOLERANCE_MIN,
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
    .filter(a => {
      if (seenPatients.has(a.patientId)) return false; // solo la más próxima por paciente
      seenPatients.add(a.patientId);
      return true;
    })
    .slice(0, 3);
}
