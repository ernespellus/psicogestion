/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import { patientToRow, rowToPatient, appointmentToRow, rowToAppointment } from "./mappers";
import { Patient, Appointment } from "../types";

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
