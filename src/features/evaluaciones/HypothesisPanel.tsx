/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Panel "Hipótesis activas" (PSI-21d, ADR-15). Puramente presentacional: el % que
// muestra viene siempre de `hypothesisScore()` (motor puro, nunca de la IA) y el
// "N de M" de `criteriaStatus()`. Este componente solo formatea lo que ya calculó
// `useDecisionFlow`.

import React from "react";
import { CheckCircle2, Circle } from "lucide-react";
import type { HypothesisState } from "./useDecisionFlow";
import type { RedFlag } from "../../utils/redFlags";

interface HypothesisPanelProps {
  hypotheses: HypothesisState[];
  redFlags: RedFlag[];
}

function scoreColorClasses(score: number): string {
  if (score >= 50) return "text-red-600 dark:text-red-400";
  if (score >= 25) return "text-amber-600 dark:text-amber-400";
  return "text-slate-500 dark:text-slate-400";
}

export default function HypothesisPanel({ hypotheses, redFlags }: HypothesisPanelProps) {
  if (hypotheses.length === 0 && redFlags.length === 0) return null;

  return (
    <div className="bg-white dark:bg-slate-900 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
      <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
        Hipótesis activas
      </h4>

      {hypotheses.length === 0 ? (
        <p className="text-[11px] text-slate-400 italic">Este flujo no declara hipótesis diagnósticas.</p>
      ) : (
        <div className="space-y-2.5">
          {hypotheses.map(h => (
            <div key={h.id} className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{h.label}</span>
                <span className={`text-xs font-bold font-mono ${scoreColorClasses(h.score)}`}>{h.score}%</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-1 rounded-full overflow-hidden">
                <div
                  className="bg-teal-600 h-1 transition-all duration-300"
                  style={{ width: `${h.score}%` }}
                />
              </div>
              <p className="text-[10px] text-slate-400">
                {h.metCriteria.length} de {h.totalCriteria} criterios cumplidos
              </p>
              <ul className="space-y-0.5 pl-0.5">
                {h.metCriteriaLabeled.map(c => (
                  <li key={c.id} className="flex items-center gap-1.5 text-[10px] text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                    <span>{c.label}</span>
                  </li>
                ))}
                {h.missingCriteriaLabeled.map(c => (
                  <li key={c.id} className="flex items-center gap-1.5 text-[10px] text-slate-400">
                    <Circle className="h-3 w-3 shrink-0" />
                    <span>{c.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {redFlags.length > 0 && (
        <p className="text-[10px] font-semibold text-red-600 dark:text-red-400">
          {redFlags.length} bandera{redFlags.length > 1 ? "s" : ""} roja{redFlags.length > 1 ? "s" : ""} activa{redFlags.length > 1 ? "s" : ""}: {redFlags.map(f => f.label).join("; ")}
        </p>
      )}
    </div>
  );
}
