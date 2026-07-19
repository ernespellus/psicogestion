/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Generador del paquete trimestral para la gestoría (PSI-44).
 *
 * Produce un fichero Excel (.xlsx) que contiene:
 * - Hoja "Resumen": totales de facturación, gastos, reserva fiscal estimada.
 * - Hoja "Facturas": listado de facturas del trimestre.
 * - Hoja "Gastos": listado de gastos del trimestre (libro de gastos AEAT).
 * - Hoja "Sesiones": número de sesiones por paciente en el trimestre.
 *
 * Sin datos clínicos (no incluye notas, diagnósticos, historiales).
 * No lleva contraseña (fichero administrativo, no clínico — ADR-14).
 */

import type { Invoice, Expense } from "../types";
import { calculateTaxReserve, summarizeBilling, type TaxReserveConfig } from "./finance";

// ---------------------------------------------------------------------------
// Hoja: Resumen
// ---------------------------------------------------------------------------

function buildSummarySheet(
  ws: any,
  billingSummary: { totalIssued: number; totalCollected: number; totalPending: number; totalOverdue: number },
  totalExpenses: number,
  taxReserve: { grossProfit: number; taxReserve: number; netProfit: number },
  sessionCount: number,
  patientCount: number,
  periodLabel: string,
) {
  ws.cell(1, 1).value(`Paquete Trimestral — ${periodLabel}`);
  ws.range(1, 1, 1, 2).style({ bold: true, fontSize: 14 });

  const rows = [
    ["", ""],
    ["PERÍODO", periodLabel],
    ["", ""],
    ["FACTURACIÓN", ""],
    ["Total facturado (emitido)", billingSummary.totalIssued],
    ["Total cobrado", billingSummary.totalCollected],
    ["Pendiente de cobro", billingSummary.totalPending],
    ["Vencido (> 30 días)", billingSummary.totalOverdue],
    ["", ""],
    ["GASTOS", ""],
    ["Total gastos deducibles", totalExpenses],
    ["", ""],
    ["RESULTADO", ""],
    ["Beneficio bruto", taxReserve.grossProfit],
    ["Reserva fiscal estimada", taxReserve.taxReserve],
    ["Beneficio neto (tras reserva)", taxReserve.netProfit],
    ["", ""],
    ["SESIONES", ""],
    ["Total sesiones", sessionCount],
    ["Pacientes atendidos", patientCount],
  ];

  rows.forEach(([label, value], i) => {
    const r = i + 2;
    ws.cell(r, 1).value(label as string);
    if (typeof value === "number") {
      ws.cell(r, 2).value(value);
      ws.cell(r, 2).style({ numberFormat: "#,##0.00 €" });
    }
    if (label === "FACTURACIÓN" || label === "GASTOS" || label === "RESULTADO" || label === "SESIONES") {
      ws.cell(r, 1).style({ bold: true });
    }
  });

  ws.column(1).width(35);
  ws.column(2).width(18);
}

// ---------------------------------------------------------------------------
// Hoja: Facturas
// ---------------------------------------------------------------------------

function buildInvoicesSheet(ws: any, invoices: Invoice[]) {
  const headers = ["Fecha emisión", "Fecha vencimiento", "Paciente", "Estado", "Total (€)"];
  ws.cell(1, 1).value(headers);
  ws.range(1, 1, 1, headers.length).style({ bold: true, fill: "e0f2f1", border: true });

  invoices.forEach((inv, i) => {
    const r = i + 2;
    ws.cell(r, 1).value(inv.issueDate);
    ws.cell(r, 2).value(inv.dueDate);
    ws.cell(r, 3).value(inv.patientName);
    ws.cell(r, 4).value(inv.status === "paid" ? "Pagado" : inv.status === "unpaid" ? "Pendiente" : inv.status === "overdue" ? "Vencido" : inv.status);
    ws.cell(r, 5).value(inv.total);
    ws.cell(r, 5).style({ numberFormat: "#,##0.00 €" });
  });

  // Totales
  const lastRow = invoices.length + 2;
  ws.cell(lastRow, 1).value("TOTAL");
  ws.cell(lastRow, 5).value(invoices.reduce((s, inv) => s + inv.total, 0));
  ws.cell(lastRow, 5).style({ bold: true, numberFormat: "#,##0.00 €", fill: "f0f9f9" });

  ws.column(1).width(16);
  ws.column(2).width(16);
  ws.column(3).width(25);
  ws.column(4).width(12);
  ws.column(5).width(14);
}

