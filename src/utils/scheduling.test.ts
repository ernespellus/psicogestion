/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import { findAppointmentConflict, conflictMessage, analyzePatientTendencies, calculateAdherence, findPullForwardCandidates } from "./scheduling";
import { Appointment } from "../types";

const base: Appointment = {
  id: "a1",
  patientId: "p1",
  patientName: "Sofía",
  date: "2026-07-01",
  time: "10:00",
  durationMinutes: 60,
  status: "scheduled",
  notificationSent: false,
  patientNotificationEmail: false,
  patientNotificationWhatsApp: false,
};

describe("findAppointmentConflict", () => {
  it("detecta solapamiento parcial", () => {
    const conflict = findAppointmentConflict(
      { date: "2026-07-01", time: "10:30", durationMinutes: 60 },
      [base],
    );
    expect(conflict?.id).toBe("a1");
  });

  it("no marca conflicto si las citas están pegadas (fin == inicio)", () => {
    const conflict = findAppointmentConflict(
      { date: "2026-07-01", time: "11:00", durationMinutes: 30 },
      [base],
    );
    expect(conflict).toBeNull();
  });

  it("ignora citas en otro día", () => {
    const conflict = findAppointmentConflict(
      { date: "2026-07-02", time: "10:00", durationMinutes: 60 },
      [base],
    );
    expect(conflict).toBeNull();
  });

  it("ignora citas canceladas o realizadas", () => {
    const canceled: Appointment = { ...base, status: "canceled" };
    const completed: Appointment = { ...base, id: "a2", status: "completed" };
    const conflict = findAppointmentConflict(
      { date: "2026-07-01", time: "10:00", durationMinutes: 60 },
      [canceled, completed],
    );
    expect(conflict).toBeNull();
  });

  it("excluye la propia cita por id (edición)", () => {
    const conflict = findAppointmentConflict(
      { id: "a1", date: "2026-07-01", time: "10:00", durationMinutes: 60 },
      [base],
    );
    expect(conflict).toBeNull();
  });

  it("devuelve null con datos incompletos", () => {
    expect(findAppointmentConflict({ date: "", time: "10:00", durationMinutes: 60 }, [base])).toBeNull();
    expect(findAppointmentConflict({ date: "2026-07-01", time: "99:99", durationMinutes: 60 }, [base])).toBeNull();
  });
});

describe("conflictMessage", () => {
  it("incluye nombre y rango horario calculado", () => {
    const msg = conflictMessage(base);
    expect(msg).toContain("Sofía");
    expect(msg).toContain("10:00");
    expect(msg).toContain("11:00");
  });
});

describe("analyzePatientTendencies", () => {
  const completed = (id: string, date: string, time: string): Appointment => ({
    ...base, id, date, time, status: "completed",
  });

  it("devuelve null si hay menos de 2 citas realizadas", () => {
    expect(analyzePatientTendencies("p1", [completed("a1", "2026-06-01", "10:00")])).toBeNull();
  });

  it("solo considera citas realizadas del paciente", () => {
    const apps: Appointment[] = [
      { ...base, id: "x", patientId: "p1", status: "scheduled", date: "2026-06-01", time: "10:00" },
      { ...base, id: "y", patientId: "p1", status: "scheduled", date: "2026-06-08", time: "10:00" },
    ];
    expect(analyzePatientTendencies("p1", apps)).toBeNull();
  });

  it("calcula hora frecuente, intervalo semanal y proyecta a futuro", () => {
    const apps = [
      completed("a1", "2026-06-01", "10:00"),
      completed("a2", "2026-06-08", "10:00"),
      completed("a3", "2026-06-15", "18:00"),
    ];
    const today = new Date("2026-06-16T08:00:00");
    const t = analyzePatientTendencies("p1", apps, today)!;
    expect(t).not.toBeNull();
    expect(t.suggestedTime).toBe("10:00");      // 10:00 aparece 2 veces
    expect(t.intervalDays).toBe(7);
    expect(t.intervalLabel).toBe("Semanal");
    expect(t.suggestedDate >= new Date("2026-06-16T00:00:00")).toBe(true); // nunca en el pasado
  });

  it("avanza la proyección si la última cita queda lejos en el pasado", () => {
    const apps = [
      completed("a1", "2026-01-01", "09:00"),
      completed("a2", "2026-01-15", "09:00"),
    ];
    const today = new Date("2026-06-16T08:00:00");
    const t = analyzePatientTendencies("p1", apps, today)!;
    expect(t.intervalLabel).toBe("Quincenal");
    expect(t.suggestedDate >= new Date("2026-06-16T00:00:00")).toBe(true);
  });
});

