/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Subapartado "Evaluación" de la ficha del paciente: hila el recorrido
// diagnóstico completo — entrevista inicial → notas clínicas → pruebas
// (triaje + flujos deterministas) → contrastación/diferencial → diagnóstico.
// 100% determinista: los cálculos viven en src/utils/ (evaluationProcess,
// decisionFlows); este componente solo orquesta.
//
// RGPD: recibe SOLO metadatos de notas (id/fecha/título) — nunca `content`
// (categoría especial Art. 9, cifrado en la caché local).

import React, { useState } from "react";
import { FileText, FlaskConical, Workflow } from "lucide-react";
import { Patient, TriageResult } from "../../types";
import { deriveEvaluationProcess, suggestDiagnosis } from "../../utils/evaluationProcess";
import { AggregatedHypothesis } from "../../utils/decisionFlows";
import { localDB } from "../../utils/localDB";
import ProcessTimeline from "./ProcessTimeline";
import InitialInterviewForm from "./InitialInterviewForm";
import PatientHypothesesPanel from "./PatientHypothesesPanel";
import MotivoConsultaTriage from "./MotivoConsultaTriage";
import DiagnosisCloseGate, { shouldRequireDiagnosisGate, HIGH_SCORE_THRESHOLD } from "./DiagnosisCloseGate";
import ClinicalSupervisorPanel from "./ClinicalSupervisorPanel";
import DiagnosisProposalModal from "./DiagnosisProposalModal";
import type { HypothesisState } from "./useDecisionFlow";
import type { RedFlag } from "../../utils/redFlags";

export interface NoteMeta {
  id: string;
  date: string;
  title: string;
}

interface EvaluationHubProps {
  patient: Patient;
  notesMeta: NoteMeta[];
  onOpenGuidedFlow: (flowId?: string, triage?: TriageResult) => void;
  onPatientUpdated: (patient: Patient) => void;
  /** Volver a la Ficha Clínica (para leer notas completas). */
  onGoToFicha: () => void;
  /** Último evolutionScore disponible (de la nota más reciente con score &gt; 0). */
  latestEvolutionScore?: number;
}

/** Adapta las hipótesis agregadas al contrato del gate (solo usa id/label/score). */
function toHypothesisStates(hypotheses: AggregatedHypothesis[]): HypothesisState[] {
  return hypotheses.map(h => ({
    id: h.id,
    label: h.label,
    score: h.latestScore,
    metCriteria: h.metCriteria,
    missingCriteria: h.missingCriteria,
    metCriteriaLabeled: h.metCriteria.map(id => ({ id, label: id })),
    missingCriteriaLabeled: h.missingCriteria.map(id => ({ id, label: id })),
    totalCriteria: h.metCriteria.length + h.missingCriteria.length,
  }));
}

