/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Lógica pura de finanzas para el panel "Mis finanzas" (PSI-42).
 *
 * - Agregaciones de facturación por período (facturado / cobrado / pendiente).
 * - Estimación de reserva para impuestos (IRPF sobre el beneficio).
 * - Calendario fiscal español (modelo 130, renta, modelo 347).
 */

import type { Invoice } from "../types";
import { Expense } from "../types";
import { filterByDateRange, totalExpenses } from "./expenses";
import { getYearQuarters, type Quarter } from "./expenses";

// ---------------------------------------------------------------------------
// Calendario fiscal (fechas límite)
// ---------------------------------------------------------------------------

export interface FiscalDeadline {
  id: string;
  label: string;
  description: string;
  /** Fecha límite. Puede ser solo mes/día si es anual. */
  date: string; // YYYY-MM-DD o "AAAA-MM-DD" (el año se calcula)
  type: "model_130" | "model_130_deadline" | "renta" | "model_347" | "info";
  quarter?: 1 | 2 | 3 | 4;
}

/** Calendario fiscal de un año dado. */
export function getFiscalDeadlines(year: number): FiscalDeadline[] {
  return [
    // Modelo 130 — pagos trimestrales IRPF (1-20 del mes siguiente al trimestre)
    {
      id: "130-q1",
      label: "Modelo 130 – T1",
      description: "Retenciones IRPF del trimestre Ene–Mar. Plazo: 1–20 abril.",
      date: `${year}-04-20`,
      type: "model_130_deadline",
      quarter: 1,
    },
    {
      id: "130-q2",
      label: "Modelo 130 – T2",
      description: "Retenciones IRPF del trimestre Abr–Jun. Plazo: 1–20 julio.",
      date: `${year}-07-20`,
      type: "model_130_deadline",
      quarter: 2,
    },
    {
      id: "130-q3",
      label: "Modelo 130 – T3",
      description: "Retenciones IRPF del trimestre Jul–Sep. Plazo: 1–20 octubre.",
      date: `${year}-10-20`,
      type: "model_130_deadline",
      quarter: 3,
    },
    {
      id: "130-q4",
      label: "Modelo 130 – T4",
      description: "Retenciones IRPF del trimestre Oct–Dic. Plazo: 1–30 enero (año siguiente).",
      date: `${year + 1}-01-30`,
      type: "model_130_deadline",
      quarter: 4,
    },
    // Renta
    {
      id: "renta",
      label: "Declaración de la Renta",
      description: "Campaña de Renta. Plazo habitual: abril–junio (consultar fechas exactas).",
      date: `${year}-06-30`,
      type: "renta",
    },
  ];
}

/** Próximo plazo fiscal a partir de una fecha given. Devuelve null si no hay ninguno. */
export function nextFiscalDeadline(
  deadlines: FiscalDeadline[],
  fromDate: string = new Date().toISOString().slice(0, 10),
): FiscalDeadline | null {
  const upcoming = deadlines
    .filter(d => d.date >= fromDate)
    .sort((a, b) => a.date.localeCompare(b.date));
  return upcoming[0] ?? null;
}

// ---------------------------------------------------------------------------
// Agregaciones de facturación
// ---------------------------------------------------------------------------

export interface BillingSummary {
  totalIssued: number;    // Facturas emitidas (todas las cobradas + pendientes)
  totalCollected: number;  // Cobrado (paid)
  totalPending: number;   // Pendiente de cobro (unpaid + overdue)
  totalOverdue: number;   // Vencido
}

/** Resumen de facturación para un período dado. */
export function summarizeBilling(
  invoices: Invoice[],
  startDate: string,
  endDate: string,
): BillingSummary {
  const filtered = invoices.filter(
    inv => inv.issueDate >= startDate && inv.issueDate <= endDate,
  );

  let totalIssued = 0;
  let totalCollected = 0;
  let totalPending = 0;
  let totalOverdue = 0;

  for (const inv of filtered) {
    // Ignorar rectificativas y borradores del total
    if (inv.series === "R-" || inv.status === "draft") continue;
    // Ignorar facturas rectificadas (ya no cuentan)
    if (inv.rectifiedBy) continue;

    totalIssued += inv.total;

    if (inv.status === "paid") {
      totalCollected += inv.total;
    } else if (inv.status === "overdue") {
      totalOverdue += inv.total;
      totalPending += inv.total;
    } else if (inv.status === "unpaid") {
      totalPending += inv.total;
    }
  }

  return { totalIssued, totalCollected, totalPending, totalOverdue };
}

// ---------------------------------------------------------------------------
// Beneficio y reserva de impuestos
// ---------------------------------------------------------------------------

/** Configuración de reserva fiscal del usuario. */
export interface TaxReserveConfig {
  irpfRate: number; // % sobre el beneficio (0–100). Default: 20.
}

export const DEFAULT_TAX_RESERVE: TaxReserveConfig = {
  irpfRate: 20,
};

/**
 * Calcula el beneficio neto y la reserva de impuestos recomendada.
 * Fórmula: (ingresos cobrados – gastos) × irpfRate / 100
 */
export function calculateTaxReserve(
  billing: BillingSummary,
  expenses: Expense[],
  startDate: string,
  endDate: string,
  config: TaxReserveConfig = DEFAULT_TAX_RESERVE,
): { grossProfit: number; taxReserve: number; netProfit: number } {
  const totalExp = totalExpenses(expenses, startDate, endDate);
  const grossProfit = billing.totalCollected - totalExp;
  const taxReserve = grossProfit > 0 ? grossProfit * (config.irpfRate / 100) : 0;
  const netProfit = grossProfit - taxReserve;
  return {
    grossProfit: Math.round(grossProfit * 100) / 100,
    netProfit: Math.round(netProfit * 100) / 100,
    taxReserve: Math.round(taxReserve * 100) / 100,
  };
}

// ---------------------------------------------------------------------------
// Período actual
// ---------------------------------------------------------------------------

/** El trimestre natural actual. */
export function currentQuarter(): Quarter {
  const today = new Date().toISOString().slice(0, 10);
  const year = new Date().getFullYear();
  const quarters = getYearQuarters(year);
  return quarters.find(q => today >= q.startDate && today <= q.endDate) ?? quarters[0];
}

/** Períodos del año para el selector de vistas. */
export interface YearPeriod {
  label: string;
  startDate: string;
  endDate: string;
}

export function getYearPeriods(year: number): YearPeriod[] {
  const quarters = getYearQuarters(year);
  return [
    { label: `${year} (completo)`, startDate: `${year}-01-01`, endDate: `${year}-12-31` },
    ...quarters.map(q => ({
      label: `T${q.quarter} (${q.startDate.slice(5, 7)}-${q.endDate.slice(5, 7)})`,
      startDate: q.startDate,
      endDate: q.endDate,
    })),
  ];
}
