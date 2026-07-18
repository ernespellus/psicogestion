/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Hook de UI para el motor puro de flujos de decisión clínica (PSI-21c).
//
// Envuelve `src/utils/decisionFlows.ts` y `src/utils/redFlags.ts` (100% puros, sin
// React) en estado de React para conducir el asistente paso a paso. No añade lógica
// clínica propia: cada avance llama a `advance()` del motor; las banderas rojas se
// recalculan con `evaluateRedFlags()` tras cada respuesta (deben verse sin esperar a
// que el recorrido termine — ADR-10).

import { useCallback, useMemo, useState } from "react";
import {
  DecisionFlow,
  StepInput,
  advance,
  criteriaStatus,
  getFlow,
  hypothesisScore,
  HYPOTHESIS_SCORE_VERSION,
  severityToNorm,
} from "../../utils/decisionFlows";
import { evaluateRedFlags, RedFlag } from "../../utils/redFlags";
import { KNOWLEDGE_VERSION } from "../../generated/knowledgeVersion";
import { INSTRUMENTS, scoreToSeverity } from "../../utils/instruments";
import type { EvaluationResult, FlowRun, FlowRunStep, TriageResult } from "../../types";

export interface CriterionState {
  id: string;
  label: string;
}

export interface HypothesisState {
  id: string;
  label: string;
  score: number;
  /** Ids planos (van a `FlowRun.hypotheses[].metCriteria`, ADR-11). */
  metCriteria: string[];
  missingCriteria: string[];
  /** Mismos criterios con etiqueta legible, para el panel (`HypothesisPanel`). */
  metCriteriaLabeled: CriterionState[];
  missingCriteriaLabeled: CriterionState[];
  totalCriteria: number;
}

export interface UseDecisionFlowResult {
  flow: DecisionFlow | undefined;
  /** Paso pendiente de respuesta; `undefined` si el recorrido ya terminó. */
  currentStepId: string | undefined;
  steps: FlowRunStep[];
  terminated: boolean;
  redFlags: RedFlag[];
  hypotheses: HypothesisState[];
  /** Recomendaciones acumuladas hasta ahora, con su fuente (nunca de la IA). */
  recommendations: { text: string; source: string }[];
  /** Registra la respuesta al paso actual y avanza el recorrido. `false` si el
   *  valor no coincide con ninguna rama declarada (dato fuera de rango). */
  submitStep: (input: StepInput) => boolean;
  /** `results[]` estructurado (PSI-17) a partir de los pasos con `instrument`. */
  buildResults: () => EvaluationResult[];
  /** `FlowRun` completo para guardar en `PastEvaluation` (ADR-11). */
  buildFlowRun: () => FlowRun | undefined;
  reset: () => void;
}

export interface UseDecisionFlowOptions {
  /** Paso sintético de triaje (PSI-48, ADR-16) que precarga evidencias de síntomas
   *  confirmados por el clínico antes de empezar el flujo. Su `stepId` (`__triage__`)
   *  nunca colisiona con un stepId real de `knowledge/flows/` — es inocuo para
   *  `buildResults`/`redFlags`/`recommendations` (verificado en el diseño de PSI-48). */
  seedStep?: FlowRunStep;
  /** Triaje que originó este recorrido, para guardarlo en el `FlowRun` (PSI-48). */
  triage?: TriageResult;
}

/**
 * Conduce un flujo de decisión clínica (`knowledge/flows/*.flow.md` compilado) paso a
 * paso. Puro por dentro (delega en el motor de `decisionFlows.ts`/`redFlags.ts`);
 * solo React state por fuera. Mismo flujo + mismas respuestas → mismo recorrido.
 */
