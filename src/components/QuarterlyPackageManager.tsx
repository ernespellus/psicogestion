/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * QuarterlyPackageManager — Generador del paquete trimestral para la gestoría (PSI-44).
 *
 * Produce un ZIP con:
 * - Excel de resumen + libro de ingresos/gastos (buildQuarterlyPackage)
 * - PDF de cada factura emitida en el trimestre
 *
 * Checklist de cierre: facturas sin cobrar, huecos de numeración,
 * gastos sin justificante.
 */

import { useState, useMemo, useCallback } from "react";
import { jsPDF } from "jspdf";
import JSZip from "jszip";
import { localDB } from "../utils/localDB";
import { buildQuarterlyPackage, type QuarterlyPackageInput } from "../utils/quarterlyPackage";
import type { Invoice, Expense, Appointment } from "../types";

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = [CURRENT_YEAR - 2, CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1];
const QUARTERS = [
  { label: "Q1 (Ene–Mar)", value: "Q1", start: `${CURRENT_YEAR}-01-01`, end: `${CURRENT_YEAR}-03-31` },
  { label: "Q2 (Abr–Jun)", value: "Q2", start: `${CURRENT_YEAR}-04-01`, end: `${CURRENT_YEAR}-06-30` },
  { label: "Q3 (Jul–Sep)", value: "Q3", start: `${CURRENT_YEAR}-07-01`, end: `${CURRENT_YEAR}-09-30` },
  { label: "Q4 (Oct–Dic)", value: "Q4", start: `${CURRENT_YEAR}-10-01`, end: `${CURRENT_YEAR}-12-31` },
];

function buildInvoicePdf(invoice: Invoice): Blob {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  // Header
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("FACTURA", 20, 25);

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`Número: ${invoice.invoiceNumber || "Borrador"}`, 20, 35);
  doc.text(`Fecha emisión: ${invoice.issueDate}`, 20, 41);
  doc.text(`Fecha vencimiento: ${invoice.dueDate}`, 20, 47);
  doc.text(`Estado: ${invoice.status === "paid" ? "Pagada" : invoice.status === "unpaid" ? "Pendiente" : invoice.status === "overdue" ? "Vencida" : "Borrador"}`, 20, 53);

  // Patient
  doc.setFont("helvetica", "bold");
  doc.text("Facturado a:", 110, 25);
  doc.setFont("helvetica", "normal");
  doc.text(invoice.patientName || "—", 110, 31);
  if (invoice.paymentMethod) {
    doc.text(`Método pago: ${invoice.paymentMethod}`, 110, 37);
  }
  if (invoice.paymentDate) {
    doc.text(`Fecha pago: ${invoice.paymentDate}`, 110, 43);
  }

  // Divider
  doc.setLineWidth(0.5);
  doc.line(20, 60, 190, 60);

  // Table header
  doc.setFillColor(240, 240, 240);
  doc.rect(20, 62, 170, 8, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("Descripción", 22, 67.5);
  doc.text("Cant.", 115, 67.5);
  doc.text("Precio ud.", 130, 67.5);
  doc.text("Total", 165, 67.5);

  // Items
  doc.setFont("helvetica", "normal");
  let y = 74;
  for (const item of invoice.items) {
    doc.text(item.description.substring(0, 60), 22, y);
    doc.text(String(item.quantity), 115, y);
    doc.text(`${item.price.toFixed(2)} €`, 130, y);
    doc.text(`${(item.quantity * item.price).toFixed(2)} €`, 165, y);
    y += 7;
  }

  // Totals
  y += 4;
  doc.line(20, y, 190, y);
  y += 6;
  doc.text("Subtotal:", 130, y);
  doc.text(`${invoice.subtotal.toFixed(2)} €`, 165, y);
  y += 6;
  if (invoice.taxRate > 0) {
    doc.text(`IVA (${invoice.taxRate}%):`, 130, y);
    doc.text(`${(invoice.subtotal * invoice.taxRate / 100).toFixed(2)} €`, 165, y);
    y += 6;
  }
  doc.setFont("helvetica", "bold");
  doc.text("TOTAL:", 130, y);
  doc.text(`${invoice.total.toFixed(2)} €`, 165, y);

  // Footer
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  if (invoice.taxRate === 0) {
    doc.text("Operación exenta de IVA (art. 20.Uno.3º LIVA — servicios sanitarios).", 20, 280);
  }
  doc.text("PsicoGestión —软件 de gestión de consulta psicológica.", 20, 286);

  return doc.output("blob");
}

