import React from "react";
import { FileText, Printer, X } from "lucide-react";
import { ClinicalReport, Patient } from "../../types";

interface ReportPreviewModalProps {
  report: ClinicalReport;
  patient: Patient;
  onClose: () => void;
}

// Vista previa imprimible de un informe clínico del paciente.
export default function ReportPreviewModal({ report, patient, onClose }: ReportPreviewModalProps) {
  return (
    <div className="fixed inset-0 z-55 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm overflow-y-auto print:p-0 print:bg-white print:relative print:z-0 animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-2xl flex flex-col max-h-[95vh] print:max-h-full print:border-none print:shadow-none animate-scaleIn">
        {/* Modal Header */}
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-150 dark:border-slate-800 print:hidden">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
              Vista Previa (Informe: {report.title})
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Printable Content */}
        <div className="p-8 overflow-y-auto flex-1 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 print:p-0 print:bg-white print:text-black">
          <div className="print-area space-y-6 max-w-2xl mx-auto text-left">

            {/* Header */}
            <div className="border-b-2 border-slate-200 pb-4 text-center md:text-left space-y-1">
              <h2 className="text-base font-bold text-slate-900 tracking-tight uppercase">
                INFORME CLÍNICO DE PSICOLOGÍA
              </h2>
              <p className="text-[10px] text-slate-500 font-mono">
                Dra. Elana Valenzuela • Psicóloga Colegiada M-34821 • Consulta Exenta de IVA
              </p>
            </div>

            {/* Detail metrics */}
            <div className="grid grid-cols-2 gap-4 text-[10.5px] leading-relaxed bg-slate-50 p-3.5 rounded-lg border border-slate-150 print:bg-transparent print:border-none print:p-0">
              <div>
                <p><strong>Paciente:</strong> {report.patientName}</p>
                {patient.dni && <p><strong>DNI/NIF:</strong> {patient.dni}</p>}
                {patient.dateOfBirth && <p><strong>Fecha Nacimiento:</strong> {new Date(patient.dateOfBirth).toLocaleDateString("es-ES")}</p>}
              </div>
              <div className="text-right">
                <p><strong>Fecha de Emisión:</strong> {new Date(report.date).toLocaleDateString("es-ES")}</p>
                <p><strong>Tipo de Informe:</strong> <span className="capitalize">{report.type}</span></p>
                {report.isDraft && <p className="text-red-500 font-bold">BORRADOR NO OFICIAL</p>}
              </div>
            </div>

            {/* Report Title */}
            <div>
              <h3 className="text-sm font-bold text-slate-900 underline uppercase">{report.title}</h3>
            </div>

            {/* Main Content */}
            <div className="text-xs whitespace-pre-wrap leading-relaxed text-slate-700 dark:text-slate-300 print:text-black font-sans">
              {report.content}
            </div>

            {/* Signature area */}
            <div className="pt-10 flex justify-end text-[10px]">
              <div className="text-center space-y-10 w-48">
                <p className="text-slate-400">Firma de la Especialista</p>
                <div className="border-b border-slate-300 w-full"></div>
                <p className="font-semibold text-slate-700">Dra. Elana Valenzuela</p>
              </div>
            </div>

          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex justify-end gap-2 px-6 py-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-150 dark:border-slate-800 print:hidden">
          <button
            onClick={onClose}
            className="px-4 py-1.5 border border-slate-250 dark:border-slate-800 rounded text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-850 transition-colors cursor-pointer"
          >
            Cerrar
          </button>
          <button
            onClick={() => window.print()}
            className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-750 text-white rounded text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Imprimir / PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
