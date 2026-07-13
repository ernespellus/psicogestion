/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import { buildBriefing } from "./briefing";
import { Patient, SessionNote, Invoice, PastEvaluation, TreatmentObjective } from "../types";

const TODAY = "2026-07-13";

const patient = (overrides: Partial<Patient> = {}): Patient => ({
  id: "p1",
  name: "Ana García",
  email: "",
  phone: "",
  dateOfBirth: "1990-01-01",
  gender: "femenino",
  createdAt: "2026-01-01",
  status: "active",
  customFields: {},
  ...overrides,
});

const note = (id: string, date: string, evolutionScore: number, overrides: Partial<SessionNote> = {}): SessionNote => ({
  id,
  patientId: "p1",
  date,
  durationMinutes: 50,
  title: `Sesión ${date}`,
  encrypted: true,
  content: "ciphertext",
  iv: "iv",
  evolutionScore,
  tags: [],
  ...overrides,
});

const invoice = (id: string, status: Invoice["status"]): Invoice => ({
  id,
  patientId: "p1",
  patientName: "Ana García",
  invoiceNumber: `F-${id}`,
  issueDate: "2026-06-01",
  dueDate: "2026-06-15",
  items: [],
  subtotal: 50,
  taxRate: 0,
  total: 50,
  status,
});

const pendingEv = (id: string, date: string, status: PastEvaluation["status"] = "pendiente"): PastEvaluation => ({
  id,
  patientId: "p1",
  date,
  tests: "PHQ-9",
  status,
});

const objective = (id: string, status: TreatmentObjective["status"]): TreatmentObjective => ({
  id,
  text: `Objetivo ${id}`,
  status,
  createdDate: "2026-01-01",
});

