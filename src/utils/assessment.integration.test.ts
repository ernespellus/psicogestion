/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Test de integración del flujo completo de escalas autoadministrables en el
// portal (PSI-26): profesional crea token → paciente GET (items sin dni) →
// paciente POST respuestas (item9=2) → notificación urgente `clinical_risk` →
// segundo POST → `used` → `materializeAssessmentResults` rellena la
// `PastEvaluation` pendiente. Sigue el mismo patrón que
// `src/utils/portal.integration.test.ts` (PSI-25): `server.ts` no es
// importable en tests, así que este test reproduce la secuencia EXACTA de los
// endpoints `GET/POST /api/portal/assessment/:token` sobre un almacén en
// memoria, usando las mismas funciones puras que usa el servidor
// (`classifyToken`, `validateAssessmentAnswers`, `scoreAssessment`,
// `evaluateRedFlags`) + la materialización real de `src/lib/sync.ts`.

import { describe, it, expect, beforeEach } from "vitest";
import { classifyToken } from "./portal";
import { getSelfAdministrableInstrument, validateAssessmentAnswers, scoreAssessment } from "./assessments";
import { evaluateRedFlags } from "./redFlags";
import { localDB } from "./localDB";
import { materializeAssessmentResults } from "../lib/sync";
import type { PortalTokenMeta, EvaluationResult, PastEvaluation } from "../types";

interface PortalTokenRow {
  id: string;
  owner_id: string;
  token: string;
  patient_id: string;
  purpose: string;
  expires_at: string;
  used_at: string | null;
  meta: PortalTokenMeta | null;
}

let portalTokens: PortalTokenRow[];
let notifications: { id: string; type: string; message: string }[];
let auditLogs: { id: string; action: string }[];

const NOW = new Date("2026-07-15T12:00:00.000Z").getTime();
const OTHER_PATIENT_ID = "pat-OTRO";

function seed() {
  portalTokens = [
    {
      id: "tok-assess-1", owner_id: "owner-1", token: "secreto-escala",
      patient_id: "pat-1", purpose: "assessment",
      expires_at: "2026-07-29T00:00:00.000Z", used_at: null,
      meta: { instrument: "PHQ-9", evaluationId: "eval-1" },
    },
  ];
  notifications = [];
  auditLogs = [];
}

/** Replica GET /api/portal/assessment/:token de server.ts. */
function handleGet(token: string) {
  const row = portalTokens.find(t => t.token === token) || null;
  const state = classifyToken(row, NOW);
  if (state !== "valid" || !row || row.purpose !== "assessment") {
    return { state: state === "valid" ? "not_found" : state };
  }
  const inst = getSelfAdministrableInstrument(row.meta?.instrument || "");
  if (!inst || !inst.items || !inst.scale) return { state: "not_found" };
  return {
    state: "valid",
    firstName: "Sofía", // "select name" recorta al primer nombre server-side
    instrument: { acronym: inst.acronym, name: inst.name, scale: inst.scale, items: inst.items.map(i => ({ id: i.id, text: i.text })) },
  };
}

/** Replica POST /api/portal/assessment/:token de server.ts (orden validar→claim). */
function handlePost(token: string, body: { answers?: unknown; patientId?: string; instrument?: string }) {
  const row = portalTokens.find(t => t.token === token) || null;
  const preState = classifyToken(row, NOW);
  if (preState !== "valid" || !row || row.purpose !== "assessment") {
    return { status: 200, body: { state: preState === "valid" ? "not_found" : preState } };
  }

  const instrument = row.meta?.instrument || "";
  const v = validateAssessmentAnswers(instrument, body.answers);
  if (v.ok === false) {
    return { status: 400, body: { error: v.error, code: "BAD_ANSWERS" } };
  }

  // Claim atómico
  const claimable = portalTokens.find(t => t.token === token && t.used_at === null && new Date(t.expires_at).getTime() > NOW);
  if (!claimable) {
    const state = classifyToken(row, NOW);
    return { status: 200, body: { state: state === "valid" ? "used" : state } };
  }
  claimable.used_at = new Date(NOW).toISOString();

  const { result, redFlagAnswers } = scoreAssessment(instrument, v.values);
  const flags = evaluateRedFlags({ answers: redFlagAnswers, results: [result] });
  const submittedAt = new Date(NOW).toISOString();
  claimable.meta = { ...claimable.meta, result, redFlagAnswers, submittedAt };

  // patientId/instrument del body (potencialmente de otro paciente) se ignoran
  // por completo: todo se deriva del token.
  void body.patientId;
  void body.instrument;

  notifications.push({ id: `notif-assess-${claimable.id}`, type: "portal_assessment", message: `Paciente ha completado el cuestionario «${instrument}».` });
  if (flags.length > 0) {
    notifications.push({ id: `notif-risk-${claimable.id}`, type: "clinical_risk", message: `🚨 URGENTE: indicadores de riesgo en «${instrument}».` });
  }
  auditLogs.push({ id: `audit-${auditLogs.length}`, action: "portal_escala_completada" });

  return { status: 200, body: { state: "ok" } };
}

