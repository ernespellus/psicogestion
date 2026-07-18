/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Test unit de la materialización cliente de resultados de escalas
// autoadministradas (PSI-26, ver `materializeAssessmentResults` en `sync.ts`).
// No requiere Supabase: opera directamente sobre `localDB` (localStorage),
// igual que `localDB.test.ts`.

import { describe, it, expect, beforeEach, vi } from "vitest";
import { localDB } from "../utils/localDB";
import { materializeAssessmentResults, syncNow, isPermanentSyncError, humanizeSyncError } from "./sync";
import { Patient, PortalToken, Appointment } from "../types";

// Supabase mockeado para los tests de flushOutbox (PSI-56): el upsert de cada
// tabla devuelve el error configurado en `mockState.errorsByTable`; el resto
// del ciclo (pull/settings) responde vacío sin fallo.
const mockState = vi.hoisted(() => ({
  errorsByTable: {} as Record<string, { code?: string; message?: string } | undefined>,
}));

vi.mock("./supabaseClient", () => {
  const selectResult = () => {
    const q: any = Promise.resolve({ data: [], error: null });
    q.eq = () => ({ maybeSingle: async () => ({ data: null }) });
    return q;
  };
  return {
    supabaseEnabled: true,
    getUserId: async () => "owner-test",
    supabase: {
      channel: () => ({ on: () => ({ subscribe: () => {} }) }),
      from: (table: string) => ({
        upsert: async () => ({ error: mockState.errorsByTable[table] ?? null }),
        delete: () => ({ eq: async () => ({ error: null }) }),
        select: selectResult,
      }),
    },
  };
});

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

const makeAppointment = (id: string): Appointment => ({
  id,
  patientId: "p1",
  patientName: "Nombre Confidencial Del Paciente",
  date: "2026-07-20",
  time: "10:00",
  durationMinutes: 50,
  status: "scheduled",
  notificationSent: false,
  patientNotificationEmail: false,
  patientNotificationWhatsApp: false,
});

describe("clasificación de errores de sync (PSI-56)", () => {
  it("isPermanentSyncError: 23xxx y 42501 permanentes; red/sin code/PGRST transitorios", () => {
    expect(isPermanentSyncError({ code: "23P01" })).toBe(true);
    expect(isPermanentSyncError({ code: "23505" })).toBe(true);
    expect(isPermanentSyncError({ code: "42501" })).toBe(true);
    expect(isPermanentSyncError({ code: "PGRST116" })).toBe(false);
    expect(isPermanentSyncError({ message: "fetch failed" })).toBe(false);
    expect(isPermanentSyncError(undefined)).toBe(false);
    expect(isPermanentSyncError(new Error("timeout"))).toBe(false);
  });

  it("humanizeSyncError nunca incluye el mensaje crudo de Postgres", () => {
    const op = { table: "appointments", op: "upsert" as const, id: "app-1", ts: 0 };
    const raw = 'conflicting key value violates exclusion constraint "appointments_no_overlap" Detail: Nombre Confidencial';
    const humanized = humanizeSyncError(op, { code: "23P01", message: raw });
    expect(humanized.code).toBe("APPOINTMENT_OVERLAP");
    expect(humanized.message).not.toContain("Confidencial");
    expect(humanized.message).not.toContain("exclusion");
    expect(humanizeSyncError({ ...op, table: "patients" }, { code: "23505", message: raw }).code).toBe("CONSTRAINT_VIOLATION");
    expect(humanizeSyncError(op, { code: "42501", message: raw }).code).toBe("PERMISSION_DENIED");
  });
});

describe("flushOutbox — dead-letter de rechazos permanentes (PSI-56)", () => {
  beforeEach(() => {
    localStorage.clear();
    mockState.errorsByTable = {};
  });

  it("23P01 en appointments → op retirada sin reintentos, SyncError sin PII, cita local conservada", async () => {
    localDB.saveAppointment(makeAppointment("app-solapada"));
    mockState.errorsByTable["appointments"] = {
      code: "23P01",
      message: 'violates exclusion constraint "appointments_no_overlap", fila de Nombre Confidencial Del Paciente',
    };

    await syncNow();

    // La op no queda en el outbox (ni con retries): dead-letter inmediato.
    expect(localDB.getOutbox().filter(o => o.table === "appointments")).toEqual([]);
    const errors = localDB.getSyncErrors();
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ table: "appointments", id: "app-solapada", code: "APPOINTMENT_OVERLAP" });
    expect(errors[0].message).not.toContain("Confidencial");
    // La cita local NO se borra: el profesional decide cómo corregirla.
    expect(localDB.getAppointments().some(a => a.id === "app-solapada")).toBe(true);
  });

  it("error transitorio (sin code) → la op permanece con retries=1 y sin SyncError", async () => {
    localDB.saveAppointment(makeAppointment("app-red"));
    mockState.errorsByTable["appointments"] = { message: "fetch failed" };

    await syncNow();

    const ops = localDB.getOutbox().filter(o => o.table === "appointments");
    expect(ops).toHaveLength(1);
    expect(ops[0].retries).toBe(1);
    expect(localDB.getSyncErrors()).toEqual([]);
  });

  it("una nueva edición del registro limpia su SyncError (enqueue → clearSyncError)", async () => {
    localDB.saveAppointment(makeAppointment("app-solapada"));
    mockState.errorsByTable["appointments"] = { code: "23P01" };
    await syncNow();
    expect(localDB.getSyncErrors()).toHaveLength(1);

    // El profesional corrige la cita (p. ej. cambia la hora) → re-encolada.
    localDB.saveAppointment({ ...makeAppointment("app-solapada"), time: "12:00" });

    expect(localDB.getSyncErrors()).toEqual([]);
    expect(localDB.getOutbox().some(o => o.table === "appointments" && o.id === "app-solapada")).toBe(true);
  });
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
