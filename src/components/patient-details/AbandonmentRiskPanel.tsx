/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * PSI-33 — Panel de riesgo de abandono terapéutico.
 *
 * Muestra el score de abandono (0–100) con sus factores explicados,
 * y sugiere la secuencia de reenganche PSI-27 si el riesgo es alto.
 * 100% local: no sale del dispositivo.
 */

import React, { useMemo } from "react";
import { AlertTriangle, TrendingDown, CheckCircle, ChevronDown, ChevronUp } from "lucide-react";
import { Patient } from "../../types";
import { localDB } from "../../utils/localDB";
import { calculateAbandonmentRisk } from "../../utils/abandonmentRisk";
import { DEFAULT_SEQUENCES } from "../../utils/messageSequences";

const LEVEL_CONFIG = {
  low: {
    label: "Bajo",
    color: "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/40",
    textColor: "text-emerald-700 dark:text-emerald-300",
    badgeBg: "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300",
    scoreBar: "bg-emerald-500",
    icon: <CheckCircle className="h-4 w-4 text-emerald-500" />,
  },
  medium: {
    label: "Moderado",
    color: "bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/40",
    textColor: "text-amber-700 dark:text-amber-300",
    badgeBg: "bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300",
    scoreBar: "bg-amber-500",
    icon: <AlertTriangle className="h-4 w-4 text-amber-500" />,
  },
  high: {
    label: "Alto",
    color: "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40",
    textColor: "text-red-700 dark:text-red-300",
    badgeBg: "bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300",
    scoreBar: "bg-red-500",
    icon: <AlertTriangle className="h-4 w-4 text-red-500" />,
  },
} as const;

const DIRECTION_ICON = {
  up: <TrendingDown className="h-3 w-3 text-red-500 rotate-180" />,
  down: <TrendingDown className="h-3 w-3 text-emerald-500" />,
  neutral: <span className="h-3 w-3 inline-block" />,
};

interface AbandonmentRiskPanelProps {
  patient: Patient;
}

export default function AbandonmentRiskPanel({ patient }: AbandonmentRiskPanelProps) {
  const [expanded, setExpanded] = React.useState(false);

  const risk = useMemo(() => {
    const appointments = localDB.getAppointments();
    const invoices = localDB.getInvoices();
    return calculateAbandonmentRisk(patient.id, appointments, invoices);
  }, [patient.id]);

  const cfg = LEVEL_CONFIG[risk.level];

  return (
    <div className={`p-4 rounded-lg border shadow-xs space-y-2.5 ${cfg.color}`}>
      {/* Cabecera */}
      <div className="flex justify-between items-start gap-2">
        <div className="flex items-center gap-1.5">
          {cfg.icon}
          <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider font-display">
            Riesgo de Abandono
          </h3>
        </div>
        <span className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-bold ${cfg.badgeBg}`}>
          {cfg.label}
        </span>
      </div>

      {/* Score + barra */}
      <div className="space-y-1">
        <div className="flex items-baseline gap-2">
          <span className={`font-bold text-2xl font-display ${cfg.textColor}`}>
            {risk.score}
          </span>
          <span className="text-[10px] text-slate-500">/ 100</span>
        </div>
        {/* Barra de score */}
        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${cfg.scoreBar}`}
            style={{ width: `${risk.score}%` }}
          />
        </div>
      </div>

      {/* Factores (colapsables si > 2) */}
      {risk.factors.length === 0 ? (
        <p className="text-[11px] text-slate-400 italic">
          Sin datos de riesgo por ahora. Completa el historial de sesiones.
        </p>
      ) : (
        <>
          <div className="space-y-1">
            {(expanded ? risk.factors : risk.factors.slice(0, 2)).map((factor, i) => (
              <div key={i} className="flex items-start gap-1.5 text-[10px]">
                <span className="mt-0.5 shrink-0">{DIRECTION_ICON[factor.direction]}</span>
                <div className="flex-1 min-w-0">
                  <span className="text-slate-700 dark:text-slate-300 font-medium">
                    {factor.label}
                  </span>
                  <span className="ml-1 text-slate-400 font-mono">+{factor.points}</span>
                  {factor.advice && expanded && (
                    <p className="text-slate-400 italic mt-0.5 leading-snug">
                      {factor.advice}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>

          {risk.factors.length > 2 && (
            <button
              type="button"
              onClick={() => setExpanded(e => !e)}
              className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 cursor-pointer"
            >
              {expanded ? (
                <><ChevronUp className="h-3 w-3" /> Ver menos</>
              ) : (
                <><ChevronDown className="h-3 w-3" /> +{risk.factors.length - 2} factores más</>
              )}
            </button>
          )}
        </>
      )}

      {/* CTAs según nivel */}
      {risk.level === "high" && (
        <div className="pt-1 border-t border-slate-200 dark:border-slate-800/60 space-y-1.5">
          <p className="text-[10px] text-red-600 dark:text-red-400 font-semibold">
            ⚠️ Riesgo alto detectado
          </p>
          {risk.suggestedSequence === "no_show" && (
            <p className="text-[10px] text-slate-600 dark:text-slate-400">
              Secuencia de reenganche post no-show disponible. Activa la secuencia desde Configuración → Notificaciones.
            </p>
          )}
          {risk.suggestedSequence === "reactivation" && (
            <p className="text-[10px] text-slate-600 dark:text-slate-400">
              Secuencia de reactivación recomendada. Activa la secuencia desde Configuración → Notificaciones.
            </p>
          )}
          <p className="text-[10px] text-slate-500 italic">
            Revisa los factores y-contacta con el paciente si procede.
          </p>
        </div>
      )}

      {risk.level === "medium" && (
        <p className="text-[10px] text-slate-500 italic pt-1 border-t border-slate-200 dark:border-slate-800/60">
          Vigilar la asistencia. Revisar alianza terapéutica en la próxima sesión.
        </p>
      )}

      {/* Disclaimer */}
      <p className="text-[8px] text-slate-400 italic">
        Cálculo local · Sin IA · No requiere consentimiento adicional
      </p>
    </div>
  );
}