describe("Escalas autoadministrables en el portal — flujo e2e (PSI-26)", () => {
  beforeEach(() => {
    seed();
    localStorage.clear();
  });

  it("GET assessment devuelve los 9 ítems del PHQ-9 sin patient_id/dni/notas", () => {
    const res = handleGet("secreto-escala") as { state: string; firstName: string; instrument: { items: unknown[] } };
    expect(res.state).toBe("valid");
    expect(res.instrument.items).toHaveLength(9);
    expect(res.firstName).toBe("Sofía");
    // El resolver nunca incluye patientId/dni/notas/diagnósticos/cortes.
    expect(res).not.toHaveProperty("patientId");
    expect(res).not.toHaveProperty("dni");
    expect(res).not.toHaveProperty("cutoffs");
  });

  it("POST con item9=2 marca used_at, calcula severidad y genera notificación clinical_risk", () => {
    const res = handlePost("secreto-escala", { answers: [0, 0, 0, 0, 0, 0, 0, 0, 2] });
    expect(res.body).toEqual({ state: "ok" });
    expect(portalTokens[0].used_at).not.toBeNull();
    expect(portalTokens[0].meta?.result).toEqual({ instrument: "PHQ-9", rawScore: 2, maxScore: 27, severity: "Mínima" });
    expect(portalTokens[0].meta?.redFlagAnswers).toEqual({ phq9_item9: 2 });
    expect(notifications.some(n => n.type === "clinical_risk")).toBe(true);
    expect(notifications.some(n => n.type === "portal_assessment")).toBe(true);
    expect(auditLogs).toHaveLength(1);
  });

  it("POST con item9=0 no genera notificación clinical_risk", () => {
    handlePost("secreto-escala", { answers: [1, 1, 1, 0, 0, 0, 0, 0, 0] });
    expect(notifications.some(n => n.type === "clinical_risk")).toBe(false);
    expect(notifications.some(n => n.type === "portal_assessment")).toBe(true);
  });

  it("segundo POST con el mismo token devuelve state=used sin recalcular", () => {
    handlePost("secreto-escala", { answers: [0, 0, 0, 0, 0, 0, 0, 0, 0] });
    const second = handlePost("secreto-escala", { answers: [3, 3, 3, 3, 3, 3, 3, 3, 3] });
    expect(second.body).toEqual({ state: "used" });
    // El resultado sigue siendo el de la primera respuesta.
    expect(portalTokens[0].meta?.result?.rawScore).toBe(0);
  });

  it("respuesta malformada (longitud incorrecta) es 400 y NO quema el token (used_at sigue null)", () => {
    const res = handlePost("secreto-escala", { answers: [0, 1, 2] });
    expect(res.status).toBe(400);
    expect(portalTokens[0].used_at).toBeNull();
  });

  it("patientId/instrument ajenos en el body se ignoran: el resultado sigue siendo del paciente del token", () => {
    const res = handlePost("secreto-escala", { answers: [0, 0, 0, 0, 0, 0, 0, 0, 1], patientId: OTHER_PATIENT_ID, instrument: "GAD-7" });
    expect(res.body).toEqual({ state: "ok" });
    expect(portalTokens[0].meta?.result?.instrument).toBe("PHQ-9"); // no GAD-7 del body
  });

  it("materializeAssessmentResults rellena la PastEvaluation pendiente tras la respuesta", () => {
    handlePost("secreto-escala", { answers: [0, 0, 0, 0, 0, 0, 0, 0, 2] });

    const pendingEval: PastEvaluation = { id: "eval-1", patientId: "pat-1", date: "2026-07-14", tests: "PHQ-9", status: "pendiente" };
    localDB.savePatient({
      id: "pat-1", name: "Sofía Martínez", email: "", phone: "", dateOfBirth: "", gender: "",
      createdAt: new Date().toISOString(), status: "active", customFields: {},
      pastEvaluations: [pendingEval],
    });
    // Simula el pull: el cliente guarda el token tal cual quedó en el "servidor".
    const row = portalTokens[0];
    localDB.savePortalToken({
      id: row.id, token: "", patientId: row.patient_id, purpose: row.purpose,
      expiresAt: row.expires_at, usedAt: row.used_at ?? undefined,
      createdAt: new Date().toISOString(), meta: row.meta ?? undefined,
    });

    materializeAssessmentResults();

    const patient = localDB.getPatients().find(p => p.id === "pat-1")!;
    const ev = patient.pastEvaluations!.find(e => e.id === "eval-1")!;
    expect(ev.status).toBe("pasado");
    expect(ev.results).toEqual([{ instrument: "PHQ-9", rawScore: 2, maxScore: 27, severity: "Mínima" }] satisfies EvaluationResult[]);
  });
});
