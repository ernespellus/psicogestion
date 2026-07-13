/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import {
  nextInvoiceNumber,
  computeInvoiceTotals,
  isIssued,
  isEditable,
  isRectified,
  isCountableForTotals,
  issueInvoice,
  buildRectificativa,
  resolveLegalNote,
  DEFAULT_SERIES,
  RECTIFICATIVA_SERIES,
  IVA_EXEMPTION_NOTE,
} from "./invoicing";
import { Invoice, InvoiceItem } from "../types";

const YEAR = new Date().getFullYear();

const makeInvoice = (num: string, overrides: Partial<Invoice> = {}): Invoice => ({
  id: `inv-${num}`,
  patientId: "p1",
  patientName: "Paciente Test",
  invoiceNumber: num,
  issueDate: `${YEAR}-01-01`,
  dueDate: `${YEAR}-01-15`,
  items: [{ description: "Sesión", quantity: 1, price: 60 }],
  subtotal: 60,
  taxRate: 0,
  total: 60,
  status: "unpaid",
  ...overrides,
});

describe("nextInvoiceNumber", () => {
  it("devuelve F-<año>-001 sin facturas previas", () => {
    expect(nextInvoiceNumber([])).toBe(`F-${YEAR}-001`);
  });

  it("sin huecos: usa el máximo de la serie+año + 1, robusto frente a borrados", () => {
    const invoices = [makeInvoice(`F-${YEAR}-001`), makeInvoice(`F-${YEAR}-005`)];
    expect(nextInvoiceNumber(invoices)).toBe(`F-${YEAR}-006`);
  });

  it("series separadas: F- y R- llevan correlativos independientes", () => {
    const invoices = [
      makeInvoice(`F-${YEAR}-001`),
      makeInvoice(`F-${YEAR}-002`),
      makeInvoice(`R-${YEAR}-001`, { series: RECTIFICATIVA_SERIES }),
    ];
    expect(nextInvoiceNumber(invoices, DEFAULT_SERIES)).toBe(`F-${YEAR}-003`);
    expect(nextInvoiceNumber(invoices, RECTIFICATIVA_SERIES)).toBe(`R-${YEAR}-002`);
  });

  it("cambio de año: reinicia el correlativo de la serie", () => {
    const invoices = [makeInvoice(`F-${YEAR - 1}-099`)];
    expect(nextInvoiceNumber(invoices, DEFAULT_SERIES, YEAR)).toBe(`F-${YEAR}-001`);
  });

  it("facturas antiguas sin campo series se tratan como F- (prefijo ya lo cumplen)", () => {
    const invoices: Invoice[] = [makeInvoice(`F-${YEAR}-003`, { series: undefined })];
    expect(nextInvoiceNumber(invoices)).toBe(`F-${YEAR}-004`);
  });
});

describe("computeInvoiceTotals", () => {
  const items: InvoiceItem[] = [{ description: "Sesión", quantity: 2, price: 60 }];

  it("exención de IVA: subtotal = total, sin impuesto", () => {
    const totals = computeInvoiceTotals(items);
    expect(totals.subtotal).toBe(120);
    expect(totals.taxAmount).toBe(0);
    expect(totals.withholdingAmount).toBe(0);
    expect(totals.total).toBe(120);
  });

  it("aplica IVA estándar cuando se activa explícitamente", () => {
    const totals = computeInvoiceTotals(items, { taxRate: 21 });
    expect(totals.subtotal).toBe(120);
    expect(totals.taxAmount).toBe(25.2);
    expect(totals.total).toBe(145.2);
  });

  it("aplica retención IRPF 15% (profesional/empresa)", () => {
    const totals = computeInvoiceTotals(items, { withholdingRate: 15 });
    expect(totals.withholdingAmount).toBe(18);
    expect(totals.total).toBe(102);
  });

  it("aplica retención IRPF 7% (reducida)", () => {
    const totals = computeInvoiceTotals(items, { withholdingRate: 7 });
    expect(totals.withholdingAmount).toBe(8.4);
    expect(totals.total).toBe(111.6);
  });

  it("combina IVA y retención IRPF", () => {
    const totals = computeInvoiceTotals(items, { taxRate: 21, withholdingRate: 15 });
    expect(totals.total).toBe(127.2);
  });
});

