/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Modal de intervenciones basadas en evidencia para un diagnóstico CIE-11
// seleccionado desde DiagnosticsPanel (PSI-23).
//
// Muestra las intervenciones con apoyo empírico del catálogo de
// `src/utils/interventions.ts`, sus técnicas justificadas por proceso de
// mantenimiento, y permite asignar cualquier tarea entre sesiones como
// TreatmentObjective del paciente.

import React, { useState } from "react";
import { X, ChevronDown, ChevronUp, Lightbulb, ClipboardList, Check } from "lucide-react";
import { Patient, PatientDiagnosis } from "../../types";
import {
  getInterventionsForCIE11List,
  getTechnique,
  getTasksForIntervention,
  INTERVENTIONS,
  EVIDENCE_LABELS,
} from "../../utils/interventions";
import { localDB } from "../../utils/localDB";

interface InterventionsModalProps {
  patient: Patient;
  /** Diagnósticos para filtrar las intervenciones (normalmente el seleccionado). */
  diagnoses: PatientDiagnosis[];
  onClose: () => void;
  onPatientUpdated: (p: Patient) => void;
}

interface TaskSelection {
  interventionKey: string;
  taskId: string;
}

export default function InterventionsModal({
  patient,
  diagnoses,
  onClose,
  onPatientUpdated,
}: InterventionsModalProps) {
  const cie11Codes = diagnoses.map(d => d.code);
  const interventions = getInterventionsForCIE11List(cie11Codes);

  // Estado de acordeón: qué intervenciones están expandidas
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  // Tareas seleccionadas para asignar como objectives
  const [selectedTasks, setSelectedTasks] = useState<TaskSelection[]>([]);
  // Tareas ya creadas esta sesión (para no duplicar)
  const [createdTaskIds, setCreatedTaskIds] = useState<Set<string>>(new Set());

  const toggleExpanded = (key: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleTask = (interventionKey: string, taskId: string) => {
    setSelectedTasks(prev => {
      const id = `${interventionKey}::${taskId}`;
      if (prev.some(t => t.interventionKey === interventionKey && t.taskId === taskId)) {
        return prev.filter(t => !(t.interventionKey === interventionKey && t.taskId === taskId));
      }
      return [...prev, { interventionKey, taskId }];
    });
  };

  const isTaskSelected = (interventionKey: string, taskId: string) =>
    selectedTasks.some(t => t.interventionKey === interventionKey && t.taskId === taskId);

  const handleAssignTasks = () => {
    if (selectedTasks.length === 0) return;

    const now = new Date().toISOString().slice(0, 10);
    const newObjectives = selectedTasks
      .filter(s => !createdTaskIds.has(`${s.interventionKey}::${s.taskId}`))
      .map(selection => {
        const intervention = INTERVENTIONS.find(i => i.key === selection.interventionKey);
        const task = intervention?.betweenSessionTasks.find(t => t.id === selection.taskId);
        return {
          id: `to-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          text: `[${intervention?.name ?? selection.interventionKey}] ${task?.label ?? selection.taskId}`,
          status: "pendiente" as const,
          createdDate: now,
          // RGPD-safe: no se guarda texto clínico, solo la referencia a la tarea
          _taskSource: `${selection.interventionKey}::${selection.taskId}`,
        };
      });

    if (newObjectives.length === 0) {
      onClose();
      return;
    }

    const updatedPatient: Patient = {
      ...patient,
      treatmentObjectives: [...(patient.treatmentObjectives ?? []), ...newObjectives],
    };

    localDB.savePatient(updatedPatient);
    onPatientUpdated(updatedPatient);

    // Marcar como creadas
    setCreatedTaskIds(prev => {
      const next = new Set(prev);
      selectedTasks.forEach(s => next.add(`${s.interventionKey}::${s.taskId}`));
      return next;
    });

    // Limpiar selección
    setSelectedTasks([]);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        {/* Cabecera */}
        <div className="flex items-start justify-between p-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex-1 min-w-0 pr-4">
            <h2 className="font-bold text-slate-800 dark:text-white text-base leading-tight">
              Intervenciones con evidencia empírica
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {diagnoses.length === 1
                ? `Para ${diagnoses[0].code} — ${diagnoses[0].name}`
                : `${diagnoses.length} diagnósticos seleccionados`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-1"
            title="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Disclaimer */}
        <div className="mx-4 mt-3 p-2.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-lg">
          <p className="text-[10px] text-amber-800 dark:text-amber-300 leading-snug">
            <strong>Información orientativa.</strong> La elección del tratamiento debe basarse en el
            análisis funcional individual del paciente. Las tareas entre sesiones se asignan como
            objetivos terapéuticos al plan del paciente.
          </p>
        </div>

        {/* Lista de intervenciones */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {interventions.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-[11px] text-slate-400 italic">
                No hay intervenciones con evidencia empírica registradas para estos códigos CIE-11.
              </p>
            </div>
          ) : (
            interventions.map(intervention => (
              <div
                key={intervention.key}
                className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden"
              >
                {/* Cabecera de intervención (clickable) */}
                <button
                  type="button"
                  onClick={() => toggleExpanded(intervention.key)}
                  className="w-full flex items-start gap-2 p-3 text-left hover:bg-slate-50 dark:hover:bg-slate-950/50 cursor-pointer transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-mono font-bold bg-teal-50 dark:bg-teal-950 text-teal-600 dark:text-teal-400 px-1.5 py-0.5 rounded">
                        {intervention.evidenceLevel === "fuerte"
                          ? "Evidencia fuerte"
                          : intervention.evidenceLevel === "moderada"
                            ? "Evidencia moderada"
                            : "Evidencia emergente"}
                      </span>
                      <h4 className="font-bold text-[11px] text-slate-800 dark:text-slate-100 leading-tight">
                        {intervention.name}
                      </h4>
                    </div>
                    <p className="text-[9px] text-slate-400 mt-0.5 font-mono">
                      {intervention.source}
                      {intervention.sessions && ` · ${intervention.sessions} sesiones`}
                    </p>
                  </div>
                  {expanded.has(intervention.key) ? (
                    <ChevronUp className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                  )}
                </button>

                {/* Contenido expandido */}
                {expanded.has(intervention.key) && (
                  <div className="border-t border-slate-100 dark:border-slate-800 p-3 space-y-3 bg-slate-50/30 dark:bg-slate-950/20">
                    {/* Descripción */}
                    <p className="text-[10px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      {intervention.description}
                    </p>

                    {/* Técnicas */}
                    <div>
                      <h5 className="font-bold text-[9px] text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                        <Lightbulb className="h-3 w-3" />
                        Técnicas (justificadas por proceso de mantenimiento)
                      </h5>
                      <div className="space-y-1.5">
                        {intervention.techniques.map(techName => {
                          const tech = getTechnique(techName);
                          return (
                            <div
                              key={techName}
                              className="p-2 bg-white dark:bg-slate-900/40 rounded border border-slate-100 dark:border-slate-800"
                            >
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[10px] font-semibold text-slate-800 dark:text-slate-200">
                                  {techName}
                                </span>
                                {tech && (
                                  <span className="text-[8px] font-mono text-teal-600 dark:text-teal-400">
                                    [{EVIDENCE_LABELS[tech.evidenceLevel].split(" ")[0]}]
                                  </span>
                                )}
                              </div>
                              {tech && (
                                <p className="text-[9px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                                  {tech.description}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Tareas entre sesiones */}
                    {intervention.betweenSessionTasks.length > 0 && (
                      <div>
                        <h5 className="font-bold text-[9px] text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                          <ClipboardList className="h-3 w-3" />
                          Tareas entre sesiones
                        </h5>
                        <div className="space-y-1.5">
                          {intervention.betweenSessionTasks.map(task => {
                            const isSelected = isTaskSelected(intervention.key, task.id);
                            const isCreated = createdTaskIds.has(
                              `${intervention.key}::${task.id}`
                            );
                            return (
                              <label
                                key={task.id}
                                className={`flex items-start gap-2 p-2 rounded border cursor-pointer transition-colors ${
                                  isCreated
                                    ? "border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/30 dark:bg-emerald-950/20 opacity-60"
                                    : isSelected
                                      ? "border-teal-300 dark:border-teal-700 bg-teal-50/50 dark:bg-teal-950/20"
                                      : "border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900/40 hover:border-slate-200 dark:hover:border-slate-700"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSelected || isCreated}
                                  disabled={isCreated}
                                  onChange={() => !isCreated && toggleTask(intervention.key, task.id)}
                                  className="h-3.5 w-3.5 mt-0.5 text-teal-600 focus:ring-teal-500 border-slate-300 rounded shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[10px] font-semibold text-slate-800 dark:text-slate-200">
                                      {task.label}
                                    </span>
                                    {isCreated && (
                                      <span className="flex items-center gap-0.5 text-[8px] font-bold text-emerald-600 dark:text-emerald-400">
                                        <Check className="h-2.5 w-2.5" />
                                        Creada
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[9px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                                    {task.description}
                                  </p>
                                  <p className="text-[8.5px] text-slate-400 dark:text-slate-500 mt-1 italic">
                                    {task.instructions}
                                  </p>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Pie con botón de asignar */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center gap-3">
          <p className="text-[9px] text-slate-400 italic">
            {selectedTasks.length > 0
              ? `${selectedTasks.length} tarea(s) pendiente(s) de asignar`
              : "Selecciona tareas para añadirlas al plan del paciente"}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded text-[11px] text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={handleAssignTasks}
              disabled={selectedTasks.length === 0}
              className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded text-[11px] font-bold cursor-pointer flex items-center gap-1"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              Asignar {selectedTasks.length > 0 ? `(${selectedTasks.length})` : ""}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
