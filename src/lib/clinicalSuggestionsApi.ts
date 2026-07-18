/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Cliente del endpoint `/api/gemini/clinical-suggestions` (PSI-22, Phase A).
// Envía ÚNICAMENTE datos estructurados y minimizados: edad, diagnósticos CIE-11,
// resultados psicométricos con fechas, evolutionScore — jamás texto libre de notas
// clínicas (categoría especial Art. 9 RGPD).
//
// El servidor verifica `aiProcessingConsent` en la base de datos (no se fía del
// cliente). Sin consentimiento, devuelve 403 y la UI muestra el disclaimer + flujo
// local de PSI-21.
//
// `buildClinicalSuggestionsPayload` es pura para poder testear la minimización
// del payload sin red.

import { apiFetch } from "./api";
import type { ClinicalSuggestionsResponse, PastEvaluation } from "../types";
import type { AggregatedHypothesis } from "../utils/decisionFlows";

export type { ClinicalSuggestionsResponse };

/** Datos de una evaluación pasada necesarios para el Supervisor IA (Phase A). */
interface PsychometricEntry {
  instrument: string;
  rawScore: number;
  date: string;
  severity?: string;
}

/** Hipótesis tal como se envía al Supervisor IA (ADR-15: score v2 del cliente). */
interface HypothesisEntry {
  id: string;
  label: string;
  /** Score determinista del cliente (PSI-21, ADR-15). La IA NUNCA lo modifica. */
  score: number;
  metCriteria: string[];
  missingCriteria: string[];
}

/**
 * Payload enviado al servidor — solo campos minimizados, jamás notas clínicas.
 * Todos los campos son obligatorios salvo `psychometricResults` (puede estar vacío).
 */
export interface ClinicalSuggestionsPayload {
  patientId: string;
  age: number;
  /** Diagnósticos CIE-11 activos del paciente. */
  diagnoses: { code: string; name: string }[];
  /** Resultados psicométricos con fecha (de `pastEvaluations[].results[]`). */
  psychometricResults: PsychometricEntry[];
  /** Último evolutionScore disponible (1-10, de la nota más reciente). */
  latestEvolutionScore?: number;
  /** Hipótesis actuales del paciente con su score v2 (ADR-15). La IA los anota
   *  con etiqueta cualitativa pero NUNCA modifica el %. */
  hypotheses: HypothesisEntry[];
  /** Hash de contenido de knowledge/ en el momento de la llamada
   *  (para trazabilidad de qué base de conocimiento usó la IA). */
  knowledgeHash: string;
}

/** Construye el payload (función pura, testable). */
export function buildClinicalSuggestionsPayload(
  patientId: string,
  age: number,
  diagnoses: { code: string; name: string }[],
  pastEvaluations: PastEvaluation[],
  latestEvolutionScore: number | undefined,
  hypotheses: AggregatedHypothesis[],
  knowledgeHash: string,
): ClinicalSuggestionsPayload {
  // Extraer resultados psicométricos con fecha desde las evaluaciones pasadas.
  const psychometricResults: PsychometricEntry[] = [];
  for (const eval_ of pastEvaluations) {
    if (!eval_.results) continue;
    for (const r of eval_.results) {
      psychometricResults.push({
        instrument: r.instrument,
        rawScore: r.rawScore,
        date: eval_.date,
        severity: r.severity,
      });
    }
  }

  const hypothesisEntries: HypothesisEntry[] = hypotheses.map(h => ({
    id: h.id,
    label: h.label,
    score: h.latestScore,
    metCriteria: h.metCriteria,
    missingCriteria: h.missingCriteria,
  }));

  return {
    patientId,
    age,
    diagnoses,
    psychometricResults,
    latestEvolutionScore,
    hypotheses: hypothesisEntries,
    knowledgeHash,
  };
}

/**
 * Llama a `/api/gemini/clinical-suggestions` (Phase A).
 *
 * Sin consentimiento (403) o ante cualquier fallo de red/servidor, devuelve
 * `null` — la UI sigue funcionando con el motor local de PSI-21, nunca depende
 * de Gemini (fallback determinista).
 */
export async function fetchClinicalSuggestions(
  payload: ClinicalSuggestionsPayload,
): Promise<ClinicalSuggestionsResponse | null> {
  try {
    const response = await apiFetch("/api/gemini/clinical-suggestions", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (response.status === 403) return null; // Sin consentimiento.
    if (!response.ok) return null;
    const data = await response.json();
    return data as ClinicalSuggestionsResponse;
  } catch {
    return null;
  }
}
