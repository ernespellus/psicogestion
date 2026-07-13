/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// PSI-40: toda la lógica de facturación legal española (numeración correlativa
// por serie, totales con exención de IVA / IRPF, inmutabilidad de emitidas y
// rectificativas por sustitución — ADR-12). Pura y testeable (invariante 6,
// CLAUDE.md): estos cálculos nunca los hace el LLM ni un componente.

import { Invoice, InvoiceItem } from "../types";

export const DEFAULT_SERIES = "F-";
export const RECTIFICATIVA_SERIES = "R-";
export const STANDARD_IVA_RATE = 21;
export const IRPF_RATES = [15, 7] as const;
export const IVA_EXEMPTION_NOTE =
  "Factura exenta de IVA según el artículo 20.Uno.3º de la Ley 37/1992 del IVA "
  + "(servicios de asistencia sanitaria prestados por profesional colegiado).";

/** Fecha local en formato YYYY-MM-DD (sin desfase de zona horaria). */
function localDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Redondeo a 2 decimales evitando errores de coma flotante. */
function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Siguiente número de factura de una serie+año: máximo existente + 1.
 * Robusto frente a borrados de drafts (no depende del número total de
 * facturas). Facturas previas a PSI-40 sin campo `series` ya llevan el
 * prefijo `F-<año>-` en `invoiceNumber`, así que el filtrado por prefijo
 * las incluye sin necesidad de mirar el campo `series`.
 */
export function nextInvoiceNumber(
  invoices: Invoice[],
  series: string = DEFAULT_SERIES,
  year: number = new Date().getFullYear(),
): string {
  const prefix = `${series}${year}-`;
  const maxNum = invoices
    .filter(i => i.invoiceNumber.startsWith(prefix))
    .reduce((max, i) => {
      const parts = i.invoiceNumber.split("-");
      const n = parseInt(parts[parts.length - 1], 10);
      return isNaN(n) ? max : Math.max(max, n);
    }, 0);
  return `${prefix}${String(maxNum + 1).padStart(3, "0")}`;
}

export interface InvoiceTotals {
  subtotal: number;
  taxAmount: number;
  withholdingAmount: number;
  total: number;
}

/** total = subtotal + taxAmount - withholdingAmount (redondeo a 2 decimales). */
export function computeInvoiceTotals(
  items: InvoiceItem[],
  opts?: { taxRate?: number; withholdingRate?: number },
): InvoiceTotals {
  const subtotal = round2(items.reduce((sum, it) => sum + it.quantity * it.price, 0));
  const taxRate = opts?.taxRate ?? 0;
  const withholdingRate = opts?.withholdingRate ?? 0;
  const taxAmount = round2(subtotal * (taxRate / 100));
  const withholdingAmount = round2(subtotal * (withholdingRate / 100));
  const total = round2(subtotal + taxAmount - withholdingAmount);
  return { subtotal, taxAmount, withholdingAmount, total };
}

/**
 * Nota legal a imprimir en la factura. Se decide a partir de `taxRate` (dato
 * numérico, nunca ambiguo) en vez de fiarse de que `legalNote` esté vacío:
 * tras un roundtrip de sync, `mappers.ts` convierte `"" -> null -> undefined`,
 * así que un `legalNote: ""` (factura CON IVA, sin mención de exención) se
 * volvería indistinguible de "sin dato" y caería en el fallback de exención,
 * imprimiendo IVA y exención de IVA a la vez. Con IVA aplicado (taxRate > 0)
 * nunca se muestra la mención de exención, tenga o no `legalNote` explícito.
 */
export function resolveLegalNote(invoice: Pick<Invoice, "legalNote" | "taxRate">): string {
  if (invoice.legalNote) return invoice.legalNote;
  return invoice.taxRate === 0 ? IVA_EXEMPTION_NOTE : "";
}

/** Emitida: cualquier estado distinto de borrador. */
export function isIssued(inv: Invoice): boolean {
  return inv.status !== "draft";
}

/** Solo los borradores son editables/borrables. */
export function isEditable(inv: Invoice): boolean {
  return inv.status === "draft";
}

/** La original queda marcada al ser sustituida por una rectificativa. */
export function isRectified(inv: Invoice): boolean {
  return !!inv.rectifiedBy;
}

/** Excluye de los totales/agregados los borradores y las originales rectificadas. */
export function isCountableForTotals(inv: Invoice): boolean {
  return !isEditable(inv) && !isRectified(inv);
}

/**
 * Draft -> emitida: asigna número correlativo de la serie del draft
 * (por defecto `F-`) y fija la fecha de emisión de hoy.
 */
export function issueInvoice(
  draft: Invoice,
  invoices: Invoice[],
  opts?: { year?: number },
): Invoice {
  const series = draft.series || DEFAULT_SERIES;
  const year = opts?.year ?? new Date().getFullYear();
  return {
    ...draft,
    series,
    invoiceNumber: nextInvoiceNumber(invoices, series, year),
    issueDate: localDate(),
    status: draft.status === "draft" ? "unpaid" : draft.status,
  };
}

/**
 * Rectificativa por sustitución (ADR-12): la nueva factura (serie `R-`)
 * lleva los importes completos y correctos; la original queda enlazada y
 * excluida de totales vía `rectifiedBy`. Rectificar una rectificativa
 * encadena (nueva `R-` con `rectifies` apuntando a la anterior), no bifurca.
 */
export function buildRectificativa(
  original: Invoice,
  correction: { items: InvoiceItem[]; reason: string; taxRate?: number; withholdingRate?: number },
  invoices: Invoice[],
  opts?: { year?: number },
): { rectificativa: Invoice; updatedOriginal: Invoice } {
  const year = opts?.year ?? new Date().getFullYear();
  const totals = computeInvoiceTotals(correction.items, {
    taxRate: correction.taxRate,
    withholdingRate: correction.withholdingRate,
  });
  const rectificativa: Invoice = {
    id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    patientId: original.patientId,
    patientName: original.patientName,
    invoiceNumber: nextInvoiceNumber(invoices, RECTIFICATIVA_SERIES, year),
    issueDate: localDate(),
    dueDate: original.dueDate,
    items: correction.items,
    subtotal: totals.subtotal,
    taxRate: correction.taxRate ?? 0,
    total: totals.total,
    status: "unpaid",
    series: RECTIFICATIVA_SERIES,
    rectifies: original.id,
    rectificationReason: correction.reason,
    legalNote: original.legalNote,
    withholdingRate: correction.withholdingRate,
  };
  const updatedOriginal: Invoice = { ...original, rectifiedBy: rectificativa.id };
  return { rectificativa, updatedOriginal };
}
