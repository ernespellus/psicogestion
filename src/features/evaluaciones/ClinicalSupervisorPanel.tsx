/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Panel "Supervisor" del subapartado Evaluación (PSI-22, Phase A).
//
// Funcionalidad Phase A:
//   - collapsed por defecto con disclaimer permanente;
//   - al expandir: solicita sugerencias al endpoint /api/gemini/clinical-suggestions
//     (solo si aiProcessingConsent=true y hay hipótesis con score);
//   - muestra las sugerencias con aceptarlas/descartarlas (requiere razón);
//   - el veredicto se persiste en localDB y sincroniza (suggestion_feedback).
//   - Sin IA disponible: el disclaimer advierte y el flujo local de PSI-21 cubre el caso.
//
// ADR-15: la IA anota las hipótesis existentes con etiqueta cualitativa
// ("apoyada" / "a_explorar" / "falta_evaluar") y puede proponer hipótesis nuevas,
// pero NUNCA modifica el % del score determinista de PSI-21.

import React, { useState, useCallback } from "react";
import { Brain, ChevronDown, ChevronUp, Check, X, Loader2, AlertTriangle } from "lucide-react";
import type { Patient, PastEvaluation, ClinicalSuggestionsResponse } from "../../types";
import type { AggregatedHypothesis } from "../../utils/decisionFlows";
import { fetchClinicalSuggestions, buildClinicalSuggestionsPayload } from "../../lib/clinicalSuggestionsApi";
import { localDB } from "../../utils/localDB";
import { KNOWLEDGE_HASH } from "../../generated/knowledgeVersion";

interface ClinicalSupervisorPanelProps {
  patient: Patient;
  hypotheses: AggregatedHypothesis[];
  pastEvaluations: PastEvaluation[];
  latestEvolutionScore?: number;
  onSuggestionFeedback?: () => void;
}

