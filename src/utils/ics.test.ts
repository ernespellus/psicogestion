/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import { buildAppointmentICS } from "./ics";
import { Appointment } from "../types";

const app: Appointment = {
  id: "app-1",
  patientId: "p1",
  patientName: "Sofía Martínez",
  date: "2026-07-03",
  time: "10:00",
  durationMinutes: 50,
  status: "scheduled",
  notificationSent: false,
  patientNotificationEmail: true,
  patientNotificationWhatsApp: true,
};

describe("buildAppointmentICS", () => {
  it("genera un VEVENT válido con inicio y fin según la duración", () => {
    const ics = buildAppointmentICS(app, "Clínica Test");
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("UID:app-1@psicogestion");
    expect(ics).toContain("DTSTART:20260703T100000");
    expect(ics).toContain("DTEND:20260703T105000"); // 10:00 + 50 min
    expect(ics).toContain("END:VCALENDAR");
  });

  it("incluye el nombre de la clínica y escapa caracteres especiales", () => {
    const ics = buildAppointmentICS(app, "Centro; A, B");
    expect(ics).toContain("SUMMARY:Sesión — Centro\\; A\\, B");
  });

  it("usa un nombre de clínica por defecto si no se indica", () => {
    const ics = buildAppointmentICS(app);
    expect(ics).toContain("Consulta de Psicología");
  });

  it("cruza la hora correctamente cuando la sesión termina en otra hora", () => {
    const ics = buildAppointmentICS({ ...app, time: "19:30", durationMinutes: 90 });
    expect(ics).toContain("DTSTART:20260703T193000");
    expect(ics).toContain("DTEND:20260703T210000");
  });
});