describe("guardas de estado", () => {
  it("isIssued / isEditable distinguen draft de emitida", () => {
    const draft = makeInvoice("", { status: "draft" });
    const issued = makeInvoice(`F-${YEAR}-001`);
    expect(isIssued(draft)).toBe(false);
    expect(isEditable(draft)).toBe(true);
    expect(isIssued(issued)).toBe(true);
    expect(isEditable(issued)).toBe(false);
  });

  it("isRectified refleja rectifiedBy", () => {
    const original = makeInvoice(`F-${YEAR}-001`);
    expect(isRectified(original)).toBe(false);
    expect(isRectified({ ...original, rectifiedBy: "inv-r1" })).toBe(true);
  });

  it("isCountableForTotals excluye drafts y originales rectificadas", () => {
    const draft = makeInvoice("", { status: "draft" });
    const rectified = makeInvoice(`F-${YEAR}-001`, { rectifiedBy: "inv-r1" });
    const normal = makeInvoice(`F-${YEAR}-002`);
    expect(isCountableForTotals(draft)).toBe(false);
    expect(isCountableForTotals(rectified)).toBe(false);
    expect(isCountableForTotals(normal)).toBe(true);
  });
});

describe("issueInvoice", () => {
  it("asigna número correlativo de la serie del draft y fija issueDate", () => {
    const invoices = [makeInvoice(`F-${YEAR}-001`)];
    const draft = makeInvoice("", { id: "draft-1", status: "draft" });
    const issued = issueInvoice(draft, invoices);
    expect(issued.invoiceNumber).toBe(`F-${YEAR}-002`);
    expect(issued.status).toBe("unpaid");
    expect(issued.issueDate).toBeTruthy();
  });
});

describe("buildRectificativa", () => {
  it("enlaza rectifies/rectifiedBy y exige motivo, con serie R-", () => {
    const original = makeInvoice(`F-${YEAR}-001`, { legalNote: IVA_EXEMPTION_NOTE });
    const invoices = [original];
    const { rectificativa, updatedOriginal } = buildRectificativa(
      original,
      { items: [{ description: "Sesión corregida", quantity: 1, price: 50 }], reason: "Importe erróneo" },
      invoices,
    );
    expect(rectificativa.series).toBe(RECTIFICATIVA_SERIES);
    expect(rectificativa.invoiceNumber).toBe(`R-${YEAR}-001`);
    expect(rectificativa.rectifies).toBe(original.id);
    expect(rectificativa.rectificationReason).toBe("Importe erróneo");
    expect(rectificativa.total).toBe(50);
    expect(updatedOriginal.rectifiedBy).toBe(rectificativa.id);
    expect(isCountableForTotals(updatedOriginal)).toBe(false);
  });

  it("rectificar una rectificativa encadena (no bifurca): nueva R- con rectifies = la anterior", () => {
    const original = makeInvoice(`F-${YEAR}-001`);
    const firstCorrection = buildRectificativa(
      original,
      { items: [{ description: "v2", quantity: 1, price: 50 }], reason: "Primer error" },
      [original],
    );
    const allInvoices = [firstCorrection.updatedOriginal, firstCorrection.rectificativa];
    const secondCorrection = buildRectificativa(
      firstCorrection.rectificativa,
      { items: [{ description: "v3", quantity: 1, price: 45 }], reason: "Segundo error" },
      allInvoices,
    );
    expect(secondCorrection.rectificativa.rectifies).toBe(firstCorrection.rectificativa.id);
    expect(secondCorrection.rectificativa.invoiceNumber).toBe(`R-${YEAR}-002`);
    expect(secondCorrection.updatedOriginal.id).toBe(firstCorrection.rectificativa.id);
    expect(secondCorrection.updatedOriginal.rectifiedBy).toBe(secondCorrection.rectificativa.id);
  });
});

describe("resolveLegalNote", () => {
  it("con IVA aplicado (taxRate > 0) y legalNote vacío, NO muestra la exención (hallazgo revisión PSI-40)", () => {
    // Simula el estado tras un roundtrip de sync: mappers.ts convierte
    // `legalNote: ""` en `null` al guardar y en `undefined` al leer.
    const afterSyncRoundtrip = makeInvoice(`F-${YEAR}-003`, { taxRate: 21, legalNote: undefined });
    expect(resolveLegalNote(afterSyncRoundtrip)).toBe("");
  });

  it("con IVA aplicado y legalNote explícito, respeta el legalNote explícito", () => {
    const inv = makeInvoice(`F-${YEAR}-004`, { taxRate: 21, legalNote: "Nota personalizada" });
    expect(resolveLegalNote(inv)).toBe("Nota personalizada");
  });

  it("sin IVA (taxRate = 0) y sin legalNote explícito, cae al fallback de exención sanitaria", () => {
    const inv = makeInvoice(`F-${YEAR}-005`, { taxRate: 0, legalNote: undefined });
    expect(resolveLegalNote(inv)).toBe(IVA_EXEMPTION_NOTE);
  });

  it("sin IVA y con legalNote explícito (p. ej. tras roundtrip normal), respeta el legalNote", () => {
    const inv = makeInvoice(`F-${YEAR}-006`, { taxRate: 0, legalNote: IVA_EXEMPTION_NOTE });
    expect(resolveLegalNote(inv)).toBe(IVA_EXEMPTION_NOTE);
  });
});