export function useDecisionFlow(flowId: string | undefined, options?: UseDecisionFlowOptions): UseDecisionFlowResult {
  const { seedStep, triage } = options ?? {};
  const flow = useMemo(() => (flowId ? getFlow(flowId) : undefined), [flowId]);
  const [steps, setSteps] = useState<FlowRunStep[]>(seedStep ? [seedStep] : []);
  const [currentStepId, setCurrentStepId] = useState<string | undefined>(flow?.firstStep);
  const [terminated, setTerminated] = useState(false);

  const reset = useCallback(() => {
    setSteps(seedStep ? [seedStep] : []);
    setCurrentStepId(flow?.firstStep);
    setTerminated(false);
  }, [flow, seedStep]);

  const submitStep = useCallback(
    (input: StepInput): boolean => {
      if (!flow || !currentStepId) return false;
      const result = advance(flow, currentStepId, input);
      if (!result) return false; // dato no cubierto por ninguna rama: se detiene aquí

      const stepDef = flow.steps[currentStepId];
      const newStep: FlowRunStep = {
        stepId: currentStepId,
        question: stepDef.question,
        instrument: stepDef.instrument,
        answer: input.score ?? input.answer,
        evidences: result.branch.evidences,
      };
      setSteps(prev => [...prev, newStep]);

      const nextStepId = result.branch.next;
      if (nextStepId === undefined) {
        setTerminated(true);
        setCurrentStepId(undefined);
      } else {
        setCurrentStepId(nextStepId);
      }
      return true;
    },
    [flow, currentStepId],
  );

  // Recorrido en curso como `results[]` estructurado (solo pasos con `instrument`;
  // el paso-pregunta del ítem 9 NUNCA se cuenta como resultado de instrumento —
  // Riesgo clave 1 del diseño aprobado).
  const buildResults = useCallback((): EvaluationResult[] => {
    return steps
      .filter((s): s is FlowRunStep & { instrument: string; answer: number } =>
        !!s.instrument && typeof s.answer === "number")
      .map(s => ({
        instrument: s.instrument,
        rawScore: s.answer,
        maxScore: INSTRUMENTS[s.instrument]?.maxScore,
        severity: scoreToSeverity(s.instrument, s.answer),
      }));
  }, [steps]);

  // Banderas rojas: se recalculan sobre TODO lo respondido hasta ahora (incluido el
  // recorrido a medio terminar) para que el banner aparezca de inmediato (criterio
  // de aceptación: ítem 9 > 0 debe avisar aunque el flujo no haya acabado).
  const redFlags = useMemo(() => {
    const answers: Record<string, number | string> = {};
    steps.forEach(s => {
      if (s.answer !== undefined) answers[s.stepId] = s.answer;
    });
    return evaluateRedFlags({ answers, results: buildResults() });
  }, [steps, buildResults]);

  const recommendations = useMemo(() => {
    const recs: { text: string; source: string }[] = [];
    steps.forEach(s => {
      const stepDef = flow?.steps[s.stepId];
      const branch = stepDef?.branches.find(b => {
        const value = s.answer;
        if (typeof value !== "number") return false;
        if (b.condition.scoreGte !== undefined && value < b.condition.scoreGte) return false;
        if (b.condition.scoreLte !== undefined && value > b.condition.scoreLte) return false;
        return true;
      });
      if (branch?.recommendation) recs.push(branch.recommendation);
    });
    return recs;
  }, [steps, flow]);

  // Score determinista por hipótesis (ADR-15, score v2): fracción de criterios
  // cumplidos + severidad normalizada del instrumento que la hipótesis declara
  // (`hypothesis.instrument`). Sin declarar: comportamiento v1 — primer paso con
  // `instrument` respondido del recorrido.
  const hypotheses = useMemo((): HypothesisState[] => {
    if (!flow?.hypotheses) return [];
    const instrumentSteps = steps.filter(s => s.instrument && typeof s.answer === "number");
    const firstInstrumentStep = instrumentSteps[0];

    const criteriaLabels = new Map((flow.criteria ?? []).map(c => [c.id, c.label]));
    const labelOf = (id: string): CriterionState => ({ id, label: criteriaLabels.get(id) ?? id });

    return flow.hypotheses.map(h => {
      const severityStep = h.instrument
        ? instrumentSteps.find(s => s.instrument === h.instrument)
        : firstInstrumentStep;
      const severityNorm = severityStep
        ? severityToNorm(severityStep.instrument!, severityStep.answer as number)
        : undefined;
      const status = criteriaStatus(h, steps);
      const fracCrit = h.criteria.length > 0 ? status.met.length / h.criteria.length : 0;
      return {
        id: h.id,
        label: h.label,
        score: hypothesisScore(fracCrit, severityNorm),
        metCriteria: status.met,
        missingCriteria: status.missing,
        metCriteriaLabeled: status.met.map(labelOf),
        missingCriteriaLabeled: status.missing.map(labelOf),
        totalCriteria: h.criteria.length,
      };
    });
  }, [flow, steps]);

  const buildFlowRun = useCallback((): FlowRun | undefined => {
    if (!flow) return undefined;
    return {
      flowId: flow.id,
      flowTitle: flow.title,
      knowledgeVersion: KNOWLEDGE_VERSION,
      scoreVersion: HYPOTHESIS_SCORE_VERSION,
      steps,
      recommendations,
      hypotheses: hypotheses.map(h => ({
        id: h.id,
        label: h.label,
        score: h.score,
        metCriteria: h.metCriteria,
        missingCriteria: h.missingCriteria,
      })),
      redFlags,
      triage,
    };
  }, [flow, steps, recommendations, hypotheses, redFlags, triage]);

  return {
    flow,
    currentStepId,
    steps,
    terminated,
    redFlags,
    hypotheses,
    recommendations,
    submitStep,
    buildResults,
    buildFlowRun,
    reset,
  };
}
