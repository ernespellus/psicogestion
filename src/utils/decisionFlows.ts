/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Motor de flujos de decisión clínica (PSI-21b, ADR-10, ADR-11, ADR-15).
//
// 100% puro: no conoce React ni localDB. Las condiciones son DATOS (objetos), nunca
// código evaluable (`eval`/`new Function` prohibidos aquí). Los flujos en sí (steps,
// branches, criterios, hipótesis) NO se declaran a mano: se compilan desde `knowledge/`
// por `scripts/compile-knowledge.ts` (PSI-21a) y se importan de `src/generated/`.
//
// La fórmula de `hypothesisScore` es un contrato (ADR-15): cambiarla exige test de
// regresión y subir `HYPOTHESIS_SCORE_VERSION`; los `FlowRun` guardados registran con
// qué versión se calculó su score.

import { DECISION_FLOWS as GENERATED_FLOWS } from "../generated/decisionFlows";
import { INSTRUMENTS } from "./instruments";

// ---------------------------------------------------------------------------
// Tipos de dominio (misma forma que los `Generated*` de src/generated/decisionFlows.ts
// — compatibilidad estructural sin casts).
// ---------------------------------------------------------------------------

export interface Condition {
  scoreGte?: number;
  scoreLte?: number;
  answer?: string | number;
}

export interface Recommendation {
  text: string;
  source: string;
}

export interface Branch {
  condition: Condition;
  next?: string;
  recommendation?: Recommendation;
  evidences?: string[];
}

export interface Step {
  question?: string;
  instrument?: string;
  branches: Branch[];
}

export interface Criterion {
  id: string;
  label: string;
  source: string;
}

export interface Hypothesis {
  id: string;
  label: string;
  /** Instrumento cuya severidad alimenta el score de ESTA hipótesis (score v2).
   *  Sin declarar: comportamiento v1 (primer instrumento respondido del recorrido). */
  instrument?: string;
  /** Código CIE-11 sugerido al cerrar diagnóstico (validado en compilación contra
   *  src/utils/cie11.ts). El clínico siempre confirma o cambia — nunca automático. */
  cie11Code?: string;
  criteria: string[];
}

export interface DecisionFlow {
  id: string;
  title: string;
  source: string;
  firstStep: string;
  steps: Record<string, Step>;
  criteria?: Criterion[];
  hypotheses?: Hypothesis[];
}

/** Catálogo de flujos compilado desde `knowledge/flows/*.flow.md` (PSI-21a). */
export const DECISION_FLOWS: DecisionFlow[] = GENERATED_FLOWS;

export function getFlow(flowId: string): DecisionFlow | undefined {
  return DECISION_FLOWS.find(f => f.id === flowId);
}

// ---------------------------------------------------------------------------
// Motor puro: matchesCondition / advance / runFlow
// ---------------------------------------------------------------------------

/** Entrada de un paso: puntuación numérica (total o ítem) y/o respuesta discreta. */
export interface StepInput {
  score?: number;
  answer?: string | number;
}

/**
 * Evalúa una `Condition` como DATOS (nunca `eval`): todos los campos presentes deben
 * cumplirse (AND). Una condición vacía `{}` siempre coincide.
 */
export function matchesCondition(condition: Condition, input: StepInput): boolean {
  if (condition.scoreGte !== undefined) {
    if (input.score === undefined || input.score < condition.scoreGte) return false;
  }
  if (condition.scoreLte !== undefined) {
    if (input.score === undefined || input.score > condition.scoreLte) return false;
  }
  if (condition.answer !== undefined) {
    if (input.answer !== condition.answer) return false;
  }
  return true;
}

export interface AdvanceResult {
  branch: Branch;
}

/** Avanza un paso: devuelve la primera branch cuya condición coincide con `input`. */
export function advance(flow: DecisionFlow, stepId: string, input: StepInput): AdvanceResult | undefined {
  const step = flow.steps[stepId];
  if (!step) return undefined;
  const branch = step.branches.find(b => matchesCondition(b.condition, input));
  return branch ? { branch } : undefined;
}

