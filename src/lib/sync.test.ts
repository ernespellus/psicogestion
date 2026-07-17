/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Test unit de la materialización cliente de resultados de escalas
// autoadministradas (PSI-26, ver `materializeAssessmentResults` en `sync.ts`).
// No requiere Supabase: opera directamente sobre `localDB` (localStorage),
// igual que `localDB.test.ts`.

import { describe, it, expect, beforeEach } from "vitest";
import { localDB } from "../utils/localDB";
import { materializeAssessmentResults } from "./sync";
import { Patient, PortalToken } from "../types";

const makePatient = (id: string, pastEvaluations: Patient["pastEvaluations"] = []): Patient => ({
  id,
  name: `Paciente ${id}`,
  email: "",
  phone: "",
  dateOfBirth: "",
  gender: "",
  createdAt: new Date().toISOString(),
  status: "active",
  customFields: {},
  pastEvaluations,
});

const makeAssessmentToken = (overrides: Partial<PortalToken> = {}): PortalToken => ({
  id: "tok-assess-1",
  token: "",
  patientId: "p1",
  purpose: "assessment",
  expiresAt: "2026-07-28T00:00:00.000Z",
  usedAt: "2026-07-15T10:00:00.000Z",
  createdAt: "2026-07-14T09:00:00.000Z",
  meta: {
    instrument: "PHQ-9",
    evaluationId: "eval-1",
    result: { instrument: "PHQ-9", rawScore: 12, maxScore: 27, severity: "Moderada" },
    redFlagAnswers: { phq9_item9: 0 },
    submittedAt: "2026-07-15T10:00:00.000Z",
  },
  ...overrides,
});

describe("materializeAssessmentResults (PSI-26)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("token usado con meta.result → la PastEvaluation pendiente pasa a 'pasado' con results", () => {
    localDB.savePatient(makePatient("p1", [
      { id: "eval-1", patientId: "p1", date: "2026-07-14", tests: "PHQ-9", status: "pendiente" },
    ]));
    localDB.savePortalToken(makeAssessmentToken());

    materializeAssessmentResults();

    const patient = localDB.getPatients().find(p => p.id === "p1")!;
    const ev = patient.pastEvaluations!.find(e => e.id === "eval-1")!;
    expect(ev.status).toBe("pasado");
    expect(ev.results).toEqual([{ instrument: "PHQ-9", rawScore: 12, maxScore: 27, severity: "Moderada" }]);
  });

  it("segunda llamada es no-op: no genera una segunda mutación", () => {
    localDB.savePatient(makePatient("p1", [
      { id: "eval-1", patientId: "p1", date: "2026-07-14", tests: "PHQ-9", status: "pendiente" },
    ]));
    localDB.savePortalToken(makeAssessmentToken());

    materializeAssessmentResults();
    const outboxAfterFirst = localDB.getOutbox().filter(o => o.table === "patients" && o.id === "p1").length;

    materializeAssessmentResults();
    const outboxAfterSecond = localDB.getOutbox().filter(o => o.table === "patients" && o.id === "p1").length;

    expect(outboxAfterFirst).toBeGreaterThan(0);
    expect(outboxAfterSecond).toBe(outboxAfterFirst); // sin duplicar: dedupe por tabla+id del outbox
    expect(localDB.getMaterializedAssessmentIds()).toContain("tok-assess-1");
  });

  it("token de otro purpose (appointment_confirm) se ignora", () => {
    localDB.savePatient(makePatient("p1", [
      { id: "eval-1", patientId: "p1", date: "2026-07-14", tests: "PHQ-9", status: "pendiente" },
    ]));
    localDB.savePortalToken(makeAssessmentToken({ purpose: "appointment_confirm" }));

    materializeAssessmentResults();

    const patient = localDB.getPatients().find(p => p.id === "p1")!;
    expect(patient.pastEvaluations![0].status).toBe("pendiente");
  });

  it("token sin usar (usedAt ausente) se ignora", () => {
    localDB.savePatient(makePatient("p1", [
      { id: "eval-1", patientId: "p1", date: "2026-07-14", tests: "PHQ-9", status: "pendiente" },
    ]));
    localDB.savePortalToken(makeAssessmentToken({ usedAt: undefined }));

    materializeAssessmentResults();

    const patient = localDB.getPatients().find(p => p.id === "p1")!;
    expect(patient.pastEvaluations![0].status).toBe("pendiente");
  });

  it("evaluación ya 'pasado' no se sobrescribe (idempotente)", () => {
    localDB.savePatient(makePatient("p1", [
      { id: "eval-1", patientId: "p1", date: "2026-07-14", tests: "PHQ-9", status: "pasado", results: [{ instrument: "PHQ-9", rawScore: 3, severity: "Mínima" }] },
    ]));
    localDB.savePortalToken(makeAssessmentToken());

    materializeAssessmentResults();

    const patient = localDB.getPatients().find(p => p.id === "p1")!;
    expect(patient.pastEvaluations![0].results).toEqual([{ instrument: "PHQ-9", rawScore: 3, severity: "Mínima" }]);
    // El token igualmente se marca materializado para no reprocesarlo.
    expect(localDB.getMaterializedAssessmentIds()).toContain("tok-assess-1");
  });
});
