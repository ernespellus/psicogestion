/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Panel de hipótesis agregadas a nivel paciente (subapartado Evaluación).
// Presentacional: muestra lo que `aggregateHypotheses()` derivó de los FlowRun
// guardados. Los % vienen de cada recorrido (con su scoreVersion) — aquí nunca
// se recalcula nada (ADR-15).

import React from "react";
import { CheckCircle2, Circle, GitCompareArrows, Stethoscope } from "lucide-react";
import { AggregatedHypothesis, getFlow } from "../../utils/decisionFlows";

interface PatientHypothesesPanelProps {
  hypotheses: AggregatedHypothesis[];
  onOpenFlow: (flowId: string) => void;
  onProposeDiagnosis?: (hypothesis: AggregatedHypothesis) => void;
}

function scoreColorClasses(score: number): string {
  if (score >= 50) return "text-red-600 dark:text-red-400";
  if (score >= 25) return "text-amber-600 dark:text-amber-400";
  return "text-slate-500 dark:text-slate-400";
}

function criterionLabel(flowId: string, criterionId: string): string {
  const flow = getFlow(flowId);
  return flow?.criteria?.find(c => c.id === criterionId)?.label ?? criterionId;
}

export default function PatientHypothesesPanel({ hypotheses, onOpenFlow, onProposeDiagnosis }: PatientHypothesesPanelProps) {
  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3">
      <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5 font-display">
        <GitCompareArrows className="h-4 w-4 text-teal-600" />
        Hipótesis y diagnóstico diferencial
      </h3>

      {hypotheses.length === 0 ? (
        <p className="text-[11px] text-slate-400 italic">
          Aún no hay hipótesis evaluadas. Completa un recorrido de evaluación guiada (paso 3) para contrastar hipótesis.
        </p>
      ) : (
        <div className="space-y-3">
          {hypotheses.map(h => (
            <div key={h.id} className="p-2.5 rounded border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{h.label}</span>
                <span className={`text-xs font-bold font-mono ${scoreColorClasses(h.latestScore)}`}>{h.latestScore}%</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-1 rounded-full overflow-hidden">
                <div className="bg-teal-600 h-1 transition-all duration-300" style={{ width: `${h.latestScore}%` }} />
              </div>
              <p className="text-[9px] text-slate-400">
                Última aplicación: {new Date(h.latestDate).toLocaleDateString("es-ES")} · flujo "{h.flowTitle}" ·
                score {h.scoreVersion} · knowledge {h.knowledgeVersion}
              </p>
              <ul className="space-y-0.5 pl-0.5">
                {h.metCriteria.map(id => (
                  <li key={id} className="flex items-center gap-1.5 text-[10px] text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                    <span>{criterionLabel(h.flowId, id)}</span>
                  </li>
                ))}
                {h.missingCriteria.map(id => (
                  <li key={id} className="flex items-center gap-1.5 text-[10px] text-slate-400">
                    <Circle className="h-3 w-3 shrink-0" />
                    <span>{criterionLabel(h.flowId, id)}</span>
                  </li>
                ))}
              </ul>
              {h.history.length > 1 && (
                <p className="text-[9px] text-slate-400">
                  Historial: {h.history.map(p => `${new Date(p.date).toLocaleDateString("es-ES")} → ${p.score}%`).join(" · ")}
                </p>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenFlow(h.flowId)}
                  className="text-[10px] font-bold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Continuar diferencial (repetir flujo)
                </button>
                {onProposeDiagnosis && (
                  <button
                    type="button"
                    onClick={() => onProposeDiagnosis(h)}
                    className="text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer flex items-center gap-1"
                  >
                    <Stethoscope className="h-3 w-3" /> Registrar diagnóstico
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
