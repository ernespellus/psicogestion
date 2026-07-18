/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Entrevista inicial estructurada (anamnesis) del subapartado Evaluación.
// Renderiza la plantilla compilada desde `knowledge/07-entrevista-inicial.md`
// (src/generated/interviewTemplate.ts) y guarda las respuestas en
// `Patient.initialInterview`. El aviso de riesgo es determinista (alertOnYes en
// la plantilla) — nunca lo decide una IA. Las respuestas son datos clínicos:
// jamás salen en audit_logs ni logs (solo contadores).

import React, { useMemo, useState } from "react";
import { AlertTriangle, BookOpen, CheckCircle2, ClipboardList } from "lucide-react";
import { Patient, InitialInterview, InterviewAnswer } from "../../types";
import { INTERVIEW_TEMPLATE, GeneratedInterviewItem } from "../../generated/interviewTemplate";
import { KNOWLEDGE_VERSION } from "../../generated/knowledgeVersion";
import { localDB } from "../../utils/localDB";

interface InitialInterviewFormProps {
  patient: Patient;
  onPatientUpdated: (patient: Patient) => void;
}

interface DraftAnswer {
  value?: string | number;
  notes?: string;
  omitted?: boolean;
}

function draftFromInterview(interview?: InitialInterview): Record<string, DraftAnswer> {
  const draft: Record<string, DraftAnswer> = {};
  for (const answer of interview?.answers ?? []) {
    draft[answer.itemId] = {
      value: answer.value,
      notes: answer.notes,
      omitted: answer.status === "omitted",
    };
  }
  return draft;
}

/** Un ítem está "abordado" si tiene respuesta con contenido o fue omitido conscientemente. */
function isAddressed(item: GeneratedInterviewItem, draft?: DraftAnswer): boolean {
  if (!draft) return false;
  if (draft.omitted) return true;
  if (item.type === "text") return typeof draft.value === "string" && draft.value.trim() !== "";
  return draft.value !== undefined && draft.value !== "";
}

