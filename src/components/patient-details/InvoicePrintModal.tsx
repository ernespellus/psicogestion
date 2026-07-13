import React from "react";
import { Printer, X } from "lucide-react";
import { Invoice, Patient } from "../../types";
import { IVA_EXEMPTION_NOTE } from "../../utils/invoicing";

interface InvoicePrintModalProps {
  invoice: Invoice;
  patient: Patient;
  onClose: () => void;
}

// Vista previa imprimible de una factura del paciente (PDF vía window.print()).
export default function InvoicePrintModal({ invoice, patient, onClose }: InvoicePrintModalProps) {
  return (
    <div className="fixed inset-0 z-55 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm overflow-y-auto print:p-0 print:bg-white print:relative print:z-0 animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-2xl flex flex-col max-h-[95vh] print:max-h-full print:border-none print:shadow-none animate-scaleIn">
        {/* Modal Header */}
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-150 dark:border-slate-800 print:hidden">
          <div className="flex items-center gap-2">
            <Printer className="h-5 w-5 text-teal-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
              Vista Previa de Impresión (Factura {invoice.invoiceNumber})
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
            <div className="flex justify-between items-start border-b border-slate-200 pb-5">
              <div className="space-y-1">
                <h1 className="text-md font-bold text-slate-900 tracking-tight uppercase">
                  Consulta de Psicología Clínica
                </h1>
                <p className="text-[10px] text-slate-500 leading-relaxed font-mono">
                  Dra. Elana Valenzuela • Psicóloga Colegiada M-34821<br />
                  NIF: 47293812-K<br />
                  Calle de Serrano 45, 2ºB • 28001 Madrid<br />
                  Teléfono: +34 912 345 678 • Email: elana@psicoclinica.es
                </p>
              </div>
              <div className="text-right space-y-1">
                <span className="text-[9px] font-bold text-teal-600 bg-teal-50 px-2 py-0.5 rounded font-mono uppercase tracking-wider print:border print:border-teal-600">
                  FACTURA
                </span>
                <p className="text-xs font-bold text-slate-950 font-mono pt-1">
                  {invoice.invoiceNumber}
                </p>
                <p className="text-[10px] text-slate-400 font-mono">
                  Emisión: {new Date(invoice.issueDate).toLocaleDateString("es-ES")}<br />
                  Vence: {new Date(invoice.dueDate).toLocaleDateString("es-ES")}
                </p>
              </div>
            </div>

            {/* Patient / Billing detail info */}
            <div className="grid grid-cols-2 gap-4 text-[11px] leading-relaxed">
              <div className="p-3 bg-slate-50/50 rounded-lg border border-slate-150 space-y-1 print:bg-white print:border-none print:p-0">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">DATOS DEL PACIENTE</span>
                <p className="font-bold text-slate-900">{patient.name}</p>
                {patient.dni && <p className="font-mono">DNI/NIE: {patient.dni}</p>}
                {patient.email && <p>Email: {patient.email}</p>}
                {patient.phone && <p>Teléfono: {patient.phone}</p>}
              </div>
              <div className="p-3 bg-slate-50/50 rounded-lg border border-slate-150 space-y-1 print:bg-white print:border-none print:p-0 text-right">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">ESTADO DE COBRO</span>
                <p className={`font-bold text-xs uppercase tracking-wide ${
                  invoice.status === "paid" ? "text-emerald-600" : "text-red-500"
                }`}>
                  {invoice.status === "paid" ? "COBRADO" : "PENDIENTE DE PAGO"}
                </p>
                {invoice.paymentMethod && (
                  <p className="capitalize">Método: {invoice.paymentMethod}</p>
                )}
                {invoice.paymentDate && (
                  <p className="font-mono text-[10px]">Fecha de Pago: {new Date(invoice.paymentDate).toLocaleDateString("es-ES")}</p>
                )}
              </div>
            </div>

            {/* Items table */}
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[9px] print:bg-transparent">
                    <th className="py-2 px-3">Concepto / Servicio</th>
                    <th className="py-2 px-3 text-center w-16">Cant.</th>
                    <th className="py-2 px-3 text-right w-24">Precio Un.</th>
                    <th className="py-2 px-3 text-right w-24">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {invoice.items.map((item, idx) => (
                    <tr key={idx} className="text-slate-800">
                      <td className="py-2.5 px-3 font-sans font-medium text-slate-900">{item.description}</td>
                      <td className="py-2.5 px-3 text-center">{item.quantity}</td>
                      <td className="py-2.5 px-3 text-right">{item.price.toFixed(2)}€</td>
                      <td className="py-2.5 px-3 text-right font-bold">{(item.quantity * item.price).toFixed(2)}€</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Price block */}
            <div className="flex justify-end text-[11px]">
              <div className="w-64 space-y-1.5 font-mono">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal:</span>
                  <span>{invoice.subtotal.toFixed(2)}€</span>
                </div>
                {invoice.taxRate > 0 ? (
                  <div className="flex justify-between text-slate-500">
                    <span>IVA ({invoice.taxRate}%):</span>
                    <span>{(invoice.subtotal * (invoice.taxRate / 100)).toFixed(2)}€</span>
                  </div>
                ) : (
                  <div className="flex justify-between text-slate-500">
                    <span>IVA (0% - Exento):</span>
                    <span>0.00€</span>
                  </div>
                )}
                {!!invoice.withholdingRate && (
                  <div className="flex justify-between text-slate-500">
                    <span>Retención IRPF (−{invoice.withholdingRate}%):</span>
                    <span>−{(invoice.subtotal * (invoice.withholdingRate / 100)).toFixed(2)}€</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-1.5 text-xs font-bold text-slate-900">
                  <span>Total Factura:</span>
                  <span>{invoice.total.toFixed(2)}€</span>
                </div>
              </div>
            </div>

            {/* Bloque de rectificativa (ADR-12): referencia a la factura original */}
            {invoice.rectifies && (
              <div className="p-3 bg-indigo-50 border border-indigo-150 rounded-lg text-[9px] text-indigo-700 leading-normal space-y-1 print:bg-transparent print:border print:border-indigo-300 print:p-2">
                <p className="font-semibold">Factura rectificativa de la factura {invoice.rectifies}</p>
                {invoice.rectificationReason && <p>Motivo: {invoice.rectificationReason}</p>}
              </div>
            )}

            {/* Legal regulatory notes in Spain */}
            {(invoice.legalNote ?? IVA_EXEMPTION_NOTE) && (
              <div className="p-3 bg-slate-50 border border-slate-150 rounded-lg text-[9px] text-slate-500 leading-normal space-y-1 print:bg-transparent print:border-none print:p-0">
                <p className="font-semibold text-slate-700">Régimen Fiscal Aplicable:</p>
                <p>{invoice.legalNote ?? IVA_EXEMPTION_NOTE}</p>
              </div>
            )}

            {/* Stamp/Signature block */}
            <div className="pt-6 flex justify-between items-end text-[10px]">
              <div className="text-slate-400">
                <p>Gracias por su confianza.</p>
              </div>
              <div className="text-center space-y-8 w-48">
                <p className="text-slate-400 font-medium">Firma y Sello de la Especialista</p>
                <div className="border-b border-slate-300 w-full"></div>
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
            className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Imprimir / PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
