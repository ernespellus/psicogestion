/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Derivación pura del estado del proceso de evaluación guiada de un paciente
// (subapartado "Evaluación" de la ficha). Sin React ni localDB: se recalcula
// siempre desde los datos del paciente — nada se persiste aparte.

import { Patient } from "../types";
import { INTERVIEW_TEMPLATE } from "../generated/interviewTemplate";
import { aggregateHypotheses, AggregatedHypothesis, getFlow } from "./decisionFlows";
import { CIE11_DIAGNOSES } from "./cie11";

/** Umbral de "hipótesis alta" — mismo contrato que el gate de cierre (PSI-21d). */
export const HIGH_SCORE_THRESHOLD = 50;

export interface EvaluationProcessState {
  interview: {
    started: boolean;
    completed: boolean;
    /** Ítems respondidos u omitidos conscientemente. */
    addressed: number;
    total: number;
    /** true si algún ítem con `alertOnYes` se respondió afirmativamente (valor 1). */
    riskAlert: boolean;
  };
  notesCount: number;
  /** Evaluaciones aplicadas (status "pasado"). */
  passedEvaluations: number;
  /** Recorridos de evaluación guiada guardados. */
  flowRunsCount: number;
  hypotheses: AggregatedHypothesis[];
  /** Hipótesis con score ≥ HIGH_SCORE_THRESHOLD. */
  highHypotheses: number;
  /**
   * Diferencial resuelto = hay al menos una hipótesis evaluada y como máximo una
   * supera el umbral alto. Con 0 hipótesis no hay nada que resolver (false).
   */
  differentialResolved: boolean;
  /** Diagnósticos CIE-11 activos registrados en la ficha. */
  registeredDiagnoses: number;
}

/** Propuesta determinista de diagnóstico CIE-11 desde una hipótesis (nunca automática:
 *  el clínico siempre confirma o cambia el código en el modal de registro). */
export interface DiagnosisSuggestion {
  /** Código CIE-11 declarado por la hipótesis en knowledge/ (validado en compilación). */
  code?: string;
  /** Nombre del código en el catálogo de la app (src/utils/cie11.ts). */
  name?: string;
  /** Instrumentos administrados en los pasos del recorrido (para `testsAdministered`). */
  testsAdministered: string[];
}

/**
 * Deriva la propuesta de diagnóstico para una hipótesis: su `cie11Code` (resuelto
 * contra el catálogo actual) + los instrumentos realmente administrados en los pasos
 * del recorrido. Pura y determinista.
 */
export function suggestDiagnosis(
  flowId: string,
  hypothesisId: string,
  steps: { instrument?: string; answer?: string | number }[],
): DiagnosisSuggestion {
  const hypothesis = getFlow(flowId)?.hypotheses?.find(h => h.id === hypothesisId);
  const catalogEntry = hypothesis?.cie11Code
    ? CIE11_DIAGNOSES.find(d => d.code === hypothesis.cie11Code)
    : undefined;

  const testsAdministered = [...new Set(
    steps
      .filter(s => s.instrument && typeof s.answer === "number")
      .map(s => s.instrument!),
  )];

  return {
    code: catalogEntry?.code,
    name: catalogEntry?.name,
    testsAdministered,
  };
}

export function deriveEvaluationProcess(patient: Patient, notesCount: number): EvaluationProcessState {
  const template = INTERVIEW_TEMPLATE;
  const totalItems = template.sections.reduce((n, s) => n + s.items.length, 0);
  const interview = patient.initialInterview;

  const answersById = new Map((interview?.answers ?? []).map(a => [a.itemId, a]));
  const addressed = template.sections
    .flatMap(s => s.items)
    .filter(item => answersById.has(item.id)).length;

  const riskAlert = template.sections
    .flatMap(s => s.items)
    .some(item => {
      if (!item.alertOnYes) return false;
      const answer = answersById.get(item.id);
      return answer?.status === "answered" && Number(answer.value) === 1;
    });

  const evaluations = patient.pastEvaluations ?? [];
  const passedEvaluations = evaluations.filter(e => e.status === "pasado").length;
  const flowRunsCount = evaluations.filter(e => e.status === "pasado" && e.flowRun).length;

  const hypotheses = aggregateHypotheses(evaluations);
  const highHypotheses = hypotheses.filter(h => h.latestScore >= HIGH_SCORE_THRESHOLD).length;

  const registeredDiagnoses = (patient.diagnoses ?? [])
    .filter(d => (d.status ?? "activo") === "activo").length;

  return {
    interview: {
      started: !!interview,
      completed: !!interview?.completedDate,
      addressed,
      total: totalItems,
      riskAlert,
    },
    notesCount,
    passedEvaluations,
    flowRunsCount,
    hypotheses,
    highHypotheses,
    differentialResolved: hypotheses.length > 0 && highHypotheses <= 1,
    registeredDiagnoses,
  };
}
