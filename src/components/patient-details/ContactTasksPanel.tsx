/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { Phone, Mail, Check, X, AlertTriangle, TrendingDown, Activity } from "lucide-react";
import { ContactTask } from "../../types";
import { localDB } from "../../utils/localDB";

interface ContactTasksPanelProps {
  patientId: string;
  /** Callback para recargar las tareas tras un cambio. */
  onTasksChanged?: () => void;
}

const REASON_LABELS: Record<ContactTask["reason"], { label: string; icon: React.ReactNode; color: string }> = {
  phq9_item9: {
    label: "PHQ-9 ítem 9 positivo",
    icon: <AlertTriangle className="h-3 w-3" />,
    color: "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40 text-red-700 dark:text-red-300",
  },
  psychometric_decline: {
    label: "Deterioro psicométrico",
    icon: <TrendingDown className="h-3 w-3" />,
    color: "bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/40 text-amber-700 dark:text-amber-300",
  },
  clinical_risk: {
    label: "Alerta clínica",
    icon: <Activity className="h-3 w-3" />,
    color: "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40 text-red-700 dark:text-red-300",
  },
};

export default function ContactTasksPanel({ patientId, onTasksChanged }: ContactTasksPanelProps) {
  const tasks = localDB.getContactTasksByPatient(patientId).sort((a, b) => {
    if (a.status !== b.status) return a.status === "pending" ? -1 : 1;
    if (a.priority !== b.priority) return a.priority === "high" ? -1 : 1;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolveNotes, setResolveNotes] = useState("");
  const [dismissingId, setDismissingId] = useState<string | null>(null);

  const handleResolve = (taskId: string) => {
    localDB.resolveContactTask(taskId, resolveNotes || undefined);
    setResolvingId(null);
    setResolveNotes("");
    onTasksChanged?.();
  };

  const handleDismiss = (taskId: string) => {
    localDB.dismissContactTask(taskId);
    setDismissingId(null);
    onTasksChanged?.();
  };

  if (tasks.length === 0) return null;

  const pending = tasks.filter(t => t.status === "pending");
  const resolved = tasks.filter(t => t.status !== "pending");

  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3">
      <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800/60">
        <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5 font-display">
          <Phone className="h-4 w-4 text-teal-600" />
          Contactar con Profesionales
          {pending.length > 0 && (
            <span className="ml-1 px-1.5 py-0.5 bg-red-600 text-white text-[9px] font-bold rounded-full">
              {pending.length}
            </span>
          )}
        </h3>
      </div>

      {/* Tareas pendientes */}
      {pending.length > 0 && (
        <div className="space-y-2">
          {pending.map(task => {
            const reasonInfo = REASON_LABELS[task.reason];
            return (
              <div
                key={task.id}
                className={`p-2.5 rounded border space-y-1.5 ${reasonInfo.color}`}
              >
                <div className="flex justify-between items-start gap-2">
                  <div className="flex items-start gap-1.5">
                    <span className="mt-0.5 shrink-0">{reasonInfo.icon}</span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[11px]">{task.linkedContactName}</span>
                        {task.priority === "high" && (
                          <span className="text-[8px] font-bold uppercase bg-red-600 text-white px-1 rounded">
                            Urgente
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-[10px] opacity-80">
                        <span>{reasonInfo.label}</span>
                        <span>·</span>
                        <span>
                          {new Date(task.createdAt).toLocaleDateString("es-ES", {
                            day: "2-digit",
                            month: "short",
                          })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Acciones rápidas */}
                  <div className="flex gap-1 shrink-0">
                    {task.linkedContactPhone && (
                      <a
                        href={`tel:${task.linkedContactPhone}`}
                        className="flex items-center gap-1 px-2 py-1 bg-white dark:bg-slate-800 rounded text-[10px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 border border-slate-200 dark:border-slate-700"
                        title="Llamar"
                      >
                        <Phone className="h-3 w-3" />
                      </a>
                    )}
                    {task.linkedContactEmail && (
                      <a
                        href={`mailto:${task.linkedContactEmail}?subject=Derivación paciente ${task.patientName}`}
                        className="flex items-center gap-1 px-2 py-1 bg-white dark:bg-slate-800 rounded text-[10px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 border border-slate-200 dark:border-slate-700"
                        title="Enviar email"
                      >
                        <Mail className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Razón de la alerta */}
                <div className="pl-5 text-[10px] opacity-75 italic">
                  Paciente: {task.patientName}
                </div>

                {/* Resolver / Descartar */}
                {resolvingId === task.id ? (
                  <div className="pl-5 space-y-1.5">
                    <textarea
                      value={resolveNotes}
                      onChange={e => setResolveNotes(e.target.value)}
                      placeholder="Notas del contacto (opcional)…"
                      rows={2}
                      className="w-full px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-[10px] resize-none"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleResolve(task.id)}
                        className="flex items-center gap-1 px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-semibold cursor-pointer"
                      >
                        <Check className="h-3 w-3" /> Confirmar contacto
                      </button>
                      <button
                        onClick={() => { setResolvingId(null); setResolveNotes(""); }}
                        className="flex items-center gap-1 px-2 py-1 text-slate-500 hover:text-slate-700 text-[10px] cursor-pointer"
                      >
                        <X className="h-3 w-3" /> Cancelar
                      </button>
                    </div>
                  </div>
                ) : dismissingId === task.id ? (
                  <div className="pl-5 space-y-1.5">
                    <p className="text-[10px] text-slate-600 dark:text-slate-400">
                      ¿Descartar esta tarea? Se marcará como descartada sin registro de contacto.
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleDismiss(task.id)}
                        className="flex items-center gap-1 px-2 py-1 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-300 rounded text-[10px] font-semibold cursor-pointer"
                      >
                        Descartar
                      </button>
                      <button
                        onClick={() => setDismissingId(null)}
                        className="flex items-center gap-1 px-2 py-1 text-slate-500 text-[10px] cursor-pointer"
                      >
                        <X className="h-3 w-3" /> Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pl-5 flex gap-2">
                    <button
                      onClick={() => setResolvingId(task.id)}
                      className="flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                    >
                      <Check className="h-3 w-3" /> Contacto realizado
                    </button>
                    <button
                      onClick={() => setDismissingId(task.id)}
                      className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-slate-600 hover:underline cursor-pointer"
                    >
                      <X className="h-3 w-3" /> Descartar
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Tareas resueltas (colapsadas) */}
      {resolved.length > 0 && (
        <details className="group">
          <summary className="flex items-center gap-1.5 text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer list-none">
            <span className="font-semibold">Historial ({resolved.length})</span>
          </summary>
          <div className="mt-2 space-y-1.5 opacity-70">
            {resolved.map(task => (
              <div
                key={task.id}
                className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 p-1.5 rounded bg-slate-50 dark:bg-slate-950/40"
              >
                <div className="flex items-center gap-1.5">
                  {task.status === "contacted" ? (
                    <Check className="h-3 w-3 text-emerald-500" />
                  ) : (
                    <X className="h-3 w-3 text-slate-400" />
                  )}
                  <span>{task.linkedContactName}</span>
                  <span>·</span>
                  <span className="capitalize">
                    {task.reason === "phq9_item9" ? "PHQ-9" : task.reason === "psychometric_decline" ? "Deterioro" : "Alerta"}
                  </span>
                </div>
                <span>
                  {task.resolvedAt
                    ? new Date(task.resolvedAt).toLocaleDateString("es-ES", { day: "2-digit", month: "short" })
                    : "—"}
                </span>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