export default function QuarterlyPackageManager() {
  const [selectedYear, setSelectedYear] = useState(CURRENT_YEAR);
  const [selectedQuarter, setSelectedQuarter] = useState(() => {
    const m = new Date().getMonth();
    if (m < 3) return QUARTERS[0];
    if (m < 6) return QUARTERS[1];
    if (m < 9) return QUARTERS[2];
    return QUARTERS[3];
  });
  const [generating, setGenerating] = useState(false);
  const [settings, setSettings] = useState(() => localDB.getSettings());
  const [gestorEmail, setGestorEmail] = useState(settings.gestorEmail ?? "");
  const [savingEmail, setSavingEmail] = useState(false);

  const quartersForYear = useMemo(() =>
    QUARTERS.map(q => ({
      ...q,
      start: q.start.replace(String(CURRENT_YEAR), String(selectedYear)),
      end: q.end.replace(String(CURRENT_YEAR), String(selectedYear)),
    })),
    [selectedYear]
  );

  const periodData = useMemo(() => {
    const year = selectedYear;
    const q = selectedQuarter;
    const start = q.start.replace(String(CURRENT_YEAR), String(year));
    const end = q.end.replace(String(CURRENT_YEAR), String(year));

    const invoices = localDB.getInvoices().filter(
      inv => inv.issueDate >= start && inv.issueDate <= end && inv.invoiceNumber,
    );
    const expenses = localDB.getExpenses().filter(
      exp => exp.date >= start && exp.date <= end,
    );
    const appointments: Appointment[] = (localDB.getAppointments() as Appointment[]).filter(app => {
      if (app.status !== "completed") return false;
      const dt = `${app.date}T${app.time}`;
      return dt >= start && dt <= end;
    });

    // Checklist items
    const unpaidInvoices = invoices.filter(inv => inv.status !== "paid");
    const allInvoices = localDB.getInvoices().filter(inv => inv.invoiceNumber);
    allInvoices.sort((a, b) => (a.invoiceNumber < b.invoiceNumber ? -1 : 1));
    const numberingGaps: string[] = [];
    for (let i = 1; i < allInvoices.length; i++) {
      const prev = parseInt(allInvoices[i - 1].invoiceNumber.replace(/[^0-9]/g, ""), 10);
      const curr = parseInt(allInvoices[i].invoiceNumber.replace(/[^0-9]/g, ""), 10);
      if (!isNaN(prev) && !isNaN(curr) && curr > prev + 1) {
        numberingGaps.push(`${allInvoices[i - 1].invoiceNumber} → ${allInvoices[i].invoiceNumber} (falta ${curr - prev - 1})`);
      }
    }
    const expensesWithoutReceipt = expenses.filter(exp => !exp.attachmentPath);

    const sessions = appointments.map(a => ({
      patientId: a.patientId || "",
      patientName: a.patientName || "—",
    }));

    return {
      start,
      end,
      invoices,
      expenses,
      sessions,
      unpaidInvoices,
      numberingGaps,
      expensesWithoutReceipt,
      totalBilled: invoices.reduce((s, i) => s + i.total, 0),
      totalExpenses: expenses.reduce((s, e) => s + e.amount, 0),
      patientCount: new Set(sessions.map(s => s.patientId)).size,
    };
  }, [selectedYear, selectedQuarter]);

  const checklistItems = useMemo(() => [
    {
      ok: periodData.unpaidInvoices.length === 0,
      icon: periodData.unpaidInvoices.length === 0 ? "✅" : "⚠️",
      label: `Facturas sin cobrar`,
      detail: `${periodData.unpaidInvoices.length} factura${periodData.unpaidInvoices.length !== 1 ? "s" : ""} pendiente${periodData.unpaidInvoices.length !== 1 ? "s" : ""} de pago (total: ${periodData.unpaidInvoices.reduce((s, i) => s + i.total, 0).toFixed(2)} €)`,
    },
    {
      ok: periodData.numberingGaps.length === 0,
      icon: periodData.numberingGaps.length === 0 ? "✅" : "⚠️",
      label: `Numeración de facturas`,
      detail: periodData.numberingGaps.length === 0
        ? "Sin huecos detectados"
        : `Hueco${periodData.numberingGaps.length !== 1 ? "s" : ""}: ${periodData.numberingGaps.join("; ")}`,
    },
    {
      ok: periodData.expensesWithoutReceipt.length === 0,
      icon: periodData.expensesWithoutReceipt.length === 0 ? "✅" : "⚠️",
      label: `Gastos con justificante`,
      detail: periodData.expensesWithoutReceipt.length === 0
        ? "Todos los gastos tienen justificante"
        : `${periodData.expensesWithoutReceipt.length} gasto${periodData.expensesWithoutReceipt.length !== 1 ? "s" : ""} sin justificanteadjunto`,
    },
  ], [periodData]);

  const allOk = checklistItems.every(c => c.ok);

  const handleGenerate = useCallback(async () => {
    setGenerating(true);
    try {
      const { start, end, invoices, expenses, sessions } = periodData;
      const q = quartersForYear.find(q => q.value === selectedQuarter.value) ?? selectedQuarter;
      const periodLabel = `${q.start.slice(0, 7)} – ${q.end.slice(0, 7)}`;

      // Build Excel
      const excelBlob = await buildQuarterlyPackage({
        periodLabel,
        startDate: start,
        endDate: end,
        invoices,
        expenses,
        sessions,
        taxReserveConfig: {
          irpfRate: settings.taxReserveRate ?? 20,
        },
      });

      // Build ZIP
      const zip = new JSZip();

      // Add Excel
      zip.file(`Paquete_trimestral_${selectedYear}_${selectedQuarter.value}.xlsx`, excelBlob);

      // Add PDF per invoice
      for (const inv of invoices) {
        const pdfBlob = buildInvoicePdf(inv);
        const safeName = (inv.invoiceNumber || `borrador-${inv.id}`).replace(/[^a-zA-Z0-9-_]/g, "_");
        zip.file(`Facturas/${safeName}.pdf`, pdfBlob);
      }

      const zipBlob = await zip.generateAsync({ type: "blob" });

      // Download
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Paquete_trimestral_${selectedYear}_${selectedQuarter.value}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setGenerating(false);
    }
  }, [periodData, selectedYear, selectedQuarter, quartersForYear, settings]);

  const handleSaveGestorEmail = () => {
    const s = localDB.getSettings();
    localDB.saveSettings({ ...s, gestorEmail });
    setSavingEmail(true);
    setTimeout(() => setSavingEmail(false), 1500);
  };

  return (
    <div className="p-6 space-y-6 max-w-3xl">
      {/* Period selector */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <h2 className="mb-4 text-base font-semibold text-gray-800 dark:text-white">
          Seleccionar trimestre
        </h2>
        <div className="flex flex-wrap gap-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-gray-400">Año</label>
            <select
              value={selectedYear}
              onChange={e => setSelectedYear(parseInt(e.target.value, 10))}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm
                focus:border-teal-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800"
            >
              {YEARS.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-gray-400">Trimestre</label>
            <select
              value={selectedQuarter.value}
              onChange={e => setSelectedQuarter(quartersForYear.find(q => q.value === e.target.value) ?? selectedQuarter)}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm
                focus:border-teal-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800"
            >
              {quartersForYear.map(q => (
                <option key={q.value} value={q.value}>{q.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Period summary */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Facturas", value: periodData.invoices.length },
            { label: "Total facturado", value: `${periodData.totalBilled.toFixed(0)} €` },
            { label: "Gastos", value: periodData.expenses.length },
            { label: "Sesiones", value: periodData.sessions.length },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-gray-800">
              <div className="text-xs text-gray-500 dark:text-gray-400">{label}</div>
              <div className="mt-0.5 text-lg font-bold text-gray-800 dark:text-white">{value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Gestor email */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <h2 className="mb-3 text-base font-semibold text-gray-800 dark:text-white">
          Email del gestor
        </h2>
        <p className="mb-3 text-xs text-gray-500 dark:text-gray-400">
          Si indicas el email del gestor, el paquete trimestral se podrá enviar directamente
          desde aquí (futuro). Por ahora solo se descarga el ZIP.
        </p>
        <div className="flex gap-3">
          <input
            type="email"
            value={gestorEmail}
            onChange={e => setGestorEmail(e.target.value)}
            placeholder="gestoria@ejemplo.com"
            className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm
              focus:border-teal-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800"
          />
          <button
            onClick={handleSaveGestorEmail}
            className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700
              transition hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600"
          >
            {savingEmail ? "✓ Guardado" : "Guardar"}
          </button>
        </div>
      </div>

      {/* Checklist */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <h2 className="mb-4 text-base font-semibold text-gray-800 dark:text-white">
          Checklist de cierre
        </h2>
        <div className="space-y-3">
          {checklistItems.map((item, i) => (
            <div
              key={i}
              className={`flex items-start gap-3 rounded-lg px-4 py-3 ${
                item.ok
                  ? "bg-green-50 dark:bg-green-950/20"
                  : "bg-amber-50 dark:bg-amber-950/20"
              }`}
            >
              <span className="text-lg">{item.icon}</span>
              <div>
                <div className={`text-sm font-medium ${item.ok ? "text-green-700 dark:text-green-300" : "text-amber-700 dark:text-amber-300"}`}>
                  {item.label}
                </div>
                <div className="text-xs text-gray-500 dark:text-gray-400">{item.detail}</div>
              </div>
            </div>
          ))}
        </div>

        {allOk && (
          <p className="mt-3 text-sm text-green-600 dark:text-green-400">
            ✅ Todo listo — el trimestre está listo para enviar a la gestoría.
          </p>
        )}
      </div>

      {/* Generate button */}
      <div className="flex flex-col items-center gap-3">
        <button
          onClick={handleGenerate}
          disabled={generating || periodData.invoices.length === 0}
          className="flex items-center gap-3 rounded-xl bg-teal-600 px-8 py-4 text-base
            font-bold text-white shadow-lg transition hover:bg-teal-700
            disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {generating ? (
            <>
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
              Generando paquete…
            </>
          ) : (
            <>
              📦 Descargar paquete trimestral
            </>
          )}
        </button>
        <p className="text-xs text-gray-400">
          {periodData.invoices.length === 0
            ? "No hay facturas en este periodo"
            : `Contiene ${periodData.invoices.length} factura${periodData.invoices.length !== 1 ? "s" : ""} (PDF) + libro Excel`}
        </p>
      </div>
    </div>
  );
}
