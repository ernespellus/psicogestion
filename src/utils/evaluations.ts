/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Lógica pura del módulo de Evaluaciones Clínicas y Baremos (PSI-16):
// conservación de resultados al cambiar de estado y detección de diagnósticos
// que quedarían con validación colgante al borrar una evaluación.

import { PastEvaluation, PatientDiagnosis, EvaluationResult } from "../types";
import { Instrument } from "./instruments";

/** Trocea el campo de texto `tests` en instrumentos individuales. */
export function splitInstruments(tests: string): string[] {
  return (tests || "").split(/[,;\n]/).map(t => t.trim()).filter(Boolean);
}

export interface EvaluationFormData {
  date: string;
  tests: string;
  status: "pendiente" | "pasado";
  observations: string;
  description: string;
  scores: string;
  results: EvaluationResult[];
}

/**
 * Resuelve los datos a guardar desde el wizard. Regla de negocio: al volver una
 * evaluación "pasada" a "pendiente", los resultados previos (observaciones,
 * descripción y puntuaciones) se CONSERVAN salvo que el usuario haya pedido
 * vaciarlos explícitamente (`clearResults`). Antes se borraban sin avisar.
 */
export function buildEvaluationSavePayload(
  form: EvaluationFormData,
  opts: { hadResults: boolean; clearResults: boolean },
): EvaluationFormData {
  if (form.status === "pasado") return form;
  if (opts.hadResults && !opts.clearResults) return form; // conservar resultados previos
  return { ...form, observations: "", description: "", scores: "", results: [] };
}

/**
 * Diagnósticos cuya validación se apoya en instrumentos de esta evaluación.
 * Se usa para avisar antes de borrarla (evitar referencias colgantes en
 * `testsAdministered`).
 */
export function findDiagnosesValidatedByEvaluation(
  ev: PastEvaluation,
  diagnoses: PatientDiagnosis[],
): PatientDiagnosis[] {
  const instruments = splitInstruments(ev.tests);
  if (instruments.length === 0) return [];
  return diagnoses.filter(d =>
    d.validatedWithTests &&
    (d.testsAdministered || []).some(t => instruments.includes(t)),
  );
}

/**
 * Instrumentos únicos ya administrados (evaluaciones "pasado"), con la fecha y
 * puntuaciones de su primera aparición — usado para ofrecer la validación de
 * diagnósticos con pruebas administradas (PSI-17).
 * Lee primero `results[].instrument` (estructurado); si una evaluación antigua
 * no tiene `results`, hace fallback al parseo de texto libre de `tests`.
 */
export function getPassedInstrumentDetails(
  evaluations: PastEvaluation[],
): { name: string; date: string; scores?: string }[] {
  const details: { name: string; date: string; scores?: string }[] = [];
  const seenNames = new Set<string>();

  evaluations
    .filter(ev => ev.status === "pasado" && (ev.tests || (ev.results && ev.results.length > 0)))
    .forEach(ev => {
      const names = ev.results && ev.results.length > 0
        ? ev.results.map(r => r.instrument)
        : splitInstruments(ev.tests);
      names.forEach(name => {
        if (!seenNames.has(name)) {
          seenNames.add(name);
          details.push({ name, date: ev.date, scores: ev.scores });
        }
      });
    });

  return details;
}

/**
 * Serie temporal de un instrumento concreto (PSI-18): puntuaciones de las
 * evaluaciones "pasado" que incluyen ese instrumento en `results[]`,
 * ordenadas por fecha ascendente. Devuelve <2 puntos si no hay suficiente
 * historial — el llamador decide si merece pintar la gráfica.
 */
export function getInstrumentSeries(
  evaluations: PastEvaluation[],
  acronym: string,
): { date: string; rawScore: number; severity?: string }[] {
  return evaluations
    .filter(ev => ev.status === "pasado" && ev.results?.some(r => r.instrument === acronym))
    .map(ev => {
      const result = ev.results!.find(r => r.instrument === acronym)!;
      return { date: ev.date, rawScore: result.rawScore, severity: result.severity };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Alerta de deterioro psicométrico (PSI-18): true si la puntuación actual cae
 * en un tramo de severidad más grave que la anterior (mismo instrumento). El
 * "más grave" se define por la posición del tramo en `instrument.cutoffs`,
 * que se declara siempre en orden ascendente de gravedad.
 */
export function detectPsychometricDecline(
  previous: { rawScore: number },
  current: { rawScore: number },
  instrument: Instrument,
): boolean {
  const prevIdx = instrument.cutoffs.findIndex(c => previous.rawScore >= c.min && previous.rawScore <= c.max);
  const currIdx = instrument.cutoffs.findIndex(c => current.rawScore >= c.min && current.rawScore <= c.max);
  if (prevIdx === -1 || currIdx === -1) return false;
  return currIdx > prevIdx;
}

/**
 * Evaluación vencida (PSI-19): pendiente cuya fecha programada ya pasó.
 * "Hoy" viene siempre como parámetro (ISO `YYYY-MM-DD`); la de hoy mismo
 * aún no está vencida.
 */
export function isEvaluationOverdue(
  ev: Pick<PastEvaluation, "date" | "status">,
  todayISO: string,
): boolean {
  return ev.status === "pendiente" && ev.date < todayISO;
}

/**
 * Orden del panel de tareas y la tabla (PSI-19): vencidas primero (la más
 * antigua encabeza), después el resto por fecha ascendente. No muta la lista.
 */
export function sortPendingEvaluations<T extends Pick<PastEvaluation, "date" | "status">>(
  evaluations: T[],
  todayISO: string,
): T[] {
  return [...evaluations].sort((a, b) => {
    const aOverdue = isEvaluationOverdue(a, todayISO);
    const bOverdue = isEvaluationOverdue(b, todayISO);
    if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;
    return a.date.localeCompare(b.date);
  });
}

/**
 * Re-test programado (PSI-19): pendiente futura a N semanas de la fecha de
 * aplicación, con los mismos instrumentos. Copia instrumentos, NUNCA
 * resultados; sin `id` (lo genera `handleSaveEvaluation`, como en cualquier alta).
 */
export function buildRetestEvaluation(
  source: Pick<PastEvaluation, "date" | "tests"> & { patientId?: string },
  weeks: 4 | 8 | 12,
): Partial<PastEvaluation> {
  const [y, m, d] = source.date.split("-").map(Number);
  const retestDate = new Date(Date.UTC(y, m - 1, d + weeks * 7));
  return {
    patientId: source.patientId,
    date: retestDate.toISOString().slice(0, 10),
    tests: source.tests,
    status: "pendiente",
  };
}
