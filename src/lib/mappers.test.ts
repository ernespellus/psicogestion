/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import { patientToRow, rowToPatient, appointmentToRow, rowToAppointment, invoiceToRow, rowToInvoice } from "./mappers";
import { Patient, Appointment, Invoice } from "../types";

describe("mappers patients", () => {
  it("roundtrip camelCase ↔ snake_case incluyendo consentimientos", () => {
    const p: Patient = {
      id: "p1",
      name: "Sofía",
      email: "s@x.com",
      phone: "+34 600",
      dateOfBirth: "1994-04-12",
      gender: "Femenino",
      createdAt: "2026-01-01T00:00:00.000Z",
      status: "active",
      dni: "48392019A",
      adherence: "Alta",
      customFields: { motivo: "ansiedad" },
      notificationConsent: true,
      notificationConsentDate: "2026-02-01T00:00:00.000Z",
      aiProcessingConsent: true,
      aiProcessingConsentDate: "2026-03-01T00:00:00.000Z",
    };
    const row = patientToRow(p);
    expect(row.ai_processing_consent).toBe(true);
    expect(row.notification_consent).toBe(true);
    const back = rowToPatient({ ...row, created_at: p.createdAt });
    expect(back.name).toBe("Sofía");
    expect(back.aiProcessingConsent).toBe(true);
    expect(back.aiProcessingConsentDate).toBe("2026-03-01T00:00:00.000Z");
    expect(back.customFields.motivo).toBe("ansiedad");
  });

  it("aplica valores por defecto seguros para consentimiento ausente", () => {
    const back = rowToPatient({ id: "p2", name: "X", status: "active" });
    expect(back.aiProcessingConsent).toBe(false);
    expect(back.notificationConsent).toBe(false);
  });
});

describe("mappers appointments", () => {
  it("roundtrip de campos de notificación", () => {
    const a: Appointment = {
      id: "a1",
      patientId: "p1",
      patientName: "Sofía",
      date: "2026-07-01",
      time: "10:00",
      durationMinutes: 60,
      status: "scheduled",
      notificationSent: false,
      patientNotificationEmail: true,
      patientNotificationWhatsApp: false,
    };
    const row = appointmentToRow(a);
    expect(row.notify_email).toBe(true);
    expect(row.notify_whatsapp).toBe(false);
    const back = rowToAppointment(row);
    expect(back.patientNotificationEmail).toBe(true);
    expect(back.patientNotificationWhatsApp).toBe(false);
    expect(back.time).toBe("10:00");
  });
});

describe("mappers invoices", () => {
  it("roundtrip camelCase ↔ snake_case incluyendo campos legales de PSI-40", () => {
    const inv: Invoice = {
      id: "inv1",
      patientId: "p1",
      patientName: "Sofía",
      invoiceNumber: "F-2026-002",
      issueDate: "2026-07-13",
      dueDate: "2026-07-27",
      items: [{ description: "Sesión", quantity: 1, price: 60 }],
      subtotal: 60,
      taxRate: 0,
      total: 51,
      status: "unpaid",
      series: "F-",
      rectifies: "inv0",
      rectifiedBy: "inv2",
      rectificationReason: "Error en el importe",
      legalNote: "Factura exenta de IVA según el artículo 20.Uno.3º de la Ley 37/1992 del IVA.",
      withholdingRate: 15,
    };
    const row = invoiceToRow(inv);
    expect(row.series).toBe("F-");
    expect(row.rectifies).toBe("inv0");
    expect(row.rectified_by).toBe("inv2");
    expect(row.rectification_reason).toBe("Error en el importe");
    expect(row.legal_note).toBe(inv.legalNote);
    expect(row.withholding_rate).toBe(15);

    const back = rowToInvoice(row);
    expect(back.series).toBe("F-");
    expect(back.rectifies).toBe("inv0");
    expect(back.rectifiedBy).toBe("inv2");
    expect(back.rectificationReason).toBe("Error en el importe");
    expect(back.legalNote).toBe(inv.legalNote);
    expect(back.withholdingRate).toBe(15);
  });

  it("campos nuevos ausentes se mapean a undefined (facturas previas a PSI-40)", () => {
    const back = rowToInvoice({
      id: "inv-old",
      patient_id: "p1",
      patient_name: "Sofía",
      invoice_number: "F-2025-010",
      issue_date: "2025-01-01",
      status: "paid",
    });
    expect(back.series).toBeUndefined();
    expect(back.rectifies).toBeUndefined();
    expect(back.rectifiedBy).toBeUndefined();
    expect(back.rectificationReason).toBeUndefined();
    expect(back.legalNote).toBeUndefined();
    expect(back.withholdingRate).toBeUndefined();
  });
});
