/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Lógica pura del EMA — Ecological Momentary Assessment (PSI-34).
// Funciones deterministas que no acceden a red ni a localStorage.

import { EmaEntry, EmaConfig, EmaStreakAlert, Appointment } from "../types";

/** Valor por defecto de la configuración EMA (ítems estándar del diario). */
export const DEFAULT_EMA_CONFIG: EmaConfig = {
  enabled: false,
  items: [
    { id: "mood", type: "mood", label: "¿Cómo te sientes hoy?", min: 1, max: 10, required: true },
    { id: "sleep", type: "sleep", label: "Horas de sueño", min: 0, max: 24 },
    { id: "anxiety", type: "anxiety", label: "Nivel de ansiedad", min: 1, max: 10 },
    { id: "free_text", type: "free_text", label: "Notas libres (opcional)" },
  ],
  moodThreshold: 4,        // ánimo ≤ 4 = día malo
  anxietyThreshold: 7,     // ansiedad ≥ 7 = día malo
  streakDays: 3,           // 3 días consecutivos → aviso
};

/**
 * Determina si una entrada EMA es un "día malo" según la configuración.
 * - Ánimo bajo: mood ≤ moodThreshold
 * - Ansiedad alta: anxiety ≥ anxietyThreshold
 */
export function isBadDay(entry: EmaEntry, config: EmaConfig): boolean {
  if (entry.mood <= config.moodThreshold) return true;
  if (entry.anxiety !== undefined && entry.anxiety >= config.anxietyThreshold) return true;
  return false;
}

/**
 * Cuenta días consecutivos malos al final de la serie (orden descending).
 * Devuelve 0 si el último día no es malo.
 */
export function countBadStreak(entries: EmaEntry[], config: EmaConfig): number {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  let streak = 0;
  for (const entry of sorted) {
    if (isBadDay(entry, config)) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

/**
 * Genera un aviso de streak si el paciente acumula streakDays días malos
 * consecutivos. Null si no hay alerta activa.
 */
export function buildEmaStreakAlert(
  entries: EmaEntry[],
  config: EmaConfig,
  patientName: string,
): EmaStreakAlert | null {
  const streak = countBadStreak(entries, config);
  if (streak < config.streakDays) return null;

  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  // Recorrer desde el más reciente: actualizar `since` con cada día malo.
  // Si encontramos un día bueno, seguimos iterando (no break) para encontrar
  // el día malo más antiguo de la racha actual (el que está justo tras el buen día).
  let since = "";
  for (const entry of sorted) {
    if (isBadDay(entry, config)) {
      since = entry.date; // seguir actualizando hasta el más antiguo de la racha
    } else if (since) {
      // Ya teníamos streak y encontramos un buen día: la racha está rota.
      break;
    }
  }

  // Determinar el tipo: si hay ansiedad, es ansiedad; si solo hay ánimo bajo, es mood
  const lastEntry = sorted[0];
  const type: "mood" | "anxiety" =
    lastEntry.anxiety !== undefined && lastEntry.anxiety >= config.anxietyThreshold
      ? "anxiety"
      : "mood";

  return {
    patientId: entries[0].patientId,
    patientName,
    streak,
    threshold: type === "mood" ? config.moodThreshold : config.anxietyThreshold,
    type,
    since,
  };
}

/**
 * Devuelve las entradas EMA de los últimos 7 días (incluyendo hoy) para
 * un paciente dado. Serie ordenada ascendente por fecha para gráficos.
 */
export function getWeekEntries(entries: EmaEntry[], todayISO: string): EmaEntry[] {
  const msPerDay = 86400_000;
  const cutoff = new Date(todayISO).getTime() - 7 * msPerDay;
  const cutoffISO = new Date(cutoff).toISOString().slice(0, 10);
  return entries
    .filter(e => e.patientId === entries[0]?.patientId && e.date >= cutoffISO && e.date <= todayISO)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Ítems por defecto del diario para un paciente nuevo.
 * Incluye ánimo 1-10, sueño (horas), ansiedad 1-10, notas libres.
 */
export function buildDefaultEmaItems() {
  return [...DEFAULT_EMA_CONFIG.items];
}

/**
 * Datos de cruce: fechas de eventos (citas, tareas) superpuestos a la
 * serie EMA para el gráfico semanal.
 */
export interface EmaEventMarker {
  date: string; // YYYY-MM-DD
  type: "appointment" | "task";
  label: string;
}

/**
 * Obtiene marcadores de eventos para los últimos 7 días.
 * Solo incluye eventos que el paciente conoce (citas confirmadas/completadas).
 */
export function getEmaEventMarkers(
  entries: EmaEntry[],
  appointments: Appointment[],
  todayISO: string,
): EmaEventMarker[] {
  const patientId = entries[0]?.patientId;
  if (!patientId) return [];

  const msPerDay = 86400_000;
  const cutoff = new Date(new Date(todayISO).getTime() - 6 * msPerDay).toISOString().slice(0, 10);
  const markers: EmaEventMarker[] = [];

  // Citas en el rango de 7 días
  for (const appt of appointments) {
    if (appt.patientId !== patientId) continue;
    if (appt.date < cutoff || appt.date > todayISO) continue;
    if (appt.status === "canceled") continue;
    markers.push({ date: appt.date, type: "appointment", label: `Cita: ${appt.notes || appt.time}` });
  }

  return markers.sort((a, b) => a.date.localeCompare(b.date));
}
