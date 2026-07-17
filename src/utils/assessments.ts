/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Corrección determinista de escalas autoadministrables (PSI-26). Puro,
// isomórfico (sin `window`/`node:crypto`/Supabase) — importable tanto por
// `server.ts` (endpoints del portal) como por `src/lib/sync.ts` (materialización
// en el cliente). Reutiliza el catálogo y `scoreToSeverity` de PSI-17: aquí NO
// se reimplementa el corte de severidad, solo la suma de ítems y su validación.
//
// Invariante del dominio: el ítem 9 del PHQ-9 (ideación) se lee del array de
// respuestas individual (`values[8]`) y se expone en `redFlagAnswers` keyed por
// `item.redFlagStepId` — JAMÁS se deriva del total (ver `src/utils/redFlags.ts`).

import { INSTRUMENTS, scoreToSeverity, type Instrument } from "./instruments";
import type { EvaluationResult } from "../types";

/** Devuelve el instrumento solo si es autoadministrable (tiene items+scale); si no, undefined. */
export function getSelfAdministrableInstrument(acronym: string): Instrument | undefined {
  const inst = INSTRUMENTS[acronym];
  if (!inst || !inst.selfAdministrable || !inst.items || !inst.scale) return undefined;
  return inst;
}

/**
 * Valida que `answers` sea un array de números con longitud = nº de ítems del
 * instrumento y cada valor dentro del rango de la escala Likert. Entrada NO
 * confiable: llega del portal público, sin autenticación.
 */
export function validateAssessmentAnswers(
  acronym: string,
  answers: unknown,
): { ok: true; values: number[] } | { ok: false; error: string } {
  const inst = getSelfAdministrableInstrument(acronym);
  if (!inst || !inst.items || !inst.scale) {
    return { ok: false, error: "Instrumento no autoadministrable o desconocido." };
  }
  if (!Array.isArray(answers)) {
    return { ok: false, error: "Las respuestas deben ser un array." };
  }
  if (answers.length !== inst.items.length) {
    return { ok: false, error: `Se esperaban ${inst.items.length} respuestas, se recibieron ${answers.length}.` };
  }
  const validValues = new Set(inst.scale.options.map(o => o.value));
  const values: number[] = [];
  for (const a of answers) {
    if (typeof a !== "number" || !Number.isFinite(a) || !validValues.has(a)) {
      return { ok: false, error: "Respuesta fuera del rango permitido por la escala." };
    }
    values.push(a);
  }
  return { ok: true, values };
}

/**
 * Corrección determinista: rawScore = suma de `values`; severidad vía
 * `scoreToSeverity` (PSI-17, sin recalcular el punto de corte aquí).
 * `redFlagAnswers` mapea cada `item.redFlagStepId` presente a su respuesta
 * (p. ej. `{ phq9_item9: 2 }`); vacío si el instrumento no define ninguno.
 */
export function scoreAssessment(
  acronym: string,
  values: number[],
): { result: EvaluationResult; redFlagAnswers: Record<string, number> } {
  const inst = getSelfAdministrableInstrument(acronym);
  if (!inst || !inst.items) {
    throw new Error(`Instrumento no autoadministrable: ${acronym}`);
  }
  const rawScore = values.reduce((sum, v) => sum + v, 0);
  const severity = scoreToSeverity(acronym, rawScore);
  const redFlagAnswers: Record<string, number> = {};
  inst.items.forEach((item, idx) => {
    if (item.redFlagStepId) {
      redFlagAnswers[item.redFlagStepId] = values[idx];
    }
  });
  return {
    result: { instrument: acronym, rawScore, maxScore: inst.maxScore, severity },
    redFlagAnswers,
  };
}
