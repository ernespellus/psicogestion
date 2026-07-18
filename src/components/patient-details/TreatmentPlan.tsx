import React, { useState } from "react";
import { Target } from "lucide-react";
import { Patient, TreatmentObjective } from "../../types";

interface TreatmentPlanProps {
  patient: Patient;
  newObjectiveText: string;
  onNewObjectiveTextChange: (v: string) => void;
  onAddObjective: () => void;
  onCycleObjective: (id: string) => void;
  onDeleteObjective: (id: string) => void;
}

export default function TreatmentPlan({
  patient,
  newObjectiveText,
  onNewObjectiveTextChange,
  onAddObjective,
  onCycleObjective,
  onDeleteObjective,
}: TreatmentPlanProps) {
  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3">
      <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800/60">
        <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5 font-display">
          <Target className="h-4 w-4 text-teal-600" />
          Plan de Tratamiento
        </h3>
        {(patient.treatmentObjectives || []).length > 0 && (
          <span className="text-[9px] font-mono text-slate-400">
            {(patient.treatmentObjectives || []).filter(o => o.status === "logrado").length}/{(patient.treatmentObjectives || []).length} logrados
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        {(patient.treatmentObjectives || []).length === 0 && (
          <p className="text-[11px] text-slate-400 italic">
            Sin objetivos registrados. Añade los objetivos terapéuticos para hacer seguimiento del progreso.
          </p>
        )}
        {(patient.treatmentObjectives || []).map(obj => (
          <div key={obj.id} className="flex items-start gap-2 p-2 rounded border border-slate-100 dark:border-slate-850 bg-slate-50/50 dark:bg-slate-950/20">
            <button
              type="button"
              onClick={() => onCycleObjective(obj.id)}
              title="Cambiar estado (pendiente → en curso → logrado)"
              className={`shrink-0 px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                obj.status === "logrado"
                  ? "bg-emerald-500 text-white"
                  : obj.status === "en_curso"
                    ? "bg-amber-500 text-white"
                    : "bg-slate-200 dark:bg-slate-800 text-slate-500"
              }`}
            >
              {obj.status === "logrado" ? "Logrado" : obj.status === "en_curso" ? "En curso" : "Pendiente"}
            </button>
            <div className="min-w-0 flex-1">
              <p className={`text-[11px] leading-snug ${obj.status === "logrado" ? "text-slate-400 line-through" : "text-slate-700 dark:text-slate-300"}`}>
                {obj.text}
              </p>
              <span className="text-[8px] text-slate-400 font-mono">
                Desde {new Date(obj.createdDate).toLocaleDateString("es-ES")}
                {obj.achievedDate && ` · Logrado el ${new Date(obj.achievedDate).toLocaleDateString("es-ES")}`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onDeleteObjective(obj.id)}
              className="shrink-0 text-slate-300 hover:text-red-500 cursor-pointer text-xs font-bold"
              title="Eliminar objetivo"
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <div className="flex gap-1.5">
        <input
          type="text"
          value={newObjectiveText}
          onChange={(e) => onNewObjectiveTextChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onAddObjective(); } }}
          placeholder="Nuevo objetivo terapéutico..."
          className="flex-1 px-2 py-1.5 border border-slate-200 dark:border-slate-800 rounded text-[11px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
        />
        <button
          type="button"
          onClick={onAddObjective}
          disabled={!newObjectiveText.trim()}
          className="px-2.5 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white rounded text-[11px] font-bold cursor-pointer"
        >
          Añadir
        </button>
      </div>
    </div>
  );
}