// ---------------------------------------------------------------------------
// Hoja: Gastos
// ---------------------------------------------------------------------------

function buildExpensesSheet(ws: any, expenses: Expense[]) {
  const headers = ["Fecha", "Concepto", "Categoría", "Importe (€)"];
  ws.cell(1, 1).value(headers);
  ws.range(1, 1, 1, headers.length).style({ bold: true, fill: "e0f2f1", border: true });

  expenses.forEach((exp, i) => {
    const r = i + 2;
    ws.cell(r, 1).value(exp.date);
    ws.cell(r, 2).value(exp.concept);
    ws.cell(r, 3).value(exp.category);
    ws.cell(r, 4).value(exp.amount);
    ws.cell(r, 4).style({ numberFormat: "#,##0.00 €" });
  });

  const lastRow = expenses.length + 2;
  ws.cell(lastRow, 1).value("TOTAL");
  ws.cell(lastRow, 4).value(expenses.reduce((s, e) => s + e.amount, 0));
  ws.cell(lastRow, 4).style({ bold: true, numberFormat: "#,##0.00 €", fill: "f0f9f9" });

  ws.column(1).width(14);
  ws.column(2).width(40);
  ws.column(3).width(28);
  ws.column(4).width(14);
}

// ---------------------------------------------------------------------------
// Hoja: Sesiones (conteo, sin datos clínicos)
// ---------------------------------------------------------------------------

function buildSessionsSheet(ws: any, sessions: Array<{ patientId: string; patientName: string }>) {
  // Count sessions per patient
  const countByPatient = new Map<string, { name: string; count: number }>();
  for (const s of sessions) {
    const existing = countByPatient.get(s.patientId);
    if (existing) {
      existing.count++;
    } else {
      countByPatient.set(s.patientId, { name: s.patientName, count: 1 });
    }
  }

  const headers = ["Paciente", "Sesiones en el trimestre"];
  ws.cell(1, 1).value(headers);
  ws.range(1, 1, 1, headers.length).style({ bold: true, fill: "e0f2f1", border: true });

  const sorted = Array.from(countByPatient.values()).sort((a, b) => b.count - a.count);
  sorted.forEach(({ name, count }, i) => {
    const r = i + 2;
    ws.cell(r, 1).value(name);
    ws.cell(r, 2).value(count);
  });

  ws.column(1).width(30);
  ws.column(2).width(22);
}

// ---------------------------------------------------------------------------
// Generador principal
// ---------------------------------------------------------------------------

export interface QuarterlyPackageInput {
  periodLabel: string;
  startDate: string;
  endDate: string;
  invoices: Invoice[];
  expenses: Expense[];
  sessions: Array<{ patientId: string; patientName: string }>;
  taxReserveConfig: TaxReserveConfig;
}

export async function buildQuarterlyPackage(
  input: QuarterlyPackageInput,
): Promise<Blob> {
  const XlsxPopulate = (await import("xlsx-populate")).default;

  const { periodLabel, startDate, endDate, invoices, expenses, sessions, taxReserveConfig } = input;

  // Filter to period
  const periodInvoices = invoices.filter(
    inv => inv.issueDate >= startDate && inv.issueDate <= endDate,
  );
  const periodExpenses = expenses.filter(
    exp => exp.date >= startDate && exp.date <= endDate,
  );
  // sessions are already filtered by period before calling this function

  const billing = summarizeBilling(invoices, startDate, endDate);
  const totalExpenses = periodExpenses.reduce((s, e) => s + e.amount, 0);
  const taxReserve = calculateTaxReserve(billing, expenses, startDate, endDate, taxReserveConfig);

  const wb = XlsxPopulate.bookNew();

  // Hoja 1: Resumen
  const summaryWs = wb.addSheet("Resumen");
  buildSummarySheet(
    summaryWs,
    billing,
    totalExpenses,
    taxReserve,
    sessions.length,
    new Set(sessions.map(s => s.patientId)).size,
    periodLabel,
  );

  // Hoja 2: Facturas
  if (periodInvoices.length > 0) {
    const invWs = wb.addSheet("Facturas");
    buildInvoicesSheet(invWs, periodInvoices);
  }

  // Hoja 3: Gastos
  if (periodExpenses.length > 0) {
    const expWs = wb.addSheet("Gastos");
    buildExpensesSheet(expWs, periodExpenses);
  }

  // Hoja 4: Sesiones
  if (sessions.length > 0) {
    const sessWs = wb.addSheet("Sesiones");
    buildSessionsSheet(sessWs, sessions);
  }

  const buf = await wb.outputAsync();
  return new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
