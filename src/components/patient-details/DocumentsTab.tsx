import React from "react";
import { FolderOpen, FileText, Printer, Eye } from "lucide-react";
import { ClinicalReport, Invoice, Patient } from "../../types";

interface DocumentsTabProps {
  patient: Patient;
  reports: ClinicalReport[];
  invoices: Invoice[];
  onPreviewReport: (report: ClinicalReport) => void;
  onPrintReport: (report: ClinicalReport) => void;
  onPreviewInvoice: (invoice: Invoice) => void;
  onPrintInvoice: (invoice: Invoice) => void;
}

// Pestaña "Documentos y PDFs": lista informes y facturas del paciente.
export default function DocumentsTab({
  patient,
  reports,
  invoices,
  onPreviewReport,
  onPrintReport,
  onPreviewInvoice,
  onPrintInvoice,
}: DocumentsTabProps) {
  return (
    <div className="bg-white dark:bg-slate-900 p-5 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
      <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
        <div>
          <h2 className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-1.5 font-display">
            <FolderOpen className="text-teal-600 h-4.5 w-4.5" />
            Gestor de Documentación del Paciente
          </h2>
          <p className="text-[10px] text-slate-500">
            Historial de informes diagnósticos, evaluaciones clínicas y facturas emitidas para {patient.name}.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Reports Section */}
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5 font-display">
              <FileText className="text-indigo-500 h-4 w-4" />
              Informes Clínicos ({reports.length})
            </h3>
          </div>

          <div className="border border-slate-150 dark:border-slate-800 rounded-lg overflow-hidden bg-slate-50/20 dark:bg-slate-950/20">
            {reports.length === 0 ? (
              <div className="p-8 text-center text-slate-400 dark:text-slate-500 text-xs italic">
                No se han registrado informes para este paciente. Genera uno desde la pestaña de Informes.
              </div>
            ) : (
              <div className="divide-y divide-slate-150 dark:divide-slate-800/80 max-h-[450px] overflow-y-auto">
                {reports.map((report) => (
                  <div key={report.id} className="p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors flex justify-between items-center gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-xs text-slate-850 dark:text-slate-200">
                          {report.title}
                        </span>
                        {report.isDraft && (
                          <span className="px-1 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded text-[8px] font-bold uppercase tracking-wider">
                            Borrador
                          </span>
                        )}
                      </div>
                      <div className="text-[9.5px] text-slate-400 flex items-center gap-2 font-mono">
                        <span>Emisión: {new Date(report.date).toLocaleDateString("es-ES")}</span>
                        <span>•</span>
                        <span className="capitalize text-indigo-600 dark:text-indigo-400 font-bold">{report.type}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => onPreviewReport(report)}
                        className="p-1.5 bg-white hover:bg-slate-50 dark:bg-slate-850 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-250 dark:border-slate-700 rounded-md text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer transition-all shadow-2xs"
                        title="Ver Informe Completo"
                      >
                        <Eye className="h-3.5 w-3.5 text-indigo-500" />
                        <span>Ver</span>
                      </button>
                      <button
                        onClick={() => onPrintReport(report)}
                        className="p-1.5 bg-indigo-600 hover:bg-indigo-750 text-white rounded-md text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer transition-all shadow-xs"
                        title="Imprimir Informe como PDF"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Invoices Section */}
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5 font-display">
              <Printer className="text-teal-500 h-4 w-4" />
              Facturación y Recibos ({invoices.length})
            </h3>
          </div>

          <div className="border border-slate-150 dark:border-slate-800 rounded-lg overflow-hidden bg-slate-50/20 dark:bg-slate-950/20">
            {invoices.length === 0 ? (
              <div className="p-8 text-center text-slate-400 dark:text-slate-500 text-xs italic">
                No se han emitido facturas para este paciente. Emite una desde la pestaña de Facturación.
              </div>
            ) : (
              <div className="divide-y divide-slate-150 dark:divide-slate-800/80 max-h-[450px] overflow-y-auto">
                {invoices.map((inv) => (
                  <div key={inv.id} className="p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors flex justify-between items-center gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-xs font-mono text-teal-600 dark:text-teal-400">
                          {inv.invoiceNumber}
                        </span>
                        <span className={`px-1 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider ${
                          inv.status === "paid"
                            ? "bg-emerald-50 text-emerald-850 dark:bg-emerald-950/30 dark:text-emerald-300 border border-emerald-200/40"
                            : "bg-red-50 text-red-850 dark:bg-red-950/30 dark:text-red-300 border border-red-200/40"
                        }`}>
                          {inv.status === "paid" ? "Cobrado" : "Pendiente"}
                        </span>
                      </div>
                      <div className="text-[9.5px] text-slate-400 flex flex-wrap items-center gap-x-2 font-mono">
                        <span>Fecha: {new Date(inv.issueDate).toLocaleDateString("es-ES")}</span>
                        <span>•</span>
                        <span className="text-slate-750 dark:text-slate-200 font-bold">{inv.total.toFixed(2)}€</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => onPreviewInvoice(inv)}
                        className="p-1.5 bg-white hover:bg-slate-50 dark:bg-slate-850 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-250 dark:border-slate-700 rounded-md text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer transition-all shadow-2xs"
                        title="Vista Previa de Factura"
                      >
                        <Eye className="h-3.5 w-3.5 text-teal-500" />
                        <span>Ver</span>
                      </button>
                      <button
                        onClick={() => onPrintInvoice(inv)}
                        className="p-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-md text-[10.5px] font-semibold flex items-center gap-1.5 cursor-pointer transition-all shadow-xs"
                        title="Imprimir Factura como PDF"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Imprimir</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
