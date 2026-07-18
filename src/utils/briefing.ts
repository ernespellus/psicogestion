/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Lógica pura del briefing pre-sesión (PSI-29): agrega en un único objeto todo
// lo que el terapeuta necesita revisar antes de abrir la puerta de consulta.
// Se calcula al abrir el modal (`SessionBriefing.tsx`) y NUNCA se persiste.
//
// La nota clínica más reciente está cifrada (RGPD Art. 9): esta función NUNCA
// descifra nada. Recibe el contenido ya descifrado (o null si aún no se ha
// descifrado / no hay nota) como parámetro, igual que hace `PatientDetailsPage`
// con `decryptText` antes de pintar.

import { Patient, SessionNote, Invoice, PastEvaluation, TreatmentObjective, EmaEntry, EmaConfig } from "../types";
import { isEvaluationOverdue, sortPendingEvaluations } from "./evaluations";
import { countBadStreak, getWeekEntries } from "./ema";

// Mismo umbral que `localDB.checkClinicalDecline` (PSI-15): caída de >= 3
// puntos de evolución entre sesiones consecutivas dispara la alerta.
const DECLINE_THRESHOLD = 3;

export interface BriefingLastNote {
  date: string;
  title: string;
  durationMinutes: number;
  evolutionScore: number;
  /** Contenido ya descifrado, provisto por el llamador. `null` = aún sin descifrar. */
  summary: string | null;
}

export interface BriefingEvolution {
  /** Puntuaciones de evolución de hasta las últimas 3 notas, orden cronológico ascendente. */
  recentScores: number[];
  trend: "mejora" | "empeora" | "estable" | null;
  /** Delta entre la más reciente y la más antigua de las consideradas. */
  delta: number | null;
}

export interface BriefingObjectives {
  pending: number;
  inProgress: number;
  achieved: number;
  items: TreatmentObjective[];
}

export interface BriefingEvaluations {
  overdue: PastEvaluation[];
  upcoming: PastEvaluation[];
}

export interface BriefingAlerts {
  /** Caída >= 3 puntos de evolución entre las 2 notas más recientes. */
  clinicalDecline: boolean;
  unpaidInvoices: Invoice[];
}

/** Resumen de EMA para el briefing: entradas de la semana y alerta de streak. */
export interface BriefingEma {
  weekEntries: EmaEntry[];       // hasta 7 entradas orden ascendente
  streakDays: number;            // días consecutivos malos (0 si no hay streak activa)
  hasAlert: boolean;             // true si streakDays >= config.streakDays
  moodAvg: number | null;        // media de ánimo de la semana, o null si no hay datos
}

export interface Briefing {
  patientId: string;
  patientName: string;
  lastNote: BriefingLastNote | null;
  evolution: BriefingEvolution;
  objectives: BriefingObjectives;
  evaluations: BriefingEvaluations;
  alerts: BriefingAlerts;
  ema: BriefingEma;
}

export interface BuildBriefingParams {
  patient: Patient;
  /** Notas del paciente (se filtran por `patientId` internamente; cualquier orden). */
  notes: SessionNote[];
  /** Facturas del paciente (se filtran por `patientId` internamente; cualquier orden). */
  invoices: Invoice[];
  /** Contenido ya descifrado de la nota más reciente, o `null` si no hay nota o aún no se ha descifrado. */
  decryptedLastNoteContent: string | null;
  /** Fecha de hoy en ISO (`YYYY-MM-DD`), siempre como parámetro (nunca `Date.now()` dentro de la función pura). */
  todayISO: string;
  /** Entradas EMA del paciente (cualquier orden, se filtran internamente). */
  emaEntries?: EmaEntry[];
  /** Configuración EMA del paciente. Si no está activa, se ignora. */
  emaConfig?: EmaConfig;
}

/** Agrega el briefing pre-sesión completo de un paciente (PSI-29). Función pura. */
export function buildBriefing(params: BuildBriefingParams): Briefing {
  const { patient, notes, invoices, decryptedLastNoteContent, todayISO, emaEntries = [], emaConfig } = params;

  const patientNotes = notes
    .filter(n => n.patientId === patient.id)
    .sort((a, b) => b.date.localeCompare(a.date));

  const last = patientNotes[0] || null;
  const lastNote: BriefingLastNote | null = last
    ? {
        date: last.date,
        title: last.title,
        durationMinutes: last.durationMinutes,
        evolutionScore: last.evolutionScore,
        summary: decryptedLastNoteContent,
      }
    : null;

  // Tendencia: últimas hasta 3 notas con evolutionScore válido (>0), en orden
  // cronológico ascendente (de la más antigua a la más reciente consideradas).
  const recentScores = patientNotes
    .slice(0, 3)
    .filter(n => n.evolutionScore > 0)
    .map(n => n.evolutionScore)
    .reverse();

  let trend: BriefingEvolution["trend"] = null;
  let delta: number | null = null;
  if (recentScores.length >= 2) {
    delta = recentScores[recentScores.length - 1] - recentScores[0];
    trend = delta > 0 ? "mejora" : delta < 0 ? "empeora" : "estable";
  }

  const objectivesList = patient.treatmentObjectives || [];
  const objectives: BriefingObjectives = {
    pending: objectivesList.filter(o => o.status === "pendiente").length,
    inProgress: objectivesList.filter(o => o.status === "en_curso").length,
    achieved: objectivesList.filter(o => o.status === "logrado").length,
    items: objectivesList,
  };

  const pendingEvaluations = sortPendingEvaluations(
    (patient.pastEvaluations || []).filter(e => e.status === "pendiente"),
    todayISO,
  );
  const evaluations: BriefingEvaluations = {
    overdue: pendingEvaluations.filter(e => isEvaluationOverdue(e, todayISO)),
    upcoming: pendingEvaluations.filter(e => !isEvaluationOverdue(e, todayISO)),
  };

  // Deterioro clínico (PSI-15): mismo umbral y criterio que `localDB.checkClinicalDecline`,
  // aplicado aquí solo entre las 2 notas más recientes.
  let clinicalDecline = false;
  if (patientNotes.length >= 2) {
    const [current, previous] = patientNotes;
    if (current.evolutionScore > 0 && previous.evolutionScore > 0) {
      clinicalDecline = previous.evolutionScore - current.evolutionScore >= DECLINE_THRESHOLD;
    }
  }

  const unpaidInvoices = invoices.filter(
    i => i.patientId === patient.id && (i.status === "unpaid" || i.status === "overdue"),
  );

  // EMA: entradas de la semana y streak
  const patientEmaEntries = emaEntries.filter(e => e.patientId === patient.id);
  const weekEntries = getWeekEntries(patientEmaEntries, todayISO);
  const streakDays = emaConfig?.enabled ? countBadStreak(patientEmaEntries, emaConfig) : 0;
  const hasAlert = emaConfig?.enabled ? streakDays >= (emaConfig.streakDays ?? 3) : false;
  const moodAvg = weekEntries.length > 0
    ? Math.round((weekEntries.reduce((s, e) => s + e.mood, 0) / weekEntries.length) * 10) / 10
    : null;

  return {
    patientId: patient.id,
    patientName: patient.name,
    lastNote,
    evolution: { recentScores, trend, delta },
    objectives,
    evaluations,
    alerts: { clinicalDecline, unpaidInvoices },
    ema: { weekEntries, streakDays, hasAlert, moodAvg },
  };
}
