/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { DollarSign, FileSpreadsheet, Plus, Trash2, Check, CreditCard, RefreshCw, Filter, ShieldCheck, Download, AlertCircle } from "lucide-react";
import { localDB } from "../utils/localDB";
import { Invoice, Patient } from "../types";
import { exportProtectedXlsx, deriveExportPassword, exportPasswordHint } from "../utils/protectedExport";
import { markOverdueInvoices } from "../utils/billing";
import { nextInvoiceNumber } from "../utils/invoicing";

export default function BillingManager() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "unpaid" | "overdue">("all");

  // New Invoice Form
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [itemDescription, setItemDescription] = useState("Sesión de Psicoterapia Individual");
  const [sessionPrice, setSessionPrice] = useState(60);
  const [sessionCount, setSessionCount] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<"transfer" | "bizum" | "card" | "cash">("transfer");
  const [status, setStatus] = useState<"paid" | "unpaid">("unpaid");

  useEffect(() => {
    loadData();
  }, []);

  const loadData = () => {
    setInvoices(markOverdueInvoices().sort((a, b) => b.invoiceNumber.localeCompare(a.invoiceNumber)));
    setPatients(localDB.getPatients());
  };

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId || !itemDescription || sessionCount <= 0 || sessionPrice <= 0) return;

    const patient = patients.find(p => p.id === selectedPatientId);
    if (!patient) return;

    const subtotal = sessionCount * sessionPrice;
    const taxRate = 0; // Exempt by clinical psychology regulations in Spain (Article 20.Uno.3º Ley IVA)
    const total = subtotal;

    const invoiceNumber = nextInvoiceNumber(invoices);

    const newInv: Invoice = {
      id: `inv-${Date.now()}`,
      patientId: selectedPatientId,
      patientName: patient.name,
      invoiceNumber,
      issueDate: new Date().toISOString().split("T")[0],
      dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split("T")[0], // 14 days due
      items: [{ description: itemDescription, quantity: sessionCount, price: sessionPrice }],
      subtotal,
      taxRate,
      total,
      status: status as any,
      paymentMethod,
      paymentDate: status === "paid" ? new Date().toISOString().split("T")[0] : undefined,
    };

    localDB.saveInvoice(newInv);
    loadData();
    setShowAddModal(false);

    // Reset Form
    setSelectedPatientId("");
    setItemDescription("Sesión de Psicoterapia Individual");
    setSessionPrice(60);
    setSessionCount(1);
    setStatus("unpaid");
  };

  const handleMarkAsPaid = (id: string, method: any) => {
    const inv = invoices.find(i => i.id === id);
    if (inv) {
      const updated = {
        ...inv,
        status: "paid" as const,
        paymentMethod: method,
        paymentDate: new Date().toISOString().split("T")[0],
      };
      localDB.saveInvoice(updated);
      loadData();
    }
  };

  const handleDelete = (id: string) => {
    if (confirm("¿Estás seguro de que deseas borrar esta factura?")) {
      localDB.deleteInvoice(id);
      loadData();
    }
  };

  // Exportaci\u00F3n a Excel (.xlsx) PROTEGIDO con contrase\u00F1a.
  // Al contener datos de pacientes, se genera UN archivo por paciente, cada uno
  // cifrado con su propia contrase\u00F1a (3 \u00FAltimos d\u00EDgitos del DNI + iniciales).
  const [exportMsg, setExportMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleExportXLSX = async () => {
    const headers = ["Numero de Factura", "Paciente", "Fecha Emision", "Fecha Vencimiento", "Concepto", "Cantidad", "Precio Unitario", "Subtotal", "Impuesto (IVA)", "Total Factura", "Estado de Cobro", "Metodo de Pago", "Fecha de Cobro"];

    // Agrupa las facturas visibles por paciente
    const byPatient = new Map<string, Invoice[]>();
    filteredInvoices.forEach(i => {
      const arr = byPatient.get(i.patientId) || [];
      arr.push(i);
      byPatient.set(i.patientId, arr);
    });

    if (byPatient.size === 0) {
      setExportMsg({ type: "error", text: "No hay facturas que exportar con el filtro actual." });
      return;
    }

    const skipped: string[] = [];
    let exported = 0;
    const dateStr = new Date().toISOString().split("T")[0];

    for (const [patientId, list] of byPatient) {
      const patient = patients.find(p => p.id === patientId);
      const password = deriveExportPassword(patient?.dni, patient?.name || list[0].patientName);
      if (!password) {
        skipped.push(list[0].patientName);
        continue;
      }
      const rows = list.map(i => {
        const item = i.items[0] || { description: "Servicio", quantity: 1, price: 0 };
        return [
          i.invoiceNumber, i.patientName, i.issueDate, i.dueDate || "",
          item.description, item.quantity, item.price, i.subtotal,
          `${i.taxRate}%`, i.total,
          i.status === "paid" ? "COBRADO" : "PENDIENTE",
          i.paymentMethod || "N/A", i.paymentDate || "N/A",
        ];
      });
      const safeName = (patient?.name || list[0].patientName).replace(/[^a-zA-Z0-9]/g, "_");
      await exportProtectedXlsx(headers, rows, `Facturacion_${safeName}_${dateStr}.xlsx`, password);
      exported++;
    }

    if (exported > 0) {
      setExportMsg({
        type: "success",
        text: `Exportados ${exported} archivo(s) Excel protegidos. ${exportPasswordHint()}` +
          (skipped.length ? ` (Omitidos por falta de DNI/nombre: ${skipped.join(", ")})` : ""),
      });
    } else {
      setExportMsg({
        type: "error",
        text: `No se pudo exportar: los pacientes deben tener DNI y nombre. ${exportPasswordHint()}`,
      });
    }
  };

  // Filtered list
  const filteredInvoices = invoices.filter(i => {
    if (statusFilter === "all") return true;
    return i.status === statusFilter;
  });

  // Calculate aggregates
  const totalCollected = invoices.filter(i => i.status === "paid").reduce((sum, curr) => sum + curr.total, 0);
  const totalPending = invoices.filter(i => i.status === "unpaid" || i.status === "overdue").reduce((sum, curr) => sum + curr.total, 0);
  const totalOverall = totalCollected + totalPending;

  return (
    <div className="space-y-4 font-sans">
      
      {/* Header and exports */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-1.5 border-b border-slate-200 dark:border-slate-800/80">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight font-display">
            Facturación e Ingresos
          </h1>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Administra facturas, registra cobros (Bizum, Transferencia) y exporta balances financieros exentos de IVA.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 w-full sm:w-auto">
          <button
            onClick={handleExportXLSX}
            className="flex-1 sm:flex-none px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 rounded-md text-xs font-semibold cursor-pointer transition-all flex items-center justify-center gap-1"
            title="Exportar a Excel protegido con contraseña (por paciente)"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Exportar Excel protegido</span>
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex-1 sm:flex-none px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-md text-xs font-semibold shadow-xs active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-1"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Emitir Factura</span>
          </button>
        </div>
      </div>

      {/* Mensaje de exportación protegida */}
      {exportMsg && (
        <div className={`flex items-start gap-2 p-2.5 rounded-md text-[11px] border ${
          exportMsg.type === "success"
            ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/50"
            : "bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/50"
        }`}>
          {exportMsg.type === "success" ? <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" /> : <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />}
          <span className="leading-snug">{exportMsg.text}</span>
          <button onClick={() => setExportMsg(null)} className="ml-auto text-current/60 hover:text-current cursor-pointer font-bold">×</button>
        </div>
      )}

      {/* Financial Summaries cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Facturado Total</span>
          <span className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1 block">{totalOverall.toFixed(2)}€</span>
        </div>
        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs border-l-3 border-l-emerald-500">
          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block text-emerald-600 dark:text-emerald-400">Cobrado (Ingreso Realizado)</span>
          <span className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1 block">{totalCollected.toFixed(2)}€</span>
        </div>
        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs border-l-3 border-l-red-500">
          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block text-red-600 dark:text-red-400">Pendiente de Cobro</span>
          <span className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1 block">{totalPending.toFixed(2)}€</span>
        </div>
      </div>

      {/* Tax legislation callout in Spain */}
      <div className="p-2.5 bg-teal-50/25 dark:bg-teal-950/10 rounded-md flex gap-2 text-xs text-teal-800 dark:text-teal-300 border border-teal-100/40 dark:border-teal-900/20">
        <ShieldCheck className="h-4.5 w-4.5 shrink-0 text-teal-600 dark:text-teal-400 mt-0.5" />
        <div className="leading-relaxed text-[11px]">
          <span className="font-semibold block">Exención de IVA para Psicología Clínica</span>
          Según el Artículo 20.Uno.3º de la Ley del IVA española, los servicios profesionales de psicología clínica prestados por autónomos colegiados destinados al diagnóstico y tratamiento psicopatológico están **exentos de IVA (0%)**. Las facturas emitidas por esta vía se adaptan legalmente de forma automática.
        </div>
      </div>

      {/* Invoices table with filter */}
      <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3">
        
        {/* Filters */}
        <div className="flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800/60 pb-2">
          <Filter className="h-3.5 w-3.5 text-slate-400" />
          <div className="flex gap-1 text-[11px]">
            <button
              onClick={() => setStatusFilter("all")}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-all ${
                statusFilter === "all" ? "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white" : "text-slate-500"
              }`}
            >
              Todas
            </button>
            <button
              onClick={() => setStatusFilter("paid")}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-all ${
                statusFilter === "paid" ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400" : "text-slate-500"
              }`}
            >
              Cobradas
            </button>
            <button
              onClick={() => setStatusFilter("unpaid")}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-all ${
                statusFilter === "unpaid" ? "bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400" : "text-slate-500"
              }`}
            >
              Pendientes
            </button>
            <button
              onClick={() => setStatusFilter("overdue")}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-all ${
                statusFilter === "overdue" ? "bg-orange-50 dark:bg-orange-950/30 text-orange-700 dark:text-orange-400" : "text-slate-500"
              }`}
            >
              Vencidas
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                <th className="py-2 px-3">Código Factura</th>
                <th className="py-2 px-3">Paciente</th>
                <th className="py-2 px-3">Fecha Emisión</th>
                <th className="py-2 px-3">Total</th>
                <th className="py-2 px-3">Método Cobro</th>
                <th className="py-2 px-3">Estado</th>
                <th className="py-2 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400 italic">
                    No se han encontrado facturas emitidas.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                    <td className="py-2 px-3 font-mono font-semibold text-teal-600 dark:text-teal-400 text-[11px]">{inv.invoiceNumber}</td>
                    <td className="py-2 px-3 font-bold text-slate-900 dark:text-white text-[11px]">{inv.patientName}</td>
                    <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{new Date(inv.issueDate).toLocaleDateString("es-ES")}</td>
                    <td className="py-2 px-3 font-bold font-mono text-slate-900 dark:text-white text-[11px]">{inv.total.toFixed(2)}€</td>
                    <td className="py-2 px-3 capitalize text-slate-500 text-[11px]">
                      {inv.paymentMethod ? (
                        <span className="flex items-center gap-1">
                          <CreditCard className="h-3 w-3 text-slate-400" />
                          <span>{inv.paymentMethod}</span>
                        </span>
                      ) : (
                        <span className="italic text-slate-300">Pendiente</span>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      <span className={`px-1.5 py-0.5 rounded-sm text-[8px] uppercase tracking-wider font-bold ${
                        inv.status === "paid"
                          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-300"
                          : inv.status === "overdue"
                            ? "bg-orange-50 text-orange-800 dark:bg-orange-950/20 dark:text-orange-300"
                            : "bg-red-50 text-red-800 dark:bg-red-950/20 dark:text-red-300"
                      }`}>
                        {inv.status === "paid" ? "Cobrado" : inv.status === "overdue" ? "Vencida" : "Pendiente"}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {(inv.status === "unpaid" || inv.status === "overdue") && (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleMarkAsPaid(inv.id, "bizum")}
                              className="px-1.5 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 dark:hover:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200/50 dark:border-emerald-900/40 rounded text-[9px] font-semibold cursor-pointer transition-all"
                              title="Cobrado por Bizum"
                            >
                              Bizum
                            </button>
                            <button
                              onClick={() => handleMarkAsPaid(inv.id, "transfer")}
                              className="px-1.5 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-950/30 dark:hover:bg-blue-950/50 dark:text-blue-300 border border-blue-200/50 dark:border-blue-900/40 rounded text-[9px] font-semibold cursor-pointer transition-all"
                              title="Cobrado por Transferencia"
                            >
                              Transf.
                            </button>
                          </div>
                        )}
                        <button
                          onClick={() => handleDelete(inv.id)}
                          className="p-1 text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer transition-all"
                          title="Eliminar factura"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Emit Invoice Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center p-4 z-50 overflow-y-auto backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-md p-4.5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Emitir Nueva Factura Clínica</h3>
            
            <form onSubmit={handleCreateInvoice} className="space-y-3">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Paciente / Cliente</label>
                <select
                  required
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-teal-500"
                >
                  <option value="">-- Elige un paciente --</option>
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Concepto / Descripción del servicio</label>
                <input
                  type="text"
                  required
                  value={itemDescription}
                  onChange={(e) => setItemDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Cantidad de Sesiones</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={sessionCount}
                    onChange={(e) => setSessionCount(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Precio por Sesión (€)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={sessionPrice}
                    onChange={(e) => setSessionPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Método de Cobro Sugerido</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    <option value="transfer">Transferencia</option>
                    <option value="bizum">Bizum</option>
                    <option value="card">Tarjeta de Crédito</option>
                    <option value="cash">Efectivo</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Estado Inicial</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    <option value="unpaid">Pendiente de Cobro</option>
                    <option value="paid">Cobrado (Ya pagado)</option>
                  </select>
                </div>
              </div>

              <div className="p-3 bg-teal-50 rounded-xl text-[10px] text-teal-800 flex gap-2">
                <AlertCircle className="h-4.5 w-4.5 text-teal-600 shrink-0" />
                <span>La factura heredará el régimen exento de IVA por defecto. El subtotal y total coincidirán en {sessionCount * sessionPrice}€</span>
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold cursor-pointer transition-colors"
                >
                  Generar y Guardar Factura
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
