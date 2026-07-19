/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Lógica pura de gastos deducibles (PSI-43).
 *
 * - Agregaciones por período y categoría.
 * - Detección de umbral 347 (cliente único ≥ 3.005,06 €/año → obliga al modelo 347).
 * - Helpers para el libro registro compatible AEAT.
 */

import { Expense, ExpenseCategory, EXPENSE_CATEGORIES } from "../types";

// ---------------------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------------------

/** Inicio del año actual (YYYY-01-01). */
export function startOfYear(): string {
  return `${new Date().getFullYear()}-01-01`;
}

/** Fin del año actual (YYYY-12-31). */
export function endOfYear(): string {
  return `${new Date().getFullYear()}-12-31`;
}

/** Trimestre de una fecha ISO: 1|2|3|4. */
export function getQuarter(dateStr: string): 1 | 2 | 3 | 4 {
  const month = new Date(dateStr + "T00:00:00").getMonth(); // 0-indexed
  return (Math.floor(month / 3) + 1) as 1 | 2 | 3 | 4;
}

/** Trimestres del año con sus fechas de comienzo y fin. */
export interface Quarter {
  quarter: 1 | 2 | 3 | 4;
  label: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

export function getYearQuarters(year = new Date().getFullYear()): Quarter[] {
  return ([1, 2, 3, 4] as const).map(q => {
    const startMonth = (q - 1) * 3;
    const start = `${year}-${String(startMonth + 1).padStart(2, "0")}-01`;
    const endDate = new Date(year, startMonth + 3, 0);
    const end = `${year}-${String(endDate.getMonth() + 1).padStart(2, "0")}-${String(endDate.getDate()).padStart(2, "0")}`;
    return { quarter: q, label: `T${q} (Ene–Mar | Abr–Jun | Jul–Sep | Oct–Dic)`, startDate: start, endDate: end };
  });
}

// ---------------------------------------------------------------------------
// Agregaciones
// ---------------------------------------------------------------------------

export interface ExpenseByCategory {
  category: ExpenseCategory;
  label: string;
  total: number;
  count: number;
}

export interface ExpensePeriodSummary {
  startDate: string;
  endDate: string;
  total: number;
  byCategory: ExpenseByCategory[];
}

/** Filtra gastos dentro de un rango de fechas (inclusive). */
export function filterByDateRange(
  expenses: Expense[],
  startDate: string,
  endDate: string,
): Expense[] {
  return expenses.filter(e => e.date >= startDate && e.date <= endDate);
}

/** Resumen de gastos para un período dado. */
export function summarizeExpenses(
  expenses: Expense[],
  startDate: string,
  endDate: string,
): ExpensePeriodSummary {
  const filtered = filterByDateRange(expenses, startDate, endDate);
  const byCategoryMap = new Map<ExpenseCategory, { total: number; count: number }>();

  for (const exp of filtered) {
    const existing = byCategoryMap.get(exp.category);
    if (existing) {
      existing.total += exp.amount;
      existing.count += 1;
    } else {
      byCategoryMap.set(exp.category, { total: exp.amount, count: 1 });
    }
  }

  const byCategory: ExpenseByCategory[] = EXPENSE_CATEGORIES
    .map(({ value, label }) => {
      const data = byCategoryMap.get(value);
      return {
        category: value,
        label,
        total: data?.total ?? 0,
        count: data?.count ?? 0,
      };
    })
    .filter(c => c.total > 0);

  return {
    startDate,
    endDate,
    total: byCategory.reduce((s, c) => s + c.total, 0),
    byCategory,
  };
}

// ---------------------------------------------------------------------------
// Umbral 347 (Declaración informativa — Operaciones con terceras personas)
// ---------------------------------------------------------------------------

/** Facturación por cliente que supera el umbral 347 (3.005,06 €/año). */
export const THRESHOLD_347 = 3005.06;

export interface InvoiceByClient {
  patientName: string;
  total: number;
  invoiceCount: number;
}

/**
 * Calcula ingresos por paciente en un año fiscal.
 * Solo facturas cobradas (`paid`) o con pago registrado, para el modelo 347.
 */
export function detectClientsOverThreshold(
  invoices: { patientId: string; patientName: string; total: number; status: string; paymentDate?: string }[],
  year: number,
): InvoiceByClient[] {
  const yearStr = String(year);
  const startDate = `${yearStr}-01-01`;
  const endDate = `${yearStr}-12-31`;

  const map = new Map<string, InvoiceByClient>();

  for (const inv of invoices) {
    const isPaid = inv.status === "paid";
    const inYear = inv.paymentDate
      ? inv.paymentDate >= startDate && inv.paymentDate <= endDate
      : false;
    if (!isPaid || !inYear) continue;

    const existing = map.get(inv.patientId);
    if (existing) {
      existing.total += inv.total;
      existing.invoiceCount += 1;
    } else {
      map.set(inv.patientId, {
        patientName: inv.patientName,
        total: inv.total,
        invoiceCount: 1,
      });
    }
  }

  return Array.from(map.values())
    .filter(c => c.total >= THRESHOLD_347)
    .sort((a, b) => b.total - a.total);
}

// ---------------------------------------------------------------------------
// helpers para libro registro AEAT
// ---------------------------------------------------------------------------

/** Fila del libro de gastos para exportar a Excel. */
export interface ExpenseBookRow {
  fecha: string;        // DD/MM/YYYY
  concepto: string;
  categoria: string;
  importe: number;      // € positivo
  anno: number;
  trimestre: 1 | 2 | 3 | 4;
}

/** Convierte una lista de gastos a filas del libro AEAT. */
export function buildExpenseBookRows(expenses: Expense[]): ExpenseBookRow[] {
  return expenses
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(e => {
      const d = new Date(e.date + "T00:00:00");
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const cat = EXPENSE_CATEGORIES.find(c => c.value === e.category);
      return {
        fecha: `${day}/${month}/${d.getFullYear()}`,
        concepto: e.concept,
        categoria: cat?.label ?? e.category,
        importe: Math.round(e.amount * 100) / 100,
        anno: d.getFullYear(),
        trimestre: getQuarter(e.date),
      };
    });
}

/** Total de gastos en un período. */
export function totalExpenses(expenses: Expense[], startDate: string, endDate: string): number {
  return filterByDateRange(expenses, startDate, endDate)
    .reduce((sum, e) => sum + e.amount, 0);
}
