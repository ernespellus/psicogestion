/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Asistente de evaluación guiada (PSI-21c). Estrena `src/features/evaluaciones/`
// (ARQUITECTURA.md §7). Conduce un `DecisionFlow` compilado desde `knowledge/` paso a
// paso, muestra banderas rojas en cuanto aparecen (sin IA, sin conexión) y al terminar
// guarda el recorrido como `PastEvaluation` reutilizando `handleSaveEvaluation` de
// `PatientDetailsPage.tsx` (vía la prop `onSaveEvaluation`) — nunca duplica esa lógica.
//
// Extendido en PSI-48c: si viene de un triaje de motivo de consulta (`initialFlowId` +
// `triage`), salta la selección de flujo y precarga un paso sintético de triaje con
// las evidencias de los síntomas confirmados (ver `src/utils/triage.ts`,
// `evidencesForConfirmedSymptoms`). Fuera de alcance: nada de Gemini/IA en este
// componente (vive en `MotivoConsultaTriage.tsx`), nada de intervenciones (PSI-23).

import React, { useEffect, useMemo, useState } from "react";
import { Brain, ArrowRight, Check, X } from "lucide-react";
import type { FlowRunStep, Patient, PastEvaluation, TriageResult } from "../../types";
import { DECISION_FLOWS, getFlow } from "../../utils/decisionFlows";
import { evidencesForConfirmedSymptoms } from "../../utils/triage";
import { getInstrumentSeries } from "../../utils/evaluations";
import { toISODateLocal } from "../../utils/billing";
import { localDB } from "../../utils/localDB";
import { suggestDiagnosis } from "../../utils/evaluationProcess";
import { useDecisionFlow } from "./useDecisionFlow";
import RedFlagBanner from "./RedFlagBanner";
import HypothesisPanel from "./HypothesisPanel";
import DiagnosisCloseGate, { shouldRequireDiagnosisGate, HIGH_SCORE_THRESHOLD } from "./DiagnosisCloseGate";
import DiagnosisProposalModal from "./DiagnosisProposalModal";

interface DecisionFlowAssistantProps {
  patient: Patient;
  onSaveEvaluation: (evaluation: Partial<PastEvaluation>) => void;
  onClose: () => void;
  /** Flujo a abrir directamente, saltando la selección (PSI-48: viene del triaje). */
  initialFlowId?: string;
  /** Triaje de motivo de consulta que originó `initialFlowId` (PSI-48, ADR-16). */
  triage?: TriageResult;
  /** Notifica el paciente actualizado si se registra un diagnóstico al cerrar. */
  onPatientUpdated?: (patient: Patient) => void;
}

/** Estado tras guardar la evaluación: oferta OPCIONAL de registrar diagnóstico
 *  desde la hipótesis líder — nunca automático (ADR-18). */
interface PostSaveState {
  flowId: string;
  steps: FlowRunStep[];
  leader: { id: string; label: string; score: number };
}

