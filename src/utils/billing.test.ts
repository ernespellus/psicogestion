/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, beforeEach } from "vitest";
import { localDB } from "./localDB";
import { nextInvoiceNumber, markOverdueInvoices, createInvoiceForCompletedAppointment, toISODateLocal } from "./billing";
import { Appointment, Invoice } from "../types";

const YEAR = new Date().getFullYear();

const makeInvoice = (num: string, overrides: Partial<Invoice> = {}): Invoice => ({
  id: `inv-${num}`,
  patientId: "p1",
  patientName: "Paciente Test",
  invoiceNumber: num,
  issueDate: toISODateLocal(),
  dueDate: toISODateLocal(),
  items: [{ description: "Sesión", quantity: 1, price: 60 }],
  subtotal: 60,
  taxRate: 0,
  total: 60,
  status: "unpaid",
  ...overrides,
});

const makeAppointment = (id: string): Appointment => ({
  id,
  patientId: "p1",
  patientName: "Paciente Test",
  date: toISODateLocal(),
  time: "10:00",
  durationMinutes: 60,
  status: "completed",
  notificationSent: true,
  patientNotificationEmail: false,
  patientNotificationWhatsApp: false,
});

describe("nextInvoiceNumber", () => {
  it("devuelve F-<año>-001 sin facturas previas", () => {
    expect(nextInvoiceNumber([])).toBe(`F-${YEAR}-001`);
  });

  it("usa el máximo del año + 1, robusto frente a huecos por borrado", () => {
    const invoices = [makeInvoice(`F-${YEAR}-001`), makeInvoice(`F-${YEAR}-005`)];
    expect(nextInvoiceNumber(invoices)).toBe(`F-${YEAR}-006`);
  });

  it("ignora facturas de años anteriores", () => {
    const invoices = [makeInvoice(`F-${YEAR - 1}-099`)];
    expect(nextInvoiceNumber(invoices)).toBe(`F-${YEAR}-001`);
  });
});

describe("markOverdueInvoices", () => {
  beforeEach(() => localStorage.clear());

  it("marca como overdue las impagadas vencidas y no toca el resto", () => {
    localDB.applyRemote(() => {
      localDB.saveInvoice(makeInvoice(`F-${YEAR}-001`, { id: "old", dueDate: "2020-01-01" }));
      localDB.saveInvoice(makeInvoice(`F-${YEAR}-002`, { id: "paid", dueDate: "2020-01-01", status: "paid" }));
      localDB.saveInvoice(makeInvoice(`F-${YEAR}-003`, { id: "future", dueDate: "2099-01-01" }));
    });
    const result = markOverdueInvoices();
    expect(result.find(i => i.id === "old")?.status).toBe("overdue");
    expect(result.find(i => i.id === "paid")?.status).toBe("paid");
    expect(result.find(i => i.id === "future")?.status).toBe("unpaid");
  });
});

describe("createInvoiceForCompletedAppointment", () => {
  beforeEach(() => localStorage.clear());

  it("genera una factura vinculada a la cita con el precio por defecto", () => {
    const inv = createInvoiceForCompletedAppointment(makeAppointment("app-x"));
    expect(inv).not.toBeNull();
    expect(inv!.appointmentId).toBe("app-x");
    expect(inv!.total).toBe(60);
    expect(inv!.status).toBe("unpaid");
    expect(localDB.getInvoices().some(i => i.id === inv!.id)).toBe(true);
  });

  it("es idempotente: no crea una segunda factura para la misma cita", () => {
    const app = makeAppointment("app-y");
    const first = createInvoiceForCompletedAppointment(app);
    const second = createInvoiceForCompletedAppointment(app);
    expect(first).not.toBeNull();
    expect(second).toBeNull();
    expect(localDB.getInvoices().filter(i => i.appointmentId === "app-y")).toHaveLength(1);
  });
});
