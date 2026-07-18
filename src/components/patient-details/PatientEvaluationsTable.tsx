import React, { useState } from "react";
import { Award, Edit3, Trash2, CheckSquare, Send } from "lucide-react";
import { PastEvaluation } from "../../types";
import { isEvaluationOverdue, sortPendingEvaluations } from "../../utils/evaluations";
import { toISODateLocal } from "../../utils/billing";

// Instrumentos autoadministrables ofrecidos desde la ficha (PSI-26). El
// catálogo real (con items+scale) vive en `src/utils/instruments.ts`; aquí
// solo se listan los acrónimos para el selector del botón "Enviar escala".
const SENDABLE_SCALES = ["PHQ-9", "GAD-7"];

interface PatientEvaluationsTableProps {
  evaluations: PastEvaluation[];
  onCreate: () => void;
  onEdit: (ev: PastEvaluation) => void;
  onDelete: (evalId: string) => void;
  onMarkApplied: (ev: PastEvaluation) => void;
  /** Envía una escala autoadministrable al paciente vía portal (PSI-26). */
  onSendScale?: (instrument: string) => void;
}

// Tabla de evaluaciones clínicas y baremos aplicados.
export default function PatientEvaluationsTable({
  evaluations,
  onCreate,
  onEdit,
  onDelete,
  onMarkApplied,
  onSendScale,
}: PatientEvaluationsTableProps) {
  const today = toISODateLocal();
  // Vencidas primero, resto por fecha (PSI-19); las "pasado" quedan detrás.
  const sortedEvaluations = [
    ...sortPendingEvaluations(evaluations.filter(ev => ev.status === "pendiente"), today),
    ...evaluations.filter(ev => ev.status !== "pendiente"),
  ];
  const [focusedIdx, setFocusedIdx] = useState(-1);

  const handleRowKeyDown = (e: React.KeyboardEvent<HTMLTableRowElement>, idx: number) => {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setFocusedIdx((i) => Math.min(i + 1, sortedEvaluations.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setFocusedIdx((i) => Math.max(i - 1, 0));
        break;
    }
  };

  const getRowProps = (idx: number) => ({
    tabIndex: idx === focusedIdx ? 0 : -1,
    "aria-rowindex": idx + 2,
    className: `hover:bg-slate-50/40 dark:hover:bg-slate-850/10 ${idx === focusedIdx ? "ring-2 ring-teal-500 ring-inset" : ""}`,
    onFocus: () => setFocusedIdx(idx),
    onKeyDown: (e: React.KeyboardEvent<HTMLTableRowElement>) => handleRowKeyDown(e, idx),
  });

  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
      <div className="flex justify-between items-center pb-1.5 border-b border-slate-100 dark:border-slate-850">
        <div className="flex items-center gap-1.5">
          <Award className="h-4 w-4 text-teal-600" aria-hidden="true" />
          <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider font-display">
            Evaluaciones Clínicas y Baremos
          </h3>
        </div>
        <div className="flex items-center gap-1.5">
          {onSendScale && SENDABLE_SCALES.map(acronym => (
            <button
              key={acronym}
              onClick={() => onSendScale(acronym)}
              title={`Enviar ${acronym} al paciente por el portal (sin login)`}
              className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 hover:text-teal-700 dark:hover:bg-teal-950/30 dark:hover:text-teal-300 text-slate-600 dark:text-slate-300 rounded text-[10px] font-semibold cursor-pointer transition-colors flex items-center gap-1"
            >
              <Send className="h-3 w-3" /> Enviar {acronym}
            </button>
          ))}
          <button
            onClick={onCreate}
            className="px-2 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded text-[10px] font-semibold cursor-pointer transition-colors"
          >
            + Nueva Evaluación (Wizard)
          </button>
        </div>
      </div>

      {/* Table of past evaluations */}
      <div className="overflow-x-auto">
        <table role="grid" aria-label="Evaluaciones clínicas del paciente" className="w-full text-left border-collapse text-[11px]">
          <thead>
            <tr role="row" className="border-b border-slate-100 dark:border-slate-800 text-slate-400 font-bold uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/30">
              <th scope="col" className="py-2 px-2.5">Fecha</th>
              <th scope="col" className="py-2 px-2.5">Pruebas / Instrumentos</th>
              <th scope="col" className="py-2 px-2.5">Estado</th>
              <th scope="col" className="py-2 px-2.5">Puntuaciones / Conclusión</th>
              <th scope="col" className="py-2 px-2.5 text-right print:hidden">Acciones</th>
            </tr>
          </thead>
          <tbody role="rowgroup" className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {evaluations.length === 0 ? (
              <tr role="row">
                <td colSpan={5} className="py-6 text-center text-slate-400 italic">
                  No se han registrado evaluaciones clínicas ni baremos aplicados todavía.
                </td>
              </tr>
            ) : (
              sortedEvaluations.map((ev, idx) => (
                <tr key={ev.id} role="row" {...getRowProps(idx)}>
                  <td className="py-2.5 px-2.5 font-mono text-slate-500 whitespace-nowrap">
                    {new Date(ev.date).toLocaleDateString("es-ES")}
                  </td>
                  <td className="py-2.5 px-2.5 font-semibold text-slate-800 dark:text-slate-200 max-w-[150px] truncate" title={ev.tests}>
                    {ev.tests}
                  </td>
                  <td className="py-2.5 px-2.5">
                    {isEvaluationOverdue(ev, today) ? (
                      <span className="px-1.5 py-0.5 rounded-sm text-[8px] font-bold uppercase bg-red-100 text-red-800 dark:bg-red-950/20 dark:text-red-300">
                        Vencida
                      </span>
                    ) : (
                      <span className={`px-1.5 py-0.5 rounded-sm text-[8px] font-bold uppercase ${
                        ev.status === "pasado"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-850 dark:bg-amber-950/20 dark:text-amber-300"
                      }`}>
                        {ev.status === "pasado" ? "Pasado" : "Pendiente"}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-2.5">
                    {ev.status === "pasado" ? (
                      <div className="space-y-0.5">
                        <span className="font-mono text-slate-600 dark:text-slate-400 font-bold block">{ev.scores || "S/D"}</span>
                        {ev.observations && (
                          <span className="text-[10px] text-slate-400 line-clamp-1 italic" title={ev.observations}>
                            {ev.observations}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">Evaluación pendiente de aplicar</span>
                    )}
                  </td>
                  <td className="py-2.5 px-2.5 text-right print:hidden whitespace-nowrap">
                    {ev.status === "pendiente" && (
                      <button
                        onClick={() => onMarkApplied(ev)}
                        className="text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 p-1 cursor-pointer"
                        title="Marcar como aplicada (ir directo a resultados)"
                      >
                        <CheckSquare className="h-3.5 w-3.5 inline" />
                      </button>
                    )}
                    <button
                      onClick={() => onEdit(ev)}
                      className="text-teal-600 hover:text-teal-700 dark:text-teal-400 p-1 cursor-pointer"
                      title="Editar evaluación"
                    >
                      <Edit3 className="h-3.5 w-3.5 inline" />
                    </button>
                    <button
                      onClick={() => onDelete(ev.id)}
                      className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
                      title="Eliminar"
                    >
                      <Trash2 className="h-3.5 w-3.5 inline" />
                    </button>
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
