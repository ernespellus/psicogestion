import React from "react";
import { Eye, X, RefreshCw, FileText, Printer, Copy, Check } from "lucide-react";
import { Patient } from "../../types";

interface TemplatePreviewModalProps {
  patients: Patient[];
  previewPatientId: string;
  onChangePatient: (patientId: string) => void;
  templateName: string;
  previewLoading: boolean;
  previewRenderedText: string;
  previewCopied: boolean;
  onCopy: () => void;
  onClose: () => void;
}

// Vista previa de plantilla rellenada dinámicamente con los datos de un paciente.
export default function TemplatePreviewModal({
  patients,
  previewPatientId,
  onChangePatient,
  templateName,
  previewLoading,
  previewRenderedText,
  previewCopied,
  onCopy,
  onClose,
}: TemplatePreviewModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto print:p-0 print:bg-white print:relative print:z-0">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-4xl flex flex-col max-h-[90vh] print:max-h-full print:border-none print:shadow-none animate-fadeIn">

        {/* Modal Header */}
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-150 dark:border-slate-800 print:hidden">
          <div className="flex items-center gap-2">
            <Eye className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                Vista Previa de Plantilla: {templateName || "Sin título"}
              </h3>
              <p className="text-[10px] text-slate-500">
                Revisa el documento rellenado dinámicamente con los datos de un paciente antes de guardarlo.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4 print:p-0">

          {/* Patient Selection & Help Info */}
          <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
            <div className="space-y-1">
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                Paciente para la simulación
              </label>
              <select
                value={previewPatientId}
                onChange={(e) => onChangePatient(e.target.value)}
                className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-1 focus:ring-indigo-500 min-w-[240px]"
              >
                <option value="">-- Elige un paciente --</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-[10px] text-slate-500 max-w-md leading-relaxed">
              Las etiquetas del tipo <code className="font-mono text-indigo-600 dark:text-indigo-400">{"{{nombre}}"}</code> o <code className="font-mono text-indigo-600 dark:text-indigo-400">{"{{notas_sesiones}}"}</code> se sustituirán de manera automática por los registros cifrados.
            </div>
          </div>

          {/* Live Preview Paper Sheet */}
          <div className="bg-white dark:bg-slate-950 p-6 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm min-h-[400px] flex flex-col justify-between text-left relative print:border-none print:shadow-none print:p-0">
            {previewLoading ? (
              <div className="flex flex-col justify-center items-center py-20 space-y-3 flex-1">
                <RefreshCw className="h-8 w-8 text-indigo-600 animate-spin" />
                <p className="text-xs text-slate-500 font-bold">Rellenando campos clínicos de forma segura...</p>
              </div>
            ) : !previewPatientId ? (
              <div className="flex flex-col justify-center items-center py-20 text-center text-slate-400 flex-1">
                <FileText className="h-12 w-12 text-slate-300 mb-2" />
                <h4 className="font-bold text-slate-600 dark:text-white text-xs font-display">Ningún Paciente Seleccionado</h4>
                <p className="text-[10px] text-slate-400 mt-1 max-w-xs leading-normal">
                  Por favor, selecciona un paciente arriba para cargar su expediente clínico y visualizar el informe rellenado.
                </p>
              </div>
            ) : previewRenderedText ? (
              <div className="flex-1 flex flex-col space-y-3">
                <div className="border-b border-slate-150 dark:border-slate-800 pb-2 flex justify-between items-center print:hidden">
                  <span className="font-bold text-slate-400 tracking-wider text-[8px] uppercase">
                    Documento Renderizado (Vista Previa)
                  </span>
                  <span className="text-[9px] text-slate-400">Lectura segura</span>
                </div>

                {/* Render text inside textarea */}
                <textarea
                  readOnly
                  value={previewRenderedText}
                  rows={16}
                  className="w-full h-full p-2 text-slate-800 dark:text-slate-100 font-mono text-[11px] leading-relaxed bg-slate-50/50 dark:bg-slate-900/40 border-0 focus:ring-0 resize-y outline-none"
                />
              </div>
            ) : (
              <div className="flex flex-col justify-center items-center py-20 text-center text-slate-400 flex-1">
                <FileText className="h-12 w-12 text-slate-300 mb-2" />
                <h4 className="font-bold text-slate-600 dark:text-white text-xs font-display">La plantilla está vacía</h4>
                <p className="text-[10px] text-slate-400 mt-1 max-w-xs leading-normal">
                  Escribe contenido en el editor de plantilla detrás de este diálogo para verlo rellenado aquí.
                </p>
              </div>
            )}

            {previewPatientId && previewRenderedText && (
              <div className="mt-6 border-t border-slate-150 dark:border-slate-800 pt-3 text-center text-[9px] text-slate-400 font-sans">
                <span>Documento en modo simulación de plantilla • No guardado todavía • Registro E2EE</span>
              </div>
            )}
          </div>

        </div>

        {/* Modal Footer */}
        <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-150 dark:border-slate-800 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 border border-slate-200 dark:border-slate-800 rounded text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-850 transition-colors cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="button"
            disabled={!previewRenderedText}
            onClick={onCopy}
            className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-150 rounded text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {previewCopied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{previewCopied ? "¡Copiado!" : "Copiar Texto"}</span>
          </button>
          <button
            type="button"
            disabled={!previewRenderedText}
            onClick={() => window.print()}
            className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Imprimir / PDF</span>
          </button>
        </div>

      </div>
    </div>
  );
}
