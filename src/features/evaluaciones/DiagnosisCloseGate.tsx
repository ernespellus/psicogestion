/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Gate reflexivo de cierre de diagnóstico (PSI-21d). El sistema sugiere, el clínico
// decide: este modal nunca bloquea el cierre, solo lo interrumpe una vez para que el
// profesional confirme con conocimiento de las alertas activas. La confirmación queda
// en `audit_logs` (RGPD: trazabilidad de decisiones sobre datos de salud).

import React from "react";
import { ShieldAlert } from "lucide-react";
import type { HypothesisState } from "./useDecisionFlow";
import type { RedFlag } from "../../utils/redFlags";

/** Umbral de score (ADR-15) a partir del cual una hipótesis cuenta como "alta" para
 *  el gate. Constante documentada explícitamente (diseño aprobado de PSI-21). */
export const HIGH_SCORE_THRESHOLD = 50;

/** Nº mínimo de hipótesis con score ≥ `HIGH_SCORE_THRESHOLD` que, sin banderas rojas,
 *  ya activa el gate (dos hipótesis competidoras igual de plausibles). */
export const MIN_HIGH_SCORE_HYPOTHESES = 2;

/**
 * Decide si el cierre de diagnóstico debe pasar por el gate reflexivo: hay alguna
 * bandera roja activa, o ≥ `MIN_HIGH_SCORE_HYPOTHESES` hipótesis con score alto
 * (diagnóstico diferencial no resuelto). Pura: mismo input → mismo resultado siempre.
 */
export function shouldRequireDiagnosisGate(hypotheses: HypothesisState[], redFlags: RedFlag[]): boolean {
  if (redFlags.length > 0) return true;
  const highScoreCount = hypotheses.filter(h => h.score >= HIGH_SCORE_THRESHOLD).length;
  return highScoreCount >= MIN_HIGH_SCORE_HYPOTHESES;
}

interface DiagnosisCloseGateProps {
  hypotheses: HypothesisState[];
  redFlags: RedFlag[];
  onConfirm: () => void;
  onCancel: () => void;
}

export default function DiagnosisCloseGate({ hypotheses, redFlags, onConfirm, onCancel }: DiagnosisCloseGateProps) {
  const highScoreHypotheses = hypotheses.filter(h => h.score >= HIGH_SCORE_THRESHOLD);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[60] backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-md p-5 shadow-2xl border border-amber-300 dark:border-amber-900/60 space-y-3.5">
        <div className="flex items-center gap-1.5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
          <ShieldAlert className="h-4.5 w-4.5 text-amber-600" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
            Confirmar cierre con alertas activas
          </h3>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-350">
          Antes de cerrar esta evaluación, revisa lo siguiente:
        </p>

        <ul className="space-y-2 text-xs">
          {redFlags.map(f => (
            <li key={f.id} className="flex gap-1.5 text-red-700 dark:text-red-400">
              <span className="font-bold shrink-0">·</span>
              <span><strong>{f.label}</strong> — {f.action}</span>
            </li>
          ))}
          {highScoreHypotheses.map(h => (
            <li key={h.id} className="flex gap-1.5 text-amber-700 dark:text-amber-400">
              <span className="font-bold shrink-0">·</span>
              <span><strong>{h.label}</strong> con {h.score}% de criterios cumplidos (≥{HIGH_SCORE_THRESHOLD}%)</span>
            </li>
          ))}
        </ul>

        <p className="text-[10px] text-slate-400 italic">
          El sistema sugiere; la decisión clínica final es tuya. Esta confirmación quedará
          registrada en el historial de auditoría del paciente.
        </p>

        <div className="flex justify-end gap-2 pt-2.5 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 border border-slate-200 dark:border-slate-850 rounded text-xs text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-950"
          >
            Revisar de nuevo
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded text-xs font-semibold"
          >
            Confirmar y guardar
          </button>
        </div>
      </div>
    </div>
  );
}