function formatDDMM(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function DecisionFlowAssistant({
  patient,
  onSaveEvaluation,
  onClose,
  initialFlowId,
  triage,
  onPatientUpdated,
}: DecisionFlowAssistantProps) {
  const [flowId, setFlowId] = useState<string | undefined>(initialFlowId);
  const [inputValue, setInputValue] = useState("");
  const [showGate, setShowGate] = useState(false);
  const [postSave, setPostSave] = useState<PostSaveState | null>(null);
  const [showProposal, setShowProposal] = useState(false);

  // Paso sintético de triaje (PSI-48c): evidencias de los síntomas confirmados que
  // pertenecen a los criterios del flujo elegido. `stepId: "__triage__"` no colisiona
  // con ningún stepId real de `knowledge/flows/` — inocuo para
  // buildResults/redFlags/recommendations (diseño aprobado de PSI-48, riesgo 6).
  const seedStep: FlowRunStep | undefined = useMemo(() => {
    if (!triage || !flowId) return undefined;
    const flowDef = getFlow(flowId);
    const criterionIds = (flowDef?.criteria ?? []).map(c => c.id);
    const evidences = evidencesForConfirmedSymptoms(
      triage.confirmedSymptoms.map(s => s.id),
      criterionIds,
    );
    return { stepId: "__triage__", answer: "triaje", evidences };
  }, [triage, flowId]);

  const {
    flow,
    currentStepId,
    terminated,
    redFlags,
    hypotheses,
    recommendations,
    submitStep,
    buildResults,
    buildFlowRun,
    reset,
  } = useDecisionFlow(flowId, { seedStep, triage });

  useEffect(() => {
    setInputValue("");
  }, [currentStepId]);

  const currentStep = flow && currentStepId ? flow.steps[currentStepId] : undefined;

  // "Usar resultado del DD/MM" (diseño aprobado 21c): si hay una aplicación previa
  // reciente del mismo instrumento en la ficha del paciente, ofrecer prellenar.
  const priorSeries = currentStep?.instrument
    ? getInstrumentSeries(patient.pastEvaluations ?? [], currentStep.instrument)
    : [];
  const priorResult = priorSeries[priorSeries.length - 1];

  const handleSelectFlow = (id: string) => {
    setFlowId(id);
    reset();
  };

  const handleSubmit = () => {
    const value = Number(inputValue);
    if (Number.isNaN(value)) return;
    submitStep({ score: value });
  };

  const finalizeSave = () => {
    const flowRun = buildFlowRun();
    onSaveEvaluation({
      date: toISODateLocal(),
      tests: flow?.title ?? "Evaluación guiada",
      status: "pasado",
      results: buildResults(),
      flowRun,
      observations: recommendations.map(r => r.text).join(" "),
    });

    // Paso opcional: ofrecer registrar el diagnóstico CIE-11 desde la hipótesis
    // líder. Solo una oferta — el clínico decide; "Ahora no" cierra sin más.
    const leader = [...hypotheses].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))[0];
    if (flow && flowRun && leader) {
      setPostSave({ flowId: flow.id, steps: flowRun.steps, leader: { id: leader.id, label: leader.label, score: leader.score } });
      return;
    }
    onClose();
  };

  const handleFinishClick = () => {
    if (shouldRequireDiagnosisGate(hypotheses, redFlags)) {
      setShowGate(true);
      return;
    }
    finalizeSave();
  };

  // Gate reflexivo de cierre de diagnóstico (PSI-21d): confirmar con alertas
  // activas queda registrado en audit_logs (RGPD, trazabilidad de decisiones
  // sobre datos de salud).
  const handleGateConfirm = () => {
    const avisos = [
      ...redFlags.map(f => f.label),
      ...hypotheses.filter(h => h.score >= HIGH_SCORE_THRESHOLD).map(h => `${h.label} (${h.score}%)`),
    ];
    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "diagnostico_confirmado_con_alertas",
      details: `Cierre de evaluación guiada (${flow?.title ?? flowId}) confirmado con avisos activos: ${avisos.join("; ")}.`,
    });
    setShowGate(false);
    finalizeSave();
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-lg p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center pb-2.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1.5">
            <Brain className="h-4.5 w-4.5 text-teal-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
              Evaluación Guiada (Flujo de Decisión Clínica)
            </h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Selección de flujo */}
        {!flow && (
          <div className="space-y-2">
            <p className="text-xs text-slate-500">Elige el flujo de decisión clínica a seguir para {patient.name}:</p>
            {DECISION_FLOWS.map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => handleSelectFlow(f.id)}
                className="w-full text-left p-3 border border-slate-200 dark:border-slate-800 rounded-md hover:bg-teal-50/55 hover:border-teal-300 dark:hover:bg-teal-950/20 dark:hover:border-teal-900 cursor-pointer transition-all"
              >
                <span className="font-bold text-xs block text-slate-800 dark:text-slate-200">{f.title}</span>
                <span className="text-[9px] text-slate-400 font-mono">{f.source}</span>
              </button>
            ))}
          </div>
        )}

        {/* Paso en curso */}
        {flow && !terminated && currentStep && (
          <div className="space-y-3">
            <RedFlagBanner flags={redFlags} />

            <div className="space-y-1.5">
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                {currentStep.instrument ? `Puntuación total ${currentStep.instrument}` : currentStep.question}
              </label>
              <input
                type="number"
                value={inputValue}
                onChange={e => setInputValue(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500 font-mono"
                placeholder="Introduce la puntuación"
              />

              {priorResult && (
                <button
                  type="button"
                  onClick={() => setInputValue(String(priorResult.rawScore))}
                  className="text-[10px] font-semibold text-teal-600 hover:text-teal-700"
                >
                  Usar resultado del {formatDDMM(priorResult.date)} ({priorResult.rawScore})
                </button>
              )}
            </div>

            <div className="flex justify-end pt-2.5 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={inputValue === ""}
                className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white rounded text-xs flex items-center gap-1 font-semibold"
              >
                <span>Siguiente</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}

        {/* Oferta opcional tras guardar: registrar diagnóstico CIE-11 (ADR-18) */}
        {postSave && (
          <div className="space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
              Evaluación guardada. La hipótesis líder es <strong>{postSave.leader.label}</strong> ({postSave.leader.score}%).
              ¿Quieres registrar ahora el diagnóstico CIE-11 en la ficha? El código propuesto se puede revisar o cambiar.
            </p>
            <div className="flex justify-end gap-2 pt-2.5 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 border border-slate-200 dark:border-slate-850 rounded text-xs text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-950 cursor-pointer"
              >
                Ahora no
              </button>
              <button
                type="button"
                onClick={() => setShowProposal(true)}
                className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded text-xs font-semibold cursor-pointer"
              >
                Registrar diagnóstico…
              </button>
            </div>
          </div>
        )}

        {/* Resumen final */}
        {flow && terminated && !postSave && (
          <div className="space-y-3">
            <RedFlagBanner flags={redFlags} />

            <div className="space-y-1.5">
              <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Recomendaciones</h4>
              {recommendations.map((r, i) => (
                <div key={i} className="p-2.5 bg-slate-50 dark:bg-slate-950 rounded-md border border-slate-100 dark:border-slate-800">
                  <p className="text-xs text-slate-700 dark:text-slate-300">{r.text}</p>
                  <p className="text-[9px] text-slate-400 font-mono italic">Fuente: {r.source}</p>
                </div>
              ))}
            </div>

            <HypothesisPanel hypotheses={hypotheses} redFlags={redFlags} />

            <div className="flex justify-end pt-2.5 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleFinishClick}
                className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded text-xs flex items-center gap-1 font-semibold"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Finalizar y guardar evaluación</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {showGate && (
        <DiagnosisCloseGate
          hypotheses={hypotheses}
          redFlags={redFlags}
          onConfirm={handleGateConfirm}
          onCancel={() => setShowGate(false)}
        />
      )}

      {showProposal && postSave && (() => {
        const suggestion = suggestDiagnosis(postSave.flowId, postSave.leader.id, postSave.steps);
        return (
          <DiagnosisProposalModal
            patient={patient}
            prefill={{
              code: suggestion.code,
              hypothesisLabel: postSave.leader.label,
              score: postSave.leader.score,
              testsAdministered: suggestion.testsAdministered,
            }}
            onSaved={updated => onPatientUpdated?.(updated)}
            onClose={() => {
              setShowProposal(false);
              onClose();
            }}
          />
        );
      })()}
    </div>
  );
}