export default function InitialInterviewForm({ patient, onPatientUpdated }: InitialInterviewFormProps) {
  const [draft, setDraft] = useState<Record<string, DraftAnswer>>(() => draftFromInterview(patient.initialInterview));
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const allItems = useMemo(() => INTERVIEW_TEMPLATE.sections.flatMap(s => s.items), []);
  const addressedCount = allItems.filter(item => isAddressed(item, draft[item.id])).length;
  const requiredPending = allItems.filter(item => item.required && !isAddressed(item, draft[item.id]));
  const completed = !!patient.initialInterview?.completedDate;

  // Aviso determinista: algún ítem alertOnYes respondido afirmativamente (1).
  const riskAlert = allItems.some(item =>
    item.alertOnYes && !draft[item.id]?.omitted && Number(draft[item.id]?.value) === 1,
  );

  const setAnswer = (itemId: string, patch: Partial<DraftAnswer>) => {
    setSavedMsg(null);
    setDraft(prev => ({ ...prev, [itemId]: { ...prev[itemId], ...patch } }));
  };

  const persist = (markCompleted: boolean) => {
    const now = new Date().toISOString();
    const prevAnswers = new Map((patient.initialInterview?.answers ?? []).map(a => [a.itemId, a]));

    const answers: InterviewAnswer[] = allItems
      .filter(item => isAddressed(item, draft[item.id]))
      .map(item => {
        const d = draft[item.id];
        const prev = prevAnswers.get(item.id);
        const unchanged = prev
          && prev.value === d.value
          && prev.notes === d.notes
          && (prev.status === "omitted") === !!d.omitted;
        return {
          itemId: item.id,
          value: d.omitted ? undefined : d.value,
          notes: d.omitted ? undefined : d.notes,
          status: d.omitted ? "omitted" : "answered",
          answeredDate: unchanged ? prev.answeredDate : now,
        };
      });

    const interview: InitialInterview = {
      templateId: INTERVIEW_TEMPLATE.templateId,
      knowledgeVersion: KNOWLEDGE_VERSION,
      startedDate: patient.initialInterview?.startedDate ?? now,
      completedDate: markCompleted ? (patient.initialInterview?.completedDate ?? now) : patient.initialInterview?.completedDate,
      answers,
    };

    const updated: Patient = { ...patient, initialInterview: interview };
    localDB.savePatient(updated);

    // Auditoría sin datos clínicos: solo contadores (RGPD Art. 9).
    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: markCompleted ? "entrevista_inicial_completada" : "entrevista_inicial_guardada",
      details: `Entrevista inicial ${markCompleted ? "completada" : "guardada"} (${answers.length}/${allItems.length} ítems abordados).`,
    });

    onPatientUpdated(updated);
    setSavedMsg(markCompleted ? "Entrevista marcada como completada." : "Entrevista guardada.");
  };

  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-4">
      <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800/60">
        <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5 font-display">
          <ClipboardList className="h-4 w-4 text-teal-600" />
          Entrevista inicial (anamnesis estructurada)
        </h3>
        <span className={`text-[10px] font-bold ${completed ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400"}`}>
          {completed ? "Completada" : `${addressedCount}/${allItems.length} ítems`}
        </span>
      </div>

      <p className="text-[10px] text-slate-400 leading-snug flex items-start gap-1.5">
        <BookOpen className="h-3 w-3 shrink-0 mt-0.5" />
        <span>
          Plantilla compilada desde <span className="font-mono">knowledge/07-entrevista-inicial.md</span> (versión {KNOWLEDGE_VERSION}).
          Un ítem puede marcarse como omitido por decisión clínica; el cribado de riesgo es obligatorio siempre.
        </span>
      </p>

      {riskAlert && (
        <div className="flex items-start gap-2 p-2.5 rounded-md text-[11px] border bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/50">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span className="leading-snug font-semibold">
            Cribado de riesgo positivo. Valorar plan de seguridad y protocolo de riesgo antes de continuar la evaluación
            (knowledge/00-reglas-nucleo.md).
          </span>
        </div>
      )}

      <div className="space-y-4">
        {INTERVIEW_TEMPLATE.sections.map(section => (
          <div key={section.id} className="space-y-2">
            <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{section.title}</h4>
            {section.items.map(item => {
              const d = draft[item.id] ?? {};
              const addressed = isAddressed(item, d);
              return (
                <div key={item.id} className={`p-2.5 rounded border space-y-1.5 ${
                  addressed
                    ? "bg-slate-50/50 dark:bg-slate-950/20 border-slate-100 dark:border-slate-850"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                }`}>
                  <div className="flex items-start justify-between gap-2">
                    <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 leading-snug">
                      {item.label}
                      {item.required && <span className="text-red-500 ml-0.5">*</span>}
                    </label>
                    <button
                      type="button"
                      onClick={() => setAnswer(item.id, { omitted: !d.omitted })}
                      className={`text-[9px] font-bold shrink-0 cursor-pointer ${
                        d.omitted ? "text-amber-600 dark:text-amber-400" : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                      }`}
                    >
                      {d.omitted ? "Omitido (reactivar)" : "Omitir"}
                    </button>
                  </div>
                  <p className="text-[9px] text-slate-400 italic">Fuente: {item.source}</p>

                  {!d.omitted && item.type === "text" && (
                    <textarea
                      value={typeof d.value === "string" ? d.value : ""}
                      onChange={e => setAnswer(item.id, { value: e.target.value })}
                      rows={2}
                      className="w-full text-[11px] p-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                  )}

                  {!d.omitted && item.type === "number" && (
                    <input
                      type="number"
                      value={d.value ?? ""}
                      onChange={e => setAnswer(item.id, { value: e.target.value === "" ? undefined : Number(e.target.value) })}
                      className="w-28 text-[11px] p-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                  )}

                  {!d.omitted && item.type === "yesno_notes" && (
                    <div className="space-y-1.5">
                      <div className="flex gap-1.5">
                        {[{ v: 0, label: "No" }, { v: 1, label: "Sí" }].map(opt => (
                          <button
                            key={opt.v}
                            type="button"
                            onClick={() => setAnswer(item.id, { value: opt.v })}
                            className={`px-3 py-1 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                              Number(d.value) === opt.v && d.value !== undefined && d.value !== ""
                                ? opt.v === 1 && item.alertOnYes
                                  ? "bg-red-600 text-white border-red-600"
                                  : "bg-teal-600 text-white border-teal-600"
                                : "bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-teal-500"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <textarea
                        value={d.notes ?? ""}
                        onChange={e => setAnswer(item.id, { notes: e.target.value })}
                        rows={1}
                        placeholder="Notas (opcional)"
                        className="w-full text-[11px] p-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/60">
        <button
          type="button"
          onClick={() => persist(false)}
          className="px-3 py-1.5 rounded text-[11px] font-bold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer"
        >
          Guardar entrevista
        </button>
        <button
          type="button"
          onClick={() => persist(true)}
          disabled={requiredPending.length > 0}
          title={requiredPending.length > 0 ? `Faltan ${requiredPending.length} ítems obligatorios por responder u omitir` : undefined}
          className={`px-3 py-1.5 rounded text-[11px] font-bold border cursor-pointer ${
            requiredPending.length > 0
              ? "text-slate-400 border-slate-200 dark:border-slate-700 cursor-not-allowed"
              : "text-teal-700 dark:text-teal-400 border-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/30"
          }`}
        >
          Marcar como completada
        </button>
        {savedMsg && (
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3" /> {savedMsg}
          </span>
        )}
      </div>
    </div>
  );
}