/**懿 Color + texto para la etiqueta cualitativa de la IA (ADR-15). */
function qualificationBadge(label: string): { cls: string; text: string } {
  if (label === "apoyada")
    return { cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300", text: "Apoyada" };
  if (label === "a_explorar")
    return { cls: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300", text: "A explorar" };
  return { cls: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300", text: "Falta evaluar" };
}

/** Feedback ya registrado para un targetId concreto. */
function existingFeedback(
  feedbacks: { targetType: string; targetId: string; verdict: string }[],
  targetType: string,
  targetId: string,
) {
  return feedbacks.find(f => f.targetType === targetType && f.targetId === targetId);
}

export default function ClinicalSupervisorPanel({
  patient, hypotheses, pastEvaluations, latestEvolutionScore, onSuggestionFeedback,
}: ClinicalSupervisorPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<ClinicalSuggestionsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Map of "targetType:targetId" → reason string
  const [reasons, setReasons] = useState<Record<string, string>>({});
  // Feedbacks ya enviados (persisted locally)
  const [sentFeedback, setSentFeedback] = useState<{ targetType: string; targetId: string; verdict: string }[]>([]);

  const feedbacks = localDB.getSuggestionFeedback().filter(f => f.patientId === patient.id);

  const handleLoad = useCallback(async () => {
    if (!patient.aiProcessingConsent) return;
    if (hypotheses.length === 0) return;

    setLoading(true);
    setError(null);
    setSuggestions(null);

    try {
      const age = patient.dateOfBirth
        ? Math.floor((Date.now() - new Date(patient.dateOfBirth).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
        : 0;
      const diagnoses = (patient.diagnoses ?? [])
        .filter(d => d.status === "activo" || !d.status)
        .map(d => ({ code: d.code, name: d.name }));

      const payload = buildClinicalSuggestionsPayload(
        patient.id, age, diagnoses, pastEvaluations,
        latestEvolutionScore, hypotheses, KNOWLEDGE_HASH,
      );
      const result = await fetchClinicalSuggestions(payload);
      setSuggestions(result);
    } catch {
      setError("No se pudieron cargar las sugerencias.");
    } finally {
      setLoading(false);
    }
  }, [patient, hypotheses, pastEvaluations, latestEvolutionScore]);

  const toggleExpand = async () => {
    if (!expanded) {
      if (!suggestions && !loading) {
        await handleLoad();
      }
    }
    setExpanded(e => !e);
  };

  const setReason = (key: string, value: string) => {
    setReasons(r => ({ ...r, [key]: value }));
  };

  const submitFeedback = (
    targetType: "hypothesis_qualification" | "proposed_instrument" | "proposed_anomaly" | "next_step",
    targetId: string,
    verdict: "aceptado" | "descartado",
  ) => {
    const reason = reasons[`${targetType}:${targetId}`] || "";
    // Persist in localDB (syncs automatically)
    localDB.addSuggestionFeedback({
      patientId: patient.id,
      suggestionHash: suggestions ? btoa(JSON.stringify(suggestions).slice(0, 100)) : "",
      targetType,
      targetId,
      verdict,
      reason,
    });
    // Audit log
    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: `supervisor_ai_${verdict}`,
      details: `[PSI-22] Supervisor IA: ${verdict} ${targetType} "${targetId}"${reason ? ` — Razón: ${reason}` : ""}.`,
    });
    setSentFeedback(s => [...s, { targetType, targetId, verdict }]);
    onSuggestionFeedback?.();
  };

  // Collect all feedbackable items from the suggestions response
  const allItems: {
    type: "hypothesis_qualification" | "proposed_instrument" | "proposed_anomaly" | "next_step";
    id: string;
    label: string;
    detail: string;
    source: string;
  }[] = [];

  if (suggestions) {
    for (const q of suggestions.hypothesisQualifications) {
      allItems.push({
        type: "hypothesis_qualification",
        id: q.hypothesisId,
        label: hypotheses.find(h => h.id === q.hypothesisId)?.label ?? q.hypothesisId,
        detail: q.justification,
        source: q.source,
      });
    }
    for (const inst of suggestions.proposedInstruments) {
      allItems.push({ type: "proposed_instrument", id: inst.instrument, label: inst.instrument, detail: inst.reason, source: inst.source });
    }
    for (const anom of suggestions.proposedAnomalies) {
      allItems.push({ type: "proposed_anomaly", id: anom.type + ":" + anom.description.slice(0, 20), label: `[${anom.type}]`, detail: anom.description, source: anom.source });
    }
    allItems.push({ type: "next_step", id: "next_step", label: "Próximo paso", detail: suggestions.nextStep, source: suggestions.source });
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs overflow-hidden">
      {/* Header — siempre visible */}
      <button
        type="button"
        onClick={toggleExpand}
        className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-200 font-display">
          <Brain className="h-4 w-4 text-violet-600 dark:text-violet-400" />
          Supervisor IA
          {suggestions && (
            <span className="text-[10px] font-normal text-slate-400">
              ({allItems.length} sugerencia{suggestions && allItems.length !== 1 ? "s" : ""})
            </span>
          )}
        </span>
        {expanded ? (
          <ChevronUp className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-400" />
        )}
      </button>

      {/* Disclaimer — siempre visible si está cerrado */}
      {!expanded && (
        <div className="px-4 pb-3">
          {!patient.aiProcessingConsent ? (
            <p className="text-[10px] text-amber-600 dark:text-amber-400 flex items-start gap-1.5">
              <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5" />
              <span>Sin consentimiento de IA activo. El Supervisor IA no está disponible para este paciente.</span>
            </p>
          ) : (
            <p className="text-[10px] text-slate-400 italic">
              Supervisor clínico de IA — Phase A: hipótesis, instrumentos y señales de alerta. Usa el motor local de PSI-21 para el análisis determinista.
            </p>
          )}
        </div>
      )}

      {/* Expanded content */}
      {expanded && (
        <div className="px-4 pb-4 space-y-4">
          {/* Disclaimer permanente */}
          <div className="flex items-start gap-2 p-2 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
            <p className="text-[10px] text-amber-700 dark:text-amber-300 leading-relaxed">
              <strong>Limitaciones del Supervisor IA:</strong> las sugerencias no sustituyen el juicio clínico. Los porcentajes del panel de hipótesis son deterministas y fijos — la IA solo los anota cualitativamente (ADR-15). Necesitas el consentimiento de IA del paciente para usar esta función.
            </p>
          </div>

          {/* Sin consentimiento */}
          {!patient.aiProcessingConsent && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
              Solicita el consentimiento de IA al paciente desde su ficha para activar el Supervisor.
            </p>
          )}

          {/* Sin hipótesis */}
          {patient.aiProcessingConsent && hypotheses.length === 0 && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
              Completa al menos un recorrido de evaluación guiada para activar las sugerencias del Supervisor.
            </p>
          )}

          {/* Loading */}
          {loading && (
            <div className="flex items-center gap-2 text-[11px] text-slate-500 py-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Consultando Supervisor IA…</span>
            </div>
          )}

          {/* Error */}
          {error && (
            <p className="text-[11px] text-red-600 dark:text-red-400">{error}</p>
          )}

          {/* Sugerencias cargadas */}
          {suggestions && !loading && (
            <div className="space-y-3">
              {/* Anotaciones sobre hipótesis existentes (ADR-15) */}
              {suggestions.hypothesisQualifications.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">Anotaciones sobre hipótesis</p>
                  {suggestions.hypothesisQualifications.map(q => {
                    const hyp = hypotheses.find(h => h.id === q.hypothesisId);
                    const badge = qualificationBadge(q.label);
                    const key = `hypothesis_qualification:${q.hypothesisId}`;
                    const prev = existingFeedback([...sentFeedback, ...feedbacks], "hypothesis_qualification", q.hypothesisId);
                    return (
                      <div key={q.hypothesisId} className="p-2.5 rounded border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {hyp?.label ?? q.hypothesisId}
                            {hyp && (
                              <span className="ml-1.5 text-[10px] font-mono text-slate-400">({hyp.latestScore}%)</span>
                            )}
                          </span>
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${badge.cls}`}>{badge.text}</span>
                        </div>
                        <p className="text-[10px] text-slate-600 dark:text-slate-300">{q.justification}</p>
                        <p className="text-[9px] text-slate-400">Fuente: {q.source}</p>
                        {!prev ? (
                          <div className="flex flex-col gap-1 pt-1">
                            <textarea
                              rows={2}
                              value={reasons[key] ?? ""}
                              onChange={e => setReason(key, e.target.value)}
                              placeholder="Razón o corrección (opcional, alimenta PSI-46)…"
                              className="text-[10px] w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 resize-none text-slate-700 dark:text-slate-200 placeholder-slate-400"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => submitFeedback("hypothesis_qualification", q.hypothesisId, "aceptado")}
                                className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 cursor-pointer"
                              >
                                <Check className="h-3 w-3" /> Aceptar
                              </button>
                              <button
                                type="button"
                                onClick={() => submitFeedback("hypothesis_qualification", q.hypothesisId, "descartado")}
                                className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-900/40 dark:text-red-300 cursor-pointer"
                              >
                                <X className="h-3 w-3" /> Descartar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[9px] font-bold text-slate-400 pt-1">
                            ✓ {prev.verdict === "aceptado" ? "Aceptado" : "Descartado"}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Instrumentos propuestos */}
              {suggestions.proposedInstruments.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">Instrumentos complementarios</p>
                  {suggestions.proposedInstruments.map(inst => {
                    const key = `proposed_instrument:${inst.instrument}`;
                    const prev = existingFeedback([...sentFeedback, ...feedbacks], "proposed_instrument", inst.instrument);
                    return (
                      <div key={inst.instrument} className="p-2.5 rounded border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{inst.instrument}</span>
                        </div>
                        <p className="text-[10px] text-slate-600 dark:text-slate-300">{inst.reason}</p>
                        <p className="text-[9px] text-slate-400">Fuente: {inst.source}</p>
                        {!prev ? (
                          <div className="flex flex-col gap-1 pt-1">
                            <textarea
                              rows={2}
                              value={reasons[key] ?? ""}
                              onChange={e => setReason(key, e.target.value)}
                              placeholder="Razón o corrección (opcional)…"
                              className="text-[10px] w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 resize-none text-slate-700 dark:text-slate-200 placeholder-slate-400"
                            />
                            <div className="flex gap-2">
                              <button type="button" onClick={() => submitFeedback("proposed_instrument", inst.instrument, "aceptado")} className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 cursor-pointer">
                                <Check className="h-3 w-3" /> Aceptar
                              </button>
                              <button type="button" onClick={() => submitFeedback("proposed_instrument", inst.instrument, "descartado")} className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-900/40 dark:text-red-300 cursor-pointer">
                                <X className="h-3 w-3" /> Descartar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[9px] font-bold text-slate-400 pt-1">✓ {prev.verdict === "aceptado" ? "Aceptado" : "Descartado"}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Anomalías / comorbilidades */}
              {suggestions.proposedAnomalies.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">Señales de alerta / comorbilidad</p>
                  {suggestions.proposedAnomalies.map((anom, i) => {
                    const id = anom.type + ":" + anom.description.slice(0, 20);
                    const key = `proposed_anomaly:${id}`;
                    const prev = existingFeedback([...sentFeedback, ...feedbacks], "proposed_anomaly", id);
                    return (
                      <div key={i} className="p-2.5 rounded border border-amber-100 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 space-y-1">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                          <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase">{anom.type}</span>
                        </div>
                        <p className="text-[10px] text-slate-700 dark:text-slate-300">{anom.description}</p>
                        <p className="text-[9px] text-slate-400">Fuente: {anom.source}</p>
                        {!prev ? (
                          <div className="flex flex-col gap-1 pt-1">
                            <textarea
                              rows={2}
                              value={reasons[key] ?? ""}
                              onChange={e => setReason(key, e.target.value)}
                              placeholder="Razón o corrección (opcional)…"
                              className="text-[10px] w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 resize-none text-slate-700 dark:text-slate-200 placeholder-slate-400"
                            />
                            <div className="flex gap-2">
                              <button type="button" onClick={() => submitFeedback("proposed_anomaly", id, "aceptado")} className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 cursor-pointer">
                                <Check className="h-3 w-3" /> Aceptar
                              </button>
                              <button type="button" onClick={() => submitFeedback("proposed_anomaly", id, "descartado")} className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-900/40 dark:text-red-300 cursor-pointer">
                                <X className="h-3 w-3" /> Descartar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[9px] font-bold text-slate-400 pt-1">✓ {prev.verdict === "aceptado" ? "Aceptado" : "Descartado"}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Próximo paso */}
              {suggestions.nextStep && (
                <div className="space-y-2">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">Próximo paso sugerido</p>
                  <div className="p-2.5 rounded border border-violet-100 dark:border-violet-900 bg-violet-50/50 dark:bg-violet-950/20 space-y-1">
                    <p className="text-[11px] font-semibold text-violet-700 dark:text-violet-300">PRÓXIMO PASO</p>
                    <p className="text-[11px] text-slate-700 dark:text-slate-200">{suggestions.nextStep}</p>
                    <p className="text-[9px] text-slate-400">Fuente: {suggestions.source}</p>
                    {(() => {
                      const prev = existingFeedback([...sentFeedback, ...feedbacks], "next_step", "next_step");
                      return !prev ? (
                        <div className="flex flex-col gap-1 pt-1">
                          <textarea
                            rows={2}
                            value={reasons["next_step:next_step"] ?? ""}
                            onChange={e => setReason("next_step:next_step", e.target.value)}
                            placeholder="Razón o corrección (opcional)…"
                            className="text-[10px] w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 resize-none text-slate-700 dark:text-slate-200 placeholder-slate-400"
                          />
                          <div className="flex gap-2">
                            <button type="button" onClick={() => submitFeedback("next_step", "next_step", "aceptado")} className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 cursor-pointer">
                              <Check className="h-3 w-3" /> Aceptar
                            </button>
                            <button type="button" onClick={() => submitFeedback("next_step", "next_step", "descartado")} className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-900/40 dark:text-red-300 cursor-pointer">
                              <X className="h-3 w-3" /> Descartar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[9px] font-bold text-slate-400 pt-1">✓ {prev.verdict === "aceptado" ? "Aceptado" : "Descartado"}</p>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
