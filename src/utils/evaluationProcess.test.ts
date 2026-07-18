/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import { deriveEvaluationProcess, suggestDiagnosis, HIGH_SCORE_THRESHOLD } from "./evaluationProcess";
import { INTERVIEW_TEMPLATE } from "../generated/interviewTemplate";
import { Patient, PastEvaluation, FlowRun } from "../types";

const TOTAL_ITEMS = INTERVIEW_TEMPLATE.sections.reduce((n, s) => n + s.items.length, 0);

function basePatient(overrides: Partial<Patient> = {}): Patient {
  return {
    id: "p1",
    name: "Test",
    email: "",
    phone: "",
    dateOfBirth: "",
    gender: "",
    createdAt: "2026-07-01T00:00:00.000Z",
    status: "active",
    customFields: {},
    ...overrides,
  };
}

function flowRunWith(hypotheses: FlowRun["hypotheses"]): FlowRun {
  return {
    flowId: "depresion",
    flowTitle: "Depresión",
    knowledgeVersion: "2026-07-18-abc",
    scoreVersion: "v1",
    steps: [],
    hypotheses,
  };
}

function passedEval(id: string, date: string, hypotheses?: FlowRun["hypotheses"]): PastEvaluation {
  return {
    id,
    patientId: "p1",
    date,
    tests: "PHQ-9",
    status: "pasado",
    flowRun: hypotheses ? flowRunWith(hypotheses) : undefined,
  };
}

describe("deriveEvaluationProcess", () => {
  it("paciente vacío: todo pendiente y sin diferencial que resolver", () => {
    const state = deriveEvaluationProcess(basePatient(), 0);
    expect(state.interview.started).toBe(false);
    expect(state.interview.completed).toBe(false);
    expect(state.interview.addressed).toBe(0);
    expect(state.interview.total).toBe(TOTAL_ITEMS);
    expect(state.interview.riskAlert).toBe(false);
    expect(state.passedEvaluations).toBe(0);
    expect(state.flowRunsCount).toBe(0);
    expect(state.hypotheses).toEqual([]);
    expect(state.differentialResolved).toBe(false);
    expect(state.registeredDiagnoses).toBe(0);
  });

  it("entrevista parcial cuenta respondidos y omitidos; riesgo=1 dispara alerta", () => {
    const state = deriveEvaluationProcess(basePatient({
      initialInterview: {
        templateId: "anamnesis_adulto",
        knowledgeVersion: "2026-07-18-abc",
        startedDate: "2026-07-18T10:00:00.000Z",
        answers: [
          { itemId: "demanda_paciente", value: "x", status: "answered", answeredDate: "2026-07-18T10:01:00.000Z" },
          { itemId: "historia_familiar", status: "omitted", answeredDate: "2026-07-18T10:02:00.000Z" },
          { itemId: "riesgo_ideacion", value: 1, notes: "ideación pasiva", status: "answered", answeredDate: "2026-07-18T10:03:00.000Z" },
        ],
      },
    }), 2);
    expect(state.interview.started).toBe(true);
    expect(state.interview.completed).toBe(false);
    expect(state.interview.addressed).toBe(3);
    expect(state.interview.riskAlert).toBe(true);
    expect(state.notesCount).toBe(2);
  });

  it("riesgo respondido como 0 no dispara alerta y completedDate marca completada", () => {
    const state = deriveEvaluationProcess(basePatient({
      initialInterview: {
        templateId: "anamnesis_adulto",
        knowledgeVersion: "2026-07-18-abc",
        startedDate: "2026-07-18T10:00:00.000Z",
        completedDate: "2026-07-18T11:00:00.000Z",
        answers: [
          { itemId: "riesgo_ideacion", value: 0, status: "answered", answeredDate: "2026-07-18T10:03:00.000Z" },
        ],
      },
    }), 0);
    expect(state.interview.completed).toBe(true);
    expect(state.interview.riskAlert).toBe(false);
  });

  it("agrega hipótesis de flowRuns y resuelve el diferencial con ≤1 alta", () => {
    const state = deriveEvaluationProcess(basePatient({
      pastEvaluations: [
        passedEval("e1", "2026-07-10", [
          { id: "dep_mayor", label: "Depresión Mayor", score: 72, metCriteria: ["a"], missingCriteria: [] },
          { id: "tr_adaptativo", label: "Adaptativo", score: 30, metCriteria: [], missingCriteria: ["b"] },
        ]),
      ],
    }), 0);
    expect(state.flowRunsCount).toBe(1);
    expect(state.hypotheses).toHaveLength(2);
    expect(state.highHypotheses).toBe(1);
    expect(state.differentialResolved).toBe(true);
  });

  it("dos hipótesis ≥ umbral dejan el diferencial sin resolver", () => {
    const state = deriveEvaluationProcess(basePatient({
      pastEvaluations: [
        passedEval("e1", "2026-07-10", [
          { id: "dep_mayor", label: "Depresión Mayor", score: HIGH_SCORE_THRESHOLD, metCriteria: [], missingCriteria: [] },
          { id: "ans_generalizada", label: "TAG", score: HIGH_SCORE_THRESHOLD + 10, metCriteria: [], missingCriteria: [] },
        ]),
      ],
    }), 0);
    expect(state.differentialResolved).toBe(false);
  });

  it("evaluaciones pendientes o sin flowRun no cuentan como recorridos; diagnósticos resueltos no cuentan", () => {
    const pendiente: PastEvaluation = { id: "e0", patientId: "p1", date: "2026-07-01", tests: "BDI-II", status: "pendiente" };
    const state = deriveEvaluationProcess(basePatient({
      pastEvaluations: [pendiente, passedEval("e1", "2026-07-09")],
      diagnoses: [
        { id: "d1", code: "6A70", name: "Depresión", validatedWithTests: true, date: "2026-07-10", status: "activo" },
        { id: "d2", code: "6B00", name: "TAG", validatedWithTests: false, date: "2026-06-01", status: "resuelto" },
        { id: "d3", code: "6B43", name: "Adaptativo", validatedWithTests: false, date: "2026-06-01" },
      ],
    }), 0);
    expect(state.passedEvaluations).toBe(1);
    expect(state.flowRunsCount).toBe(0);
    expect(state.registeredDiagnoses).toBe(2); // d1 activo + d3 sin status (= activo)
  });
});

