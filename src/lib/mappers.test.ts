/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import { patientToRow, rowToPatient, appointmentToRow, rowToAppointment, invoiceToRow, rowToInvoice, portalTokenToRow, rowToPortalToken } from "./mappers";
import { Patient, Appointment, Invoice, PortalToken } from "../types";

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

  it("roundtrip de initialInterview (anamnesis estructurada)", () => {
    const p: Patient = {
      id: "p3",
      name: "Iris",
      email: "",
      phone: "",
      dateOfBirth: "",
      gender: "",
      createdAt: "2026-07-01T00:00:00.000Z",
      status: "active",
      customFields: {},
      initialInterview: {
        templateId: "anamnesis_adulto",
        knowledgeVersion: "2026-07-18-abc123def456",
        startedDate: "2026-07-18T10:00:00.000Z",
        answers: [
          { itemId: "demanda_paciente", value: "ansiedad laboral", status: "answered", answeredDate: "2026-07-18T10:05:00.000Z" },
          { itemId: "riesgo_ideacion", value: 0, notes: "niega ideación", status: "answered", answeredDate: "2026-07-18T10:10:00.000Z" },
        ],
      },
    };
    const row = patientToRow(p);
    expect(row.initial_interview).toEqual(p.initialInterview);
    const back = rowToPatient({ ...row, created_at: p.createdAt });
    expect(back.initialInterview?.templateId).toBe("anamnesis_adulto");
    expect(back.initialInterview?.answers).toHaveLength(2);
    expect(back.initialInterview?.answers[1].value).toBe(0);

    const sinEntrevista = rowToPatient({ id: "p4", name: "Y", status: "active" });
    expect(sinEntrevista.initialInterview).toBeUndefined();
    expect(patientToRow(sinEntrevista).initial_interview).toBeNull();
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

describe("mappers portal tokens (PSI-25)", () => {
  it("roundtrip camelCase ↔ snake_case", () => {
    const t: PortalToken = {
      id: "tok1",
      token: "abc123secret",
      patientId: "p1",
      appointmentId: "a1",
      purpose: "appointment_confirm",
      expiresAt: "2026-07-15T12:00:00.000Z",
      usedAt: "2026-07-14T10:00:00.000Z",
      action: "confirm",
      createdAt: "2026-07-14T09:00:00.000Z",
    };
    const row = portalTokenToRow(t);
    expect(row.patient_id).toBe("p1");
    expect(row.appointment_id).toBe("a1");
    expect(row.expires_at).toBe(t.expiresAt);
    expect(row.used_at).toBe(t.usedAt);
    expect(row.action).toBe("confirm");

    const back = rowToPortalToken({ ...row, created_at: t.createdAt });
    expect(back.patientId).toBe("p1");
    expect(back.appointmentId).toBe("a1");
    expect(back.purpose).toBe("appointment_confirm");
    expect(back.usedAt).toBe(t.usedAt);
    expect(back.action).toBe("confirm");
  });

  it("campos opcionales ausentes se mapean a undefined", () => {
    const back = rowToPortalToken({
      id: "tok2", token: "xyz", patient_id: "p2",
      purpose: "appointment_confirm",
      expires_at: "2026-07-20T00:00:00.000Z",
    });
    expect(back.appointmentId).toBeUndefined();
    expect(back.usedAt).toBeUndefined();
    expect(back.action).toBeUndefined();
    expect(back.meta).toBeUndefined();
  });
});

describe("mappers portal tokens meta (PSI-26)", () => {
  it("roundtrip de meta (instrumento, evaluationId, resultado, redFlagAnswers)", () => {
    const t: PortalToken = {
      id: "tok3",
      token: "assess-secret",
      patientId: "p1",
      purpose: "assessment",
      expiresAt: "2026-07-28T00:00:00.000Z",
      createdAt: "2026-07-14T09:00:00.000Z",
      meta: {
        instrument: "PHQ-9",
        evaluationId: "eval-1",
        result: { instrument: "PHQ-9", rawScore: 12, maxScore: 27, severity: "Moderada" },
        redFlagAnswers: { phq9_item9: 0 },
        submittedAt: "2026-07-15T10:00:00.000Z",
      },
    };
    const row = portalTokenToRow(t);
    expect(row.meta).toEqual(t.meta);

    const back = rowToPortalToken({ ...row, created_at: t.createdAt });
    expect(back.purpose).toBe("assessment");
    expect(back.meta).toEqual(t.meta);
  });

  it("tokens antiguos sin meta (PSI-25, appointment_confirm) siguen funcionando", () => {
    const back = rowToPortalToken({
      id: "tok-old", token: "x", patient_id: "p2",
      purpose: "appointment_confirm",
      expires_at: "2026-07-20T00:00:00.000Z",
      meta: null,
    });
    expect(back.meta).toBeUndefined();
  });
});
