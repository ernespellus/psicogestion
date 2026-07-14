/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Triaje híbrido de motivo de consulta → síntomas → flujos (PSI-48, ADR-16).
//
// Base local SIEMPRE (sin IA ni conexión): `runLocalTriage` sobre
// `patient.customFields["Motivo de Consulta"]` (nunca las notas clínicas). Mejora
// opcional con IA solo si `patient.aiProcessingConsent === true` (botón "Enriquecer
// con IA"); la extracción se mapea al mismo diccionario cerrado de
// `knowledge/06-triaje-sintomas.md` (garantía anti-alucinación server-side en
// `/api/gemini/triage`). Los chips son editables: el clínico confirma/quita antes de
// que nada precargue un flujo — solo se puede añadir desde el diccionario, nunca
// texto libre.

import React, { useEffect, useMemo, useState } from "react";
import { Sparkles, X, Plus, ClipboardList } from "lucide-react";
import type { Patient, TriageResult, TriageSymptomRef } from "../../types";
import { runLocalTriage, suggestedFlowsFromSymptoms } from "../../utils/triage";
import { TRIAGE_SYMPTOMS } from "../../generated/triageSymptoms";
import { KNOWLEDGE_VERSION } from "../../generated/knowledgeVersion";
import { DECISION_FLOWS } from "../../utils/decisionFlows";
import { fetchTriageAI } from "../../lib/triageApi";

interface MotivoConsultaTriageProps {
  patient: Patient;
  /** Abre el asistente de flujo de decisión (`DecisionFlowAssistant`) precargado. */
  onOpenFlow: (flowId: string, triage: TriageResult) => void;
}

export default function MotivoConsultaTriage({ patient, onOpenFlow }: MotivoConsultaTriageProps) {
  const motivo = patient.customFields?.["Motivo de Consulta"] || "";
  const [confirmed, setConfirmed] = useState<TriageSymptomRef[]>([]);
  const [usedAI, setUsedAI] = useState(false);
  const [loadingAI, setLoadingAI] = useState(false);
  const [addingId, setAddingId] = useState("");

  // Base local siempre, sin IA ni conexión — se recalcula si cambia el motivo.
  useEffect(() => {
    const local = runLocalTriage(motivo);
    setConfirmed(local.symptoms.map(s => ({ id: s.id, label: s.label, source: "local" as const })));
    setUsedAI(false);
  }, [motivo]);

  const suggestedFlows = useMemo(() => {
    const matches = confirmed.map(s => ({ flows: TRIAGE_SYMPTOMS.find(d => d.id === s.id)?.flows ?? [] }));
    return suggestedFlowsFromSymptoms(matches);
  }, [confirmed]);

  const availableToAdd = useMemo(
    () => TRIAGE_SYMPTOMS.filter(s => !confirmed.some(c => c.id === s.id)),
    [confirmed],
  );

  const removeSymptom = (id: string) => setConfirmed(prev => prev.filter(s => s.id !== id));

  // Solo se puede añadir un síntoma existente en el diccionario cerrado — nunca texto
  // libre (ADR-16: el diccionario marca el techo de vocabulario del triaje).
  const addSymptom = (id: string) => {
    const dictEntry = TRIAGE_SYMPTOMS.find(s => s.id === id);
    if (!dictEntry || confirmed.some(s => s.id === id)) return;
    setConfirmed(prev => [...prev, { id: dictEntry.id, label: dictEntry.label, source: "local" }]);
    setAddingId("");
  };

  const enrichWithAI = async () => {
    if (!motivo.trim()) return;
    setLoadingAI(true);
    try {
      const aiSymptoms = await fetchTriageAI(motivo, true);
      setConfirmed(prev => {
        const existingIds = new Set(prev.map(s => s.id));
        const merged = [...prev];
        for (const s of aiSymptoms) {
          if (!existingIds.has(s.id)) {
            merged.push({ id: s.id, label: s.label, source: "ia", frequency: s.frequency, duration: s.duration });
            existingIds.add(s.id);
          }
        }
        return merged;
      });
      setUsedAI(true);
    } finally {
      setLoadingAI(false);
    }
  };

  const handleOpenFlow = (flowId: string) => {
    const triage: TriageResult = {
      confirmedSymptoms: confirmed,
      suggestedFlows,
      usedAI,
      knowledgeVersion: KNOWLEDGE_VERSION,
    };
    onOpenFlow(flowId, triage);
  };

  if (!motivo.trim()) return null;

  return (
    <div className="bg-slate-50/50 dark:bg-slate-950/20 p-2.5 rounded border border-slate-100 dark:border-slate-850 space-y-2">
      <div className="flex justify-between items-center gap-2">
        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
          Síntomas detectados en el motivo de consulta
        </span>
        {patient.aiProcessingConsent === true && (
          <button
            type="button"
            onClick={enrichWithAI}
            disabled={loadingAI || !motivo.trim()}
            className="flex items-center gap-1 text-[10px] font-semibold text-teal-600 hover:text-teal-700 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="h-3 w-3" />
            {loadingAI ? "Enriqueciendo…" : "Enriquecer con IA"}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {confirmed.length === 0 && (
          <span className="text-slate-400 italic text-[10px]">Ningún síntoma del diccionario detectado.</span>
        )}
        {confirmed.map(s => (
          <span
            key={s.id}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 dark:bg-teal-950/25 text-teal-700 dark:text-teal-400 border border-teal-100 dark:border-teal-900"
          >
            {s.label}
            {s.source === "ia" && (
              <span className="text-[8px] font-bold uppercase text-teal-500 dark:text-teal-500/80">IA</span>
            )}
            <button
              type="button"
              onClick={() => removeSymptom(s.id)}
              aria-label={`Quitar ${s.label}`}
              className="hover:text-red-600 cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>

      {availableToAdd.length > 0 && (
        <div className="flex items-center gap-1.5">
          <select
            value={addingId}
            onChange={e => setAddingId(e.target.value)}
            className="flex-1 px-2 py-1 border border-slate-200 dark:border-slate-800 rounded text-[10px] bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"
          >
            <option value="">Añadir síntoma del diccionario…</option>
            {availableToAdd.map(s => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => addSymptom(addingId)}
            disabled={!addingId}
            className="p-1 bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 hover:text-teal-700 dark:hover:bg-teal-950/30 dark:hover:text-teal-300 text-slate-600 dark:text-slate-300 rounded disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      )}

      {suggestedFlows.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/65">
          {suggestedFlows.map(flowId => {
            const flowDef = DECISION_FLOWS.find(f => f.id === flowId);
            if (!flowDef) return null;
            return (
              <button
                key={flowId}
                type="button"
                onClick={() => handleOpenFlow(flowId)}
                className="flex items-center gap-1 px-2 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded text-[10px] font-semibold cursor-pointer"
              >
                <ClipboardList className="h-3 w-3" />
                Abrir cribado de {flowDef.title}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