describe("suggestDiagnosis", () => {
  const steps = [
    { stepId: "phq9_total", instrument: "PHQ-9", answer: 18 },
    { stepId: "phq9_item9", answer: 0 },
    { stepId: "gad7_cribado", instrument: "GAD-7", answer: 12 },
  ];

  it("propone el cie11Code declarado por la hipótesis y los instrumentos administrados", () => {
    const s = suggestDiagnosis("depresion", "dep_mayor", steps);
    expect(s.code).toBe("6A70");
    expect(s.name).toBeTruthy();
    expect(s.testsAdministered).toEqual(["PHQ-9", "GAD-7"]);
  });

  it("hipótesis del diferencial de adaptación propone 6B43", () => {
    expect(suggestDiagnosis("depresion", "tr_adaptativo", steps).code).toBe("6B43");
  });

  it("hipótesis o flujo desconocidos → sin código, pero con instrumentos", () => {
    const s = suggestDiagnosis("depresion", "no_existe", steps);
    expect(s.code).toBeUndefined();
    expect(s.testsAdministered).toEqual(["PHQ-9", "GAD-7"]);
    expect(suggestDiagnosis("no_existe", "dep_mayor", []).code).toBeUndefined();
  });

  it("pasos sin instrumento o con respuesta no numérica no cuentan como pruebas", () => {
    const s = suggestDiagnosis("depresion", "dep_mayor", [
      { answer: "triaje" }, // paso sintético de triaje
      { answer: 1 },        // paso-pregunta 0/1 sin instrumento
    ]);
    expect(s.testsAdministered).toEqual([]);
  });
});

describe("aggregateHypotheses (vía deriveEvaluationProcess)", () => {
  it("la aplicación más reciente gana y el historial queda ordenado", () => {
    const state = deriveEvaluationProcess(basePatient({
      pastEvaluations: [
        passedEval("e2", "2026-07-15", [
          { id: "dep_mayor", label: "Depresión Mayor", score: 40, metCriteria: ["a"], missingCriteria: ["b"] },
        ]),
        passedEval("e1", "2026-07-01", [
          { id: "dep_mayor", label: "Depresión Mayor", score: 80, metCriteria: ["a", "b"], missingCriteria: [] },
        ]),
      ],
    }), 0);
    const dep = state.hypotheses.find(h => h.id === "dep_mayor")!;
    expect(dep.latestScore).toBe(40);
    expect(dep.latestEvaluationId).toBe("e2");
    expect(dep.history.map(p => p.evaluationId)).toEqual(["e1", "e2"]);
  });

  it("es reproducible: mismo input → mismo output", () => {
    const patient = basePatient({
      pastEvaluations: [
        passedEval("e1", "2026-07-01", [
          { id: "dep_mayor", label: "Depresión Mayor", score: 55, metCriteria: [], missingCriteria: [] },
          { id: "tr_adaptativo", label: "Adaptativo", score: 55, metCriteria: [], missingCriteria: [] },
        ]),
      ],
    });
    const a = deriveEvaluationProcess(patient, 0);
    const b = deriveEvaluationProcess(patient, 0);
    expect(a).toEqual(b);
    // Empate de score: orden estable por id de hipótesis.
    expect(a.hypotheses.map(h => h.id)).toEqual(["dep_mayor", "tr_adaptativo"]);
  });
});
