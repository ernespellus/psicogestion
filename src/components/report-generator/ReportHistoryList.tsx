import React from "react";
import { FileText, ChevronRight } from "lucide-react";
import { ClinicalReport } from "../../types";

interface ReportHistoryListProps {
  reports: ClinicalReport[];
  onSelect: (report: ClinicalReport) => void;
}

// Archivo de informes emitidos: lista seleccionable para reabrir/editar/imprimir.
export default function ReportHistoryList({ reports, onSelect }: ReportHistoryListProps) {
  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
      <h3 className="text-xs font-bold text-slate-800 dark:text-white font-display uppercase tracking-wider flex items-center gap-1.5">
        <FileText className="h-4 w-4 text-indigo-600" />
        Archivo de Informes Emitidos
      </h3>
      <p className="text-[11px] text-slate-500">Selecciona cualquier informe guardado para volver a editarlo, previsualizarlo o imprimirlo.</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        {reports.length === 0 ? (
          <p className="text-[11px] text-slate-400 italic text-center col-span-2 py-8">No hay informes guardados todavía en tu consulta.</p>
        ) : (
          reports.map((rep) => (
            <div
              key={rep.id}
              onClick={() => onSelect(rep)}
              className="p-3 bg-slate-50 dark:bg-slate-950/40 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/10 border border-slate-200 dark:border-slate-800 rounded-md cursor-pointer transition-all flex justify-between items-center"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[8px] font-bold text-indigo-600 dark:text-indigo-400 tracking-wider uppercase bg-indigo-50 dark:bg-indigo-950/50 px-1.5 py-0.2 rounded">
                    {rep.type === "evaluation" ? "Evaluación" : rep.type === "extension" ? "Prórroga" : "Evolución"}
                  </span>
                  {rep.isDraft ? (
                    <span className="text-[8px] font-bold text-amber-600 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.2 rounded">Borrador</span>
                  ) : (
                    <span className="text-[8px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.2 rounded">Definitivo</span>
                  )}
                </div>
                <h4 className="font-bold text-[11px] text-slate-900 dark:text-white leading-tight">{rep.title}</h4>
                <p className="text-[9px] text-slate-400 font-sans">Paciente: <strong>{rep.patientName}</strong> • Creado el {new Date(rep.date).toLocaleDateString("es-ES")}</p>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-300 shrink-0" />
            </div>
          ))
        )}
      </div>
    </div>
  );
}
