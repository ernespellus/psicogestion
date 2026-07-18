import React, { useState, useRef, useCallback } from "react";
import { Calendar, Play, Square, Edit3, Check, AlertCircle } from "lucide-react";
import { Appointment } from "../../types";

interface PatientAppointmentsTableProps {
  appointments: Appointment[];
  onSchedule: () => void;
  onStart: (app: Appointment) => void;
  onCancel: (app: Appointment) => void;
  onEnd: (app: Appointment) => void;
  onWriteNote: (app: Appointment) => void;
}

// Control de sesiones y agenda del paciente.
export default function PatientAppointmentsTable({
  appointments,
  onSchedule,
  onStart,
  onCancel,
  onEnd,
  onWriteNote,
}: PatientAppointmentsTableProps) {
  const [focusedIdx, setFocusedIdx] = useState(-1);
  const tbodyRef = useRef<HTMLTableSectionElement>(null);

  const handleRowKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTableRowElement>, idx: number) => {
      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          setFocusedIdx((i) => Math.min(i + 1, appointments.length - 1));
          break;
        case "ArrowUp":
          e.preventDefault();
          setFocusedIdx((i) => Math.max(i - 1, 0));
          break;
        case "Enter":
        case " ":
          e.preventDefault();
          // Focus moves into action buttons on Enter/Space
          break;
      }
    },
    [appointments.length]
  );

  // Scroll focused row into view
  const getRowProps = (idx: number) => {
    const isFocused = idx === focusedIdx;
    return {
      tabIndex: isFocused ? 0 : -1,
      "aria-rowindex": idx + 2, // +2: 1 for header row, 1 for 1-based
      className: `hover:bg-slate-50/40 dark:hover:bg-slate-850/10 ${
        isFocused ? "ring-2 ring-teal-500 ring-inset" : ""
      }`,
      onFocus: () => setFocusedIdx(idx),
      onKeyDown: (e: React.KeyboardEvent<HTMLTableRowElement>) => handleRowKeyDown(e, idx),
    };
  };

  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
      <div className="flex justify-between items-center pb-1.5 border-b border-slate-100 dark:border-slate-850">
        <div className="flex items-center gap-1.5">
          <Calendar className="h-4 w-4 text-teal-600" aria-hidden="true" />
          <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider font-display">
            Control de Sesiones y Agenda del Paciente
          </h3>
        </div>
        <button
          onClick={onSchedule}
          className="px-2 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded text-[10px] font-semibold cursor-pointer transition-colors"
        >
          + Agendar Sesión
        </button>
      </div>

      {/* List of appointments */}
      <div className="overflow-x-auto">
        <table
          role="grid"
          aria-label="Sesiones y citas del paciente"
          className="w-full text-left border-collapse text-[11px]"
        >
          <thead>
            <tr role="row" className="border-b border-slate-100 dark:border-slate-800 text-slate-400 font-bold uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/30">
              <th scope="col" className="py-2 px-2.5">Fecha y Hora</th>
              <th scope="col" className="py-2 px-2.5">Objetivo / Detalle</th>
              <th scope="col" className="py-2 px-2.5">Estado</th>
              <th scope="col" className="py-2 px-2.5">Nota Clínica E2EE</th>
              <th scope="col" className="py-2 px-2.5 text-right print:hidden">Control Clínico</th>
            </tr>
          </thead>
          <tbody ref={tbodyRef} role="rowgroup" className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {appointments.length === 0 ? (
              <tr role="row">
                <td colSpan={5} className="py-6 text-center text-slate-400 italic">
                  No hay citas ni sesiones programadas en la agenda de este paciente.
                </td>
              </tr>
            ) : (
              appointments.map((app, idx) => (
                <tr
                  key={app.id}
                  role="row"
                  {...getRowProps(idx)}
                >
                  <td role="gridcell" className="py-2.5 px-2.5 whitespace-nowrap">
                    <span className="font-mono text-slate-800 dark:text-slate-200 font-bold block">
                      {new Date(app.date).toLocaleDateString("es-ES")}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{app.time} h ({app.durationMinutes} min)</span>
                  </td>
                  <td role="gridcell" className="py-2.5 px-2.5 max-w-[200px] truncate" title={app.notes}>
                    <span className="font-medium text-slate-800 dark:text-slate-200 block truncate">{app.notes || "Psicoterapia Individual"}</span>
                    <span className="text-[9px] text-slate-400">Notif: {app.patientNotificationEmail ? "Email" : ""} {app.patientNotificationWhatsApp ? "WhatsApp" : ""} {!app.patientNotificationEmail && !app.patientNotificationWhatsApp ? "Desactivada" : ""}</span>
                  </td>
                  <td role="gridcell" className="py-2.5 px-2.5">
                    <span className={`px-1.5 py-0.5 rounded-sm text-[8px] font-bold uppercase tracking-wider ${
                      app.status === "scheduled"
                        ? "bg-blue-50 text-blue-700 dark:bg-blue-950/20 dark:text-blue-300"
                        : app.status === "in_progress"
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/25 dark:text-amber-300 animate-pulse border border-amber-250"
                        : app.status === "completed"
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-300"
                        : app.status === "no_show"
                        ? "bg-amber-50 text-amber-700 dark:bg-amber-950/20 dark:text-amber-300"
                        : "bg-red-50 text-red-700 dark:bg-red-950/20 dark:text-red-300"
                    }`}>
                      {app.status === "scheduled" ? "Programada" : app.status === "in_progress" ? "En Curso" : app.status === "completed" ? "Realizada" : app.status === "no_show" ? "No presentado" : "Cancelada"}
                    </span>
                  </td>
                  <td role="gridcell" className="py-2.5 px-2.5">
                    {app.status === "completed" ? (
                      app.clinicalNoteId ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1 text-[10px]">
                          <Check className="h-3.5 w-3.5 font-bold text-emerald-500" aria-hidden="true" />
                          <span>Registrada (E2EE)</span>
                        </span>
                      ) : (
                        <span className="text-red-600 dark:text-red-400 font-bold flex items-center gap-1 text-[10px] animate-pulse">
                          <AlertCircle className="h-3.5 w-3.5 text-red-500" aria-hidden="true" />
                          <span>¡NOTA OBLIGATORIA!</span>
                        </span>
                      )
                    ) : app.status === "in_progress" ? (
                      <span className="text-amber-600 dark:text-amber-400 font-medium text-[10px] italic">Redactando en sesión...</span>
                    ) : (
                      <span className="text-slate-400 italic text-[10px]">No iniciada aún</span>
                    )}
                  </td>
                  <td role="gridcell" className="py-2.5 px-2.5 text-right print:hidden whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1.5">
                      {app.status === "scheduled" && (
                        <>
                          <button
                            onClick={() => onStart(app)}
                            className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[9px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            title="Iniciar Sesión"
                          >
                            <Play className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>Iniciar</span>
                          </button>
                          <button
                            onClick={() => onCancel(app)}
                            className="px-2 py-1 border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 rounded text-[9px] font-semibold cursor-pointer"
                            title="Cancelar Cita"
                          >
                            Cancelar
                          </button>
                        </>
                      )}

                      {app.status === "in_progress" && (
                        <>
                          <button
                            onClick={() => onWriteNote(app)}
                            className="px-2 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded text-[9px] font-bold flex items-center gap-1 cursor-pointer"
                            title="Redactar nota durante la sesión"
                          >
                            <Edit3 className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>Escribir Nota</span>
                          </button>
                          <button
                            onClick={() => onEnd(app)}
                            className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[9px] font-bold flex items-center gap-1 cursor-pointer"
                            title="Finalizar Sesión"
                          >
                            <Square className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>Finalizar</span>
                          </button>
                        </>
                      )}

                      {app.status === "completed" && !app.clinicalNoteId && (
                        <button
                          onClick={() => onWriteNote(app)}
                          className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[9px] font-bold flex items-center gap-1 cursor-pointer animate-pulse"
                          title="Escribir nota obligatoria"
                        >
                          <Edit3 className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>Obligatoria</span>
                        </button>
                      )}
                    </div>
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
