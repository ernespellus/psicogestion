/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Índice visual del proceso de evaluación guiada (subapartado Evaluación).
// Puramente presentacional: consume el estado derivado por
// `deriveEvaluationProcess()` (src/utils/evaluationProcess.ts) — nada se
// calcula ni persiste aquí.

import React from "react";
import { AlertTriangle, CheckCircle2, Circle, CircleDot } from "lucide-react";
import { EvaluationProcessState } from "../../utils/evaluationProcess";

interface ProcessTimelineProps {
  state: EvaluationProcessState;
}

type StepStatus = "done" | "in_progress" | "pending";

interface TimelineStep {
  label: string;
  status: StepStatus;
  detail: string;
  warning?: string;
}

function statusIcon(status: StepStatus) {
  if (status === "done") return <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
  if (status === "in_progress") return <CircleDot className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />;
  return <Circle className="h-4 w-4 text-slate-300 dark:text-slate-600 shrink-0" />;
}

export default function ProcessTimeline({ state }: ProcessTimelineProps) {
  const steps: TimelineStep[] = [
    {
      label: "1 · Entrevista inicial",
      status: state.interview.completed ? "done" : state.interview.started ? "in_progress" : "pending",
      detail: state.interview.completed
        ? `Completada (${state.interview.addressed}/${state.interview.total} ítems)`
        : state.interview.started
          ? `${state.interview.addressed}/${state.interview.total} ítems abordados`
          : "Sin empezar",
      warning: state.interview.riskAlert ? "Cribado de riesgo positivo" : undefined,
    },
    {
      label: "2 · Notas clínicas",
      status: state.notesCount > 0 ? "done" : "pending",
      detail: state.notesCount > 0 ? `${state.notesCount} nota(s) registrada(s)` : "Sin notas",
    },
    {
      label: "3 · Pruebas (triaje + flujos)",
      status: state.flowRunsCount > 0 ? "done" : state.passedEvaluations > 0 ? "in_progress" : "pending",
      detail: `${state.passedEvaluations} evaluación(es) aplicada(s), ${state.flowRunsCount} recorrido(s) guiado(s)`,
    },
    {
      label: "4 · Contrastación y diferencial",
      status: state.hypotheses.length === 0 ? "pending" : state.differentialResolved ? "done" : "in_progress",
      detail: state.hypotheses.length === 0
        ? "Sin hipótesis evaluadas"
        : state.differentialResolved
          ? `${state.hypotheses.length} hipótesis; diferencial resuelto`
          : `${state.highHypotheses} hipótesis altas en competencia — diferencial sin resolver`,
    },
    {
      label: "5 · Diagnóstico registrado",
      status: state.registeredDiagnoses > 0 ? "done" : "pending",
      detail: state.registeredDiagnoses > 0
        ? `${state.registeredDiagnoses} diagnóstico(s) CIE-11 activo(s)`
        : "Sin diagnóstico registrado",
    },
  ];

  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs">
      <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider font-display mb-3">
        Estado del proceso diagnóstico
      </h3>
      <ol className="grid grid-cols-1 md:grid-cols-5 gap-2">
        {steps.map(step => (
          <li key={step.label} className="p-2.5 rounded border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 space-y-1">
            <div className="flex items-center gap-1.5">
              {statusIcon(step.status)}
              <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 leading-tight">{step.label}</span>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">{step.detail}</p>
            {step.warning && (
              <p className="text-[10px] font-bold text-red-600 dark:text-red-400 flex items-center gap-1">
                <AlertTriangle className="h-3 w-3 shrink-0" /> {step.warning}
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