describe("buildBriefing (PSI-29)", () => {
  it("sin datos en ninguna sección, cada sección queda vacía (no null/undefined) y sin avisos", () => {
    const b = buildBriefing({
      patient: patient(),
      notes: [],
      invoices: [],
      decryptedLastNoteContent: null,
      todayISO: TODAY,
    });

    expect(b.lastNote).toBeNull();
    expect(b.evolution).toEqual({ recentScores: [], trend: null, delta: null });
    expect(b.objectives).toEqual({ pending: 0, inProgress: 0, achieved: 0, items: [] });
    expect(b.evaluations).toEqual({ overdue: [], upcoming: [] });
    expect(b.alerts).toEqual({ clinicalDecline: false, unpaidInvoices: [] });
    expect(b.patientId).toBe("p1");
    expect(b.patientName).toBe("Ana García");
  });

  it("última nota: toma la más reciente por fecha y adjunta el contenido ya descifrado recibido como parámetro", () => {
    const notes = [note("n1", "2026-06-01", 6), note("n2", "2026-07-01", 7)];
    const b = buildBriefing({
      patient: patient(),
      notes,
      invoices: [],
      decryptedLastNoteContent: "Texto descifrado de la sesión",
      todayISO: TODAY,
    });

    expect(b.lastNote).toEqual({
      date: "2026-07-01",
      title: "Sesión 2026-07-01",
      durationMinutes: 50,
      evolutionScore: 7,
      summary: "Texto descifrado de la sesión",
    });
  });

  it("última nota aún no descifrada: summary es null (nunca inventa contenido)", () => {
    const notes = [note("n1", "2026-07-01", 7)];
    const b = buildBriefing({
      patient: patient(),
      notes,
      invoices: [],
      decryptedLastNoteContent: null,
      todayISO: TODAY,
    });
    expect(b.lastNote?.summary).toBeNull();
  });

  it("ignora notas de otros pacientes", () => {
    const notes = [note("n1", "2026-07-01", 7, { patientId: "otro" })];
    const b = buildBriefing({ patient: patient(), notes, invoices: [], decryptedLastNoteContent: null, todayISO: TODAY });
    expect(b.lastNote).toBeNull();
  });

  it("tendencia con 1 sola nota: sin trend ni delta (se necesitan al menos 2 puntos)", () => {
    const notes = [note("n1", "2026-07-01", 7)];
    const b = buildBriefing({ patient: patient(), notes, invoices: [], decryptedLastNoteContent: null, todayISO: TODAY });
    expect(b.evolution).toEqual({ recentScores: [7], trend: null, delta: null });
  });

  it("tendencia de mejora con las últimas 3 notas, en orden cronológico ascendente", () => {
    const notes = [
      note("n1", "2026-05-01", 4),
      note("n2", "2026-06-01", 5),
      note("n3", "2026-07-01", 8),
    ];
    const b = buildBriefing({ patient: patient(), notes, invoices: [], decryptedLastNoteContent: null, todayISO: TODAY });
    expect(b.evolution.recentScores).toEqual([4, 5, 8]);
    expect(b.evolution.delta).toBe(4);
    expect(b.evolution.trend).toBe("mejora");
  });

  it("tendencia de empeora cuando el delta es negativo", () => {
    const notes = [note("n1", "2026-06-01", 8), note("n2", "2026-07-01", 5)];
    const b = buildBriefing({ patient: patient(), notes, invoices: [], decryptedLastNoteContent: null, todayISO: TODAY });
    expect(b.evolution.delta).toBe(-3);
    expect(b.evolution.trend).toBe("empeora");
  });

  it("tendencia estable cuando el delta es 0", () => {
    const notes = [note("n1", "2026-06-01", 6), note("n2", "2026-07-01", 6)];
    const b = buildBriefing({ patient: patient(), notes, invoices: [], decryptedLastNoteContent: null, todayISO: TODAY });
    expect(b.evolution.trend).toBe("estable");
  });

  it("solo usa hasta las 3 notas más recientes para la tendencia, ignorando notas más antiguas", () => {
    const notes = [
      note("n1", "2026-01-01", 1),
      note("n2", "2026-02-01", 9),
      note("n3", "2026-06-01", 5),
      note("n4", "2026-07-01", 6),
    ];
    const b = buildBriefing({ patient: patient(), notes, invoices: [], decryptedLastNoteContent: null, todayISO: TODAY });
    expect(b.evolution.recentScores).toEqual([9, 5, 6]);
  });

  it("objetivos del plan: cuenta por estado y expone la lista completa", () => {
    const objectives = [objective("o1", "pendiente"), objective("o2", "en_curso"), objective("o3", "logrado"), objective("o4", "logrado")];
    const b = buildBriefing({
      patient: patient({ treatmentObjectives: objectives }),
      notes: [],
      invoices: [],
      decryptedLastNoteContent: null,
      todayISO: TODAY,
    });
    expect(b.objectives).toEqual({ pending: 1, inProgress: 1, achieved: 2, items: objectives });
  });

  it("evaluaciones: separa vencidas (PSI-19) de próximas, ignorando las ya pasadas", () => {
    const evaluations = [
      pendingEv("vencida", "2026-07-01"),
      pendingEv("futura", "2026-08-01"),
      pendingEv("hecha", "2026-06-01", "pasado"),
    ];
    const b = buildBriefing({
      patient: patient({ pastEvaluations: evaluations }),
      notes: [],
      invoices: [],
      decryptedLastNoteContent: null,
      todayISO: TODAY,
    });
    expect(b.evaluations.overdue.map(e => e.id)).toEqual(["vencida"]);
    expect(b.evaluations.upcoming.map(e => e.id)).toEqual(["futura"]);
  });

  it("alerta de deterioro clínico: caída >= 3 puntos entre las 2 notas más recientes", () => {
    const notes = [note("n1", "2026-06-01", 8), note("n2", "2026-07-01", 5)];
    const b = buildBriefing({ patient: patient(), notes, invoices: [], decryptedLastNoteContent: null, todayISO: TODAY });
    expect(b.alerts.clinicalDecline).toBe(true);
  });

  it("sin alerta de deterioro cuando la caída es menor a 3 puntos", () => {
    const notes = [note("n1", "2026-06-01", 8), note("n2", "2026-07-01", 6)];
    const b = buildBriefing({ patient: patient(), notes, invoices: [], decryptedLastNoteContent: null, todayISO: TODAY });
    expect(b.alerts.clinicalDecline).toBe(false);
  });

  it("sin alerta de deterioro cuando la evolución mejora o se mantiene", () => {
    const notes = [note("n1", "2026-06-01", 4), note("n2", "2026-07-01", 8)];
    const b = buildBriefing({ patient: patient(), notes, invoices: [], decryptedLastNoteContent: null, todayISO: TODAY });
    expect(b.alerts.clinicalDecline).toBe(false);
  });

  it("avisos de factura impagada: incluye unpaid y overdue, ignora paid y facturas de otros pacientes", () => {
    const invoices = [
      invoice("i1", "unpaid"),
      invoice("i2", "overdue"),
      invoice("i3", "paid"),
      { ...invoice("i4", "unpaid"), patientId: "otro" },
    ];
    const b = buildBriefing({ patient: patient(), notes: [], invoices, decryptedLastNoteContent: null, todayISO: TODAY });
    expect(b.alerts.unpaidInvoices.map(i => i.id)).toEqual(["i1", "i2"]);
  });
});