export default function EvaluationHub({ patient, notesMeta, onOpenGuidedFlow, onPatientUpdated, onGoToFicha, latestEvolutionScore }: EvaluationHubProps) {
  const state = deriveEvaluationProcess(patient, notesMeta.length);
  // Cierre desde el panel agregado: gate reflexivo (si procede) → modal de propuesta.
  const [proposing, setProposing] = useState<AggregatedHypothesis | null>(null);
  const [gatePassed, setGatePassed] = useState(false);

  const proposalRedFlags: RedFlag[] = proposing
    ? (patient.pastEvaluations?.find(e => e.id === proposing.latestEvaluationId)?.flowRun?.redFlags ?? [])
    : [];
  const needsGate = proposing
    ? shouldRequireDiagnosisGate(toHypothesisStates(state.hypotheses), proposalRedFlags)
    : false;

  const handleGateConfirm = () => {
    if (!proposing) return;
    // Mismo patrón de auditoría que el gate del asistente (PSI-21d).
    const avisos = [
      ...proposalRedFlags.map(f => f.label),
      ...state.hypotheses.filter(h => h.latestScore >= HIGH_SCORE_THRESHOLD).map(h => `${h.label} (${h.latestScore}%)`),
    ];
    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "diagnostico_confirmado_con_alertas",
      details: `Registro de diagnóstico desde el panel de hipótesis (${proposing.flowTitle}) confirmado con avisos activos: ${avisos.join("; ")}.`,
    });
    setGatePassed(true);
  };

  return (
    <div className="space-y-4">
      <ProcessTimeline state={state} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Paso 1: entrevista inicial estructurada */}
        <InitialInterviewForm patient={patient} onPatientUpdated={onPatientUpdated} />

        <div className="space-y-4">
          {/* Paso 2: notas clínicas en contexto (solo metadatos) */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-2">
            <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5 font-display">
              <FileText className="h-4 w-4 text-teal-600" />
              Notas clínicas ({notesMeta.length})
            </h3>
            {notesMeta.length === 0 ? (
              <p className="text-[11px] text-slate-400 italic">Sin notas registradas todavía.</p>
            ) : (
              <ul className="space-y-1">
                {notesMeta.slice(0, 6).map(n => (
                  <li key={n.id} className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="truncate pr-2">{n.title || "Sesión"}</span>
                    <span className="font-mono text-slate-400 shrink-0">{new Date(n.date).toLocaleDateString("es-ES")}</span>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={onGoToFicha}
              className="text-[10px] font-bold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
            >
              Ver notas completas en Ficha Clínica
            </button>
          </div>

          {/* Paso 3: pruebas sugeridas — triaje del motivo + evaluación guiada */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3">
            <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5 font-display">
              <FlaskConical className="h-4 w-4 text-teal-600" />
              Pruebas sugeridas (determinista)
            </h3>
            <MotivoConsultaTriage
              patient={patient}
              onOpenFlow={(flowId, triage) => onOpenGuidedFlow(flowId, triage)}
            />
            <button
              type="button"
              onClick={() => onOpenGuidedFlow()}
              className="w-full px-3 py-1.5 rounded text-[11px] font-bold border border-teal-600 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Workflow className="h-3.5 w-3.5" />
              Abrir evaluación guiada (elegir flujo)
            </button>
          </div>
        </div>
      </div>

      {/* Paso 4: contrastación de resultados y diagnóstico diferencial.
          Paso 5 (cierre): "Registrar diagnóstico" pasa por el gate reflexivo si
          hay banderas rojas o diferencial sin resolver. */}
      <PatientHypothesesPanel
        hypotheses={state.hypotheses}
        onOpenFlow={flowId => onOpenGuidedFlow(flowId)}
        onProposeDiagnosis={h => {
          setProposing(h);
          setGatePassed(false);
        }}
      />

      {/* Supervisor clínico IA (PSI-22, Phase A): colapsado por defecto. */}
      <ClinicalSupervisorPanel
        patient={patient}
        hypotheses={state.hypotheses}
        pastEvaluations={patient.pastEvaluations ?? []}
        latestEvolutionScore={latestEvolutionScore}
      />

      {proposing && needsGate && !gatePassed && (
        <DiagnosisCloseGate
          hypotheses={toHypothesisStates(state.hypotheses)}
          redFlags={proposalRedFlags}
          onConfirm={handleGateConfirm}
          onCancel={() => setProposing(null)}
        />
      )}

      {proposing && (!needsGate || gatePassed) && (() => {
        const flowRunSteps = patient.pastEvaluations?.find(e => e.id === proposing.latestEvaluationId)?.flowRun?.steps ?? [];
        const suggestion = suggestDiagnosis(proposing.flowId, proposing.id, flowRunSteps);
        return (
          <DiagnosisProposalModal
            patient={patient}
            prefill={{
              code: suggestion.code,
              hypothesisLabel: proposing.label,
              score: proposing.latestScore,
              testsAdministered: suggestion.testsAdministered,
            }}
            onSaved={onPatientUpdated}
            onClose={() => setProposing(null)}
          />
        );
      })()}
    </div>
  );
}
