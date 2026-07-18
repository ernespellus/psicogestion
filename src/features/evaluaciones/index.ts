/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Barrel de la feature `evaluaciones` (PSI-21c/21d). Primera feature en
// `src/features/` (ARQUITECTURA.md §7): componente(s) + hook + lógica de UI del
// asistente de evaluación guiada. El motor puro sigue en `src/utils/decisionFlows.ts`
// y `src/utils/redFlags.ts` — esta carpeta solo conduce React sobre él.

export { default as DecisionFlowAssistant } from "./DecisionFlowAssistant";
export { default as RedFlagBanner } from "./RedFlagBanner";
export { default as HypothesisPanel } from "./HypothesisPanel";
export { default as DiagnosisCloseGate, shouldRequireDiagnosisGate, HIGH_SCORE_THRESHOLD, MIN_HIGH_SCORE_HYPOTHESES } from "./DiagnosisCloseGate";
export { default as MotivoConsultaTriage } from "./MotivoConsultaTriage";
export { default as EvaluationHub } from "./EvaluationHub";
export { default as InitialInterviewForm } from "./InitialInterviewForm";
export { default as ProcessTimeline } from "./ProcessTimeline";
export { default as PatientHypothesesPanel } from "./PatientHypothesesPanel";
export { default as DiagnosisProposalModal } from "./DiagnosisProposalModal";
export { default as ClinicalSupervisorPanel } from "./ClinicalSupervisorPanel";
export type { NoteMeta } from "./EvaluationHub";
export { useDecisionFlow } from "./useDecisionFlow";
export type { HypothesisState, CriterionState, UseDecisionFlowResult, UseDecisionFlowOptions } from "./useDecisionFlow";