export interface FlowRunStepResult {
  stepId: string;
  input: StepInput;
  branch: Branch;
}

export interface FlowRunResult {
  flowId: string;
  path: FlowRunStepResult[];
  recommendations: Recommendation[];
  /** true si el recorrido llegó a un paso terminal (branch sin `next`). */
  terminated: boolean;
}

/**
 * Recorre el flujo desde `firstStep`, consumiendo `inputs` en orden. Determinista:
 * el mismo flujo + los mismos inputs producen siempre el mismo recorrido.
 */
export function runFlow(flow: DecisionFlow, inputs: StepInput[]): FlowRunResult {
  const path: FlowRunStepResult[] = [];
  const recommendations: Recommendation[] = [];
  let stepId: string | undefined = flow.firstStep;
  let i = 0;
  let terminated = false;

  while (stepId !== undefined && i < inputs.length) {
    const result = advance(flow, stepId, inputs[i]);
    if (!result) break; // dato no cubierto por ninguna branch: el recorrido se detiene aquí
    path.push({ stepId, input: inputs[i], branch: result.branch });
    if (result.branch.recommendation) recommendations.push(result.branch.recommendation);
    const nextStepId: string | undefined = result.branch.next;
    i += 1;
    if (nextStepId === undefined) {
      terminated = true;
      break;
    }
    stepId = nextStepId;
  }

  return { flowId: flow.id, path, recommendations, terminated };
}

// ---------------------------------------------------------------------------
// Tracker de criterios diagnósticos por hipótesis (ADR-15)
// ---------------------------------------------------------------------------

export interface CriteriaStatus {
  met: string[];
  missing: string[];
}

/**
 * Compara los criterios que exige una hipótesis contra las evidencias recogidas en los
 * pasos ya ejecutados de un `FlowRun` (`FlowRunStep[]` de `src/types.ts`) o de un
 * recorrido en curso. Pura: mismo input → mismo resultado siempre.
 */
export function criteriaStatus(
  hypothesis: Hypothesis,
  steps: { evidences?: string[] }[],
): CriteriaStatus {
  const collected = new Set<string>();
  for (const step of steps) {
    for (const evidenceId of step.evidences ?? []) collected.add(evidenceId);
  }
  const met = hypothesis.criteria.filter(id => collected.has(id));
  const missing = hypothesis.criteria.filter(id => !collected.has(id));
  return { met, missing };
}

// ---------------------------------------------------------------------------
// Score determinista de hipótesis (ADR-15) — contrato versionado
// ---------------------------------------------------------------------------

/**
 * Versión de la fórmula de `hypothesisScore`. Cambiarla exige test de regresión.
 * v2 (ADR nuevo, subapartado Evaluación): la FÓRMULA es idéntica a v1; cambia la
 * selección del `severityNorm` — cada hipótesis con `instrument` declarado usa la
 * severidad de SU instrumento (antes: primer instrumento respondido del recorrido).
 * Recorridos mono-instrumento producen exactamente el mismo score que v1 (test de
 * regresión en decisionFlows.test.ts).
 */
export const HYPOTHESIS_SCORE_VERSION = "v2";

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

/**
 * Normaliza la severidad de una puntuación bruta de un instrumento a [0, 1] según la
 * posición ordinal de su banda de corte (0 = banda más baja, 1 = banda más alta).
 * Pura y determinista; `undefined` si el instrumento o la puntuación no son válidos.
 */
export function severityToNorm(instrumentAcronym: string, rawScore: number): number | undefined {
  const instrument = INSTRUMENTS[instrumentAcronym];
  if (!instrument) return undefined;
  const idx = instrument.cutoffs.findIndex(c => rawScore >= c.min && rawScore <= c.max);
  if (idx === -1) return undefined;
  const bandCount = instrument.cutoffs.length;
  if (bandCount <= 1) return 0;
  return idx / (bandCount - 1);
}

/**
 * `hypothesisScore` v1 (ADR-15, fórmula fija): round(100 * (0.6*fracCrit + 0.4*severityNorm)).
 * Sin severidad disponible: round(100 * fracCrit). Resultado siempre clamp [0, 100].
 * El % NUNCA lo genera la IA — es reproducible: mismos datos → mismo resultado siempre.
 */