describe("calculateAdherence", () => {
  const closed = (id: string, status: Appointment["status"]): Appointment => ({
    ...base, id, status,
  });

  it("devuelve null con menos de 2 citas cerradas", () => {
    expect(calculateAdherence("p1", [closed("a1", "completed")])).toBeNull();
    expect(calculateAdherence("p1", [closed("a1", "scheduled"), closed("a2", "canceled")])).toBeNull();
  });

  it("Alta con asistencia >= 85%", () => {
    const apps = [closed("a1", "completed"), closed("a2", "completed"), closed("a3", "completed")];
    expect(calculateAdherence("p1", apps)).toBe("Alta");
  });

  it("Media entre 60% y 85%", () => {
    const apps = [closed("a1", "completed"), closed("a2", "completed"), closed("a3", "no_show")];
    expect(calculateAdherence("p1", apps)).toBe("Media");
  });

  it("Baja por debajo del 60%", () => {
    const apps = [closed("a1", "completed"), closed("a2", "no_show"), closed("a3", "no_show")];
    expect(calculateAdherence("p1", apps)).toBe("Baja");
  });

  it("ignora citas de otros pacientes y las canceladas", () => {
    const apps = [
      closed("a1", "completed"), closed("a2", "no_show"),
      { ...closed("a3", "no_show"), patientId: "p2" },
      closed("a4", "canceled"),
    ];
    expect(calculateAdherence("p1", apps)).toBe("Baja"); // 1 de 2 cerradas (50%) → Baja
  });
});

describe("findPullForwardCandidates", () => {
  const today = new Date("2026-07-01T08:00:00");
  const freed: Appointment = { ...base, id: "freed", patientId: "p1", date: "2026-07-03", time: "10:00", status: "canceled" };

  const scheduled = (id: string, patientId: string, date: string, time: string): Appointment => ({
    ...base, id, patientId, date, time, status: "scheduled",
  });

  it("propone citas posteriores de otros pacientes en franja similar (±60 min)", () => {
    const apps = [
      scheduled("c1", "p2", "2026-07-10", "10:30"), // encaja
      scheduled("c2", "p3", "2026-07-08", "16:00"), // franja lejana
    ];
    const result = findPullForwardCandidates(freed, apps, today);
    expect(result.map(a => a.id)).toEqual(["c1"]);
  });

  it("solo devuelve la cita futura más próxima por paciente y máximo 3", () => {
    const apps = [
      scheduled("c1", "p2", "2026-07-17", "10:00"),
      scheduled("c2", "p2", "2026-07-10", "10:00"), // más próxima de p2
      scheduled("c3", "p3", "2026-07-08", "09:30"),
      scheduled("c4", "p4", "2026-07-09", "10:15"),
      scheduled("c5", "p5", "2026-07-11", "10:00"),
    ];
    const result = findPullForwardCandidates(freed, apps, today);
    expect(result).toHaveLength(3);
    expect(result.map(a => a.id)).toEqual(["c3", "c4", "c2"]);
  });

  it("excluye al propio paciente cancelado y citas no programadas", () => {
    const apps = [
      scheduled("c1", "p1", "2026-07-10", "10:00"),                          // mismo paciente
      { ...scheduled("c2", "p2", "2026-07-10", "10:00"), status: "completed" as const },
      scheduled("c3", "p3", "2026-07-02", "10:00"),                          // anterior al hueco
    ];
    expect(findPullForwardCandidates(freed, apps, today)).toEqual([]);
  });

  it("no propone nada si el hueco liberado ya pasó", () => {
    const pastFreed = { ...freed, date: "2026-06-20" };
    const apps = [scheduled("c1", "p2", "2026-07-10", "10:00")];
    expect(findPullForwardCandidates(pastFreed, apps, today)).toEqual([]);
  });
});
