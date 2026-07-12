import React from "react";
import { History } from "lucide-react";
import { AuditLogEntry } from "../../types";

interface PatientAuditLogProps {
  auditLogs: AuditLogEntry[];
}

// Registro de auditoría y trazabilidad sanitaria (RGPD) del paciente.
export default function PatientAuditLog({ auditLogs }: PatientAuditLogProps) {
  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
      <div className="flex justify-between items-center pb-1.5 border-b border-slate-100 dark:border-slate-850">
        <div className="flex items-center gap-1.5">
          <History className="h-4 w-4 text-teal-600" />
          <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider font-display">
            Registro de Auditoría y Trazabilidad Sanitaria (RGPD)
          </h3>
        </div>
        <span className="text-[9px] font-mono text-emerald-500 font-bold bg-emerald-50 dark:bg-emerald-950/25 px-1.5 py-0.2 rounded">Audit Trail OK</span>
      </div>

      <div className="overflow-x-auto max-h-[220px] scrollbar-thin">
        <table className="w-full text-left border-collapse text-[10px]">
          <thead>
            <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 font-bold uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/30">
              <th className="py-2 px-2.5 w-1/4">Fecha / Hora</th>
              <th className="py-2 px-2.5 w-1/4">Evento</th>
              <th className="py-2 px-2.5 w-1/2">Detalles del Historial</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-sans">
            {auditLogs.length === 0 ? (
              <tr>
                <td colSpan={3} className="py-4 text-center text-slate-400 italic">
                  No se han registrado eventos en la auditoría para este paciente.
                </td>
              </tr>
            ) : (
              auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/20 dark:hover:bg-slate-850/5">
                  <td className="py-2 px-2.5 font-mono text-slate-500 whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString("es-ES")}
                  </td>
                  <td className="py-2 px-2.5 font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-tight">
                    {log.action.replace("_", " ")}
                  </td>
                  <td className="py-2 px-2.5 text-slate-600 dark:text-slate-400">
                    {log.details}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