export function hypothesisScore(fracCrit: number, severityNorm?: number): number {
  const frac = clamp01(fracCrit);
  const raw = severityNorm === undefined
    ? 100 * frac
    : 100 * (0.6 * frac + 0.4 * clamp01(severityNorm));
  return Math.max(0, Math.min(100, Math.round(raw)));
}

// ---------------------------------------------------------------------------
// Agregación de hipótesis a nivel paciente (subapartado Evaluación)
// ---------------------------------------------------------------------------

/**
 * Hipótesis agregada desde los `FlowRun` guardados de un paciente. Los scores NUNCA
 * se recalculan aquí: cada FlowRun los guardó con su `scoreVersion`/`knowledgeVersion`
 * (ADR-15) y mezclar versiones rompería la reproducibilidad — solo se agrupa y ordena.
 */
export interface AggregatedHypothesis {
  id: string;
  label: string;
  latestScore: number;
  /** Fecha de la evaluación más reciente que ejecutó esta hipótesis. */
  latestDate: string;
  latestEvaluationId: string;
  flowId: string;
  flowTitle: string;
  scoreVersion: string;
  knowledgeVersion: string;
  metCriteria: string[];
  missingCriteria: string[];
  /** Serie histórica ordenada ascendente por fecha (desempate por id de evaluación). */
  history: { date: string; score: number; evaluationId: string }[];
}

/** Forma mínima de PastEvaluation que necesita la agregación (evita importar src/types). */
interface EvaluationLike {
  id: string;
  date: string;
  status: string;
  flowRun?: {
    flowId: string;
    flowTitle: string;
    knowledgeVersion: string;
    scoreVersion: string;
    hypotheses?: { id: string; label: string; score: number; metCriteria: string[]; missingCriteria: string[] }[];
  };
}

/**
 * Agrupa las hipótesis de todos los recorridos guardados ("pasado" + con flowRun) por
 * id de hipótesis. Determinista: "última" = mayor fecha con desempate estable por id de
 * evaluación; salida ordenada por `latestScore` desc con desempate por id de hipótesis.
 */
export function aggregateHypotheses(pastEvaluations: EvaluationLike[]): AggregatedHypothesis[] {
  const runs = pastEvaluations
    .filter(e => e.status === "pasado" && e.flowRun?.hypotheses && e.flowRun.hypotheses.length > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  const byId = new Map<string, AggregatedHypothesis>();
  for (const evaluation of runs) {
    const run = evaluation.flowRun!;
    for (const hyp of run.hypotheses!) {
      const entry = byId.get(hyp.id);
      const point = { date: evaluation.date, score: hyp.score, evaluationId: evaluation.id };
      if (!entry) {
        byId.set(hyp.id, {
          id: hyp.id,
          label: hyp.label,
          latestScore: hyp.score,
          latestDate: evaluation.date,
          latestEvaluationId: evaluation.id,
          flowId: run.flowId,
          flowTitle: run.flowTitle,
          scoreVersion: run.scoreVersion,
          knowledgeVersion: run.knowledgeVersion,
          metCriteria: hyp.metCriteria,
          missingCriteria: hyp.missingCriteria,
          history: [point],
        });
      } else {
        // `runs` viene ordenado asc: cada aparición posterior es la más reciente.
        entry.label = hyp.label;
        entry.latestScore = hyp.score;
        entry.latestDate = evaluation.date;
        entry.latestEvaluationId = evaluation.id;
        entry.flowId = run.flowId;
        entry.flowTitle = run.flowTitle;
        entry.scoreVersion = run.scoreVersion;
        entry.knowledgeVersion = run.knowledgeVersion;
        entry.metCriteria = hyp.metCriteria;
        entry.missingCriteria = hyp.missingCriteria;
        entry.history.push(point);
      }
    }
  }

  return [...byId.values()].sort(
    (a, b) => b.latestScore - a.latestScore || a.id.localeCompare(b.id),
  );
}
