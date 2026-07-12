/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import {
  buildEvaluationSavePayload,
  findDiagnosesValidatedByEvaluation,
  splitInstruments,
  getPassedInstrumentDetails,
  getInstrumentSeries,
  detectPsychometricDecline,
  isEvaluationOverdue,
  sortPendingEvaluations,
  buildRetestEvaluation,
  summarizeEvaluationsByInstrument,
  renderEvaluationsPlaceholder,
  renderEvaluationsPlaceholderHtml,
  EvaluationFormData,
} from "./evaluations";
import { PastEvaluation, PatientDiagnosis } from "../types";
import { INSTRUMENTS } from "./instruments";

const form = (overrides: Partial<EvaluationFormData> = {}): EvaluationFormData => ({
  date: "2026-07-01",
  tests: "BDI-II, BAI",
  status: "pendiente",
  observations: "Paciente colaborador",
  description: "Descarte depresivo",
  scores: "BDI-II: 12 (Normal)",
  results: [{ instrument: "BDI-II", rawScore: 12, severity: "Mínima" }],
  ...overrides,
});

describe("buildEvaluationSavePayload", () => {
  it("con estado 'pasado' guarda los resultados tal cual", () => {
    const payload = buildEvaluationSavePayload(form({ status: "pasado" }), { hadResults: true, clearResults: false });
    expect(payload.observations).toBe("Paciente colaborador");
    expect(payload.scores).toBe("BDI-II: 12 (Normal)");
  });

  it("al volver a 'pendiente' CONSERVA los resultados previos por defecto (fix pérdida silenciosa)", () => {
    const payload = buildEvaluationSavePayload(form(), { hadResults: true, clearResults: false });
    expect(payload.observations).toBe("Paciente colaborador");
    expect(payload.description).toBe("Descarte depresivo");
    expect(payload.scores).toBe("BDI-II: 12 (Normal)");
  });

  it("al volver a 'pendiente' solo vacía resultados con opt-in explícito", () => {
    const payload = buildEvaluationSavePayload(form(), { hadResults: true, clearResults: true });
    expect(payload.observations).toBe("");
    expect(payload.description).toBe("");
    expect(payload.scores).toBe("");
  });

  it("una pendiente nueva (sin resultados previos) se guarda vacía", () => {
    const payload = buildEvaluationSavePayload(form({ observations: "", description: "", scores: "", results: [] }), { hadResults: false, clearResults: false });
    expect(payload.observations).toBe("");
    expect(payload.scores).toBe("");
    expect(payload.results).toEqual([]);
  });

  it("al volver a 'pendiente' CONSERVA también los resultados estructurados (results)", () => {
    const payload = buildEvaluationSavePayload(form(), { hadResults: true, clearResults: false });
    expect(payload.results).toEqual([{ instrument: "BDI-II", rawScore: 12, severity: "Mínima" }]);
  });

  it("al volver a 'pendiente' con opt-in explícito también vacía results", () => {
    const payload = buildEvaluationSavePayload(form(), { hadResults: true, clearResults: true });
    expect(payload.results).toEqual([]);
  });
});

describe("splitInstruments", () => {
  it("trocea por coma, punto y coma y salto de línea", () => {
    expect(splitInstruments("BDI-II, BAI; SCL-90-R\nLSAS")).toEqual(["BDI-II", "BAI", "SCL-90-R", "LSAS"]);
  });

  it("devuelve vacío para texto vacío", () => {
    expect(splitInstruments("")).toEqual([]);
  });
});

describe("findDiagnosesValidatedByEvaluation", () => {
  const ev: PastEvaluation = {
    id: "e1", patientId: "p1", date: "2026-06-01",
    tests: "BDI-II, BAI", status: "pasado",
  };

  const diag = (id: string, validated: boolean, tests: string[]): PatientDiagnosis => ({
    id, code: "6A70", name: "Episodio depresivo", validatedWithTests: validated,
    testsAdministered: tests, date: "2026-06-02",
  });

  it("detecta diagnósticos validados con instrumentos de la evaluación", () => {
    const result = findDiagnosesValidatedByEvaluation(ev, [
      diag("d1", true, ["BDI-II"]),
      diag("d2", true, ["WAIS-IV"]),
      diag("d3", false, ["BAI"]), // no validado: no cuenta
    ]);
    expect(result.map(d => d.id)).toEqual(["d1"]);
  });

  it("devuelve vacío si la evaluación no tiene instrumentos o no hay diagnósticos", () => {
    expect(findDiagnosesValidatedByEvaluation({ ...ev, tests: "" }, [diag("d1", true, ["BDI-II"])])).toEqual([]);
    expect(findDiagnosesValidatedByEvaluation(ev, [])).toEqual([]);
  });
});

describe("getPassedInstrumentDetails", () => {
  it("lee el nombre de instrumento desde results[] cuando existen (PSI-17)", () => {
    const evs: PastEvaluation[] = [
      {
        id: "e1", patientId: "p1", date: "2026-06-01", status: "pasado",
        tests: "BDI-II (texto libre, ignorado si hay results)",
        results: [{ instrument: "BDI-II", rawScore: 12, severity: "Mínima" }],
      },
    ];
    const details = getPassedInstrumentDetails(evs);
    expect(details).toEqual([{ name: "BDI-II", date: "2026-06-01", scores: undefined }]);
  });

  it("evaluaciones antiguas sin results[] siguen parseando el texto libre (retrocompatibilidad)", () => {
    const evs: PastEvaluation[] = [
      { id: "e1", patientId: "p1", date: "2026-05-01", status: "pasado", tests: "BAI, BDI-II", scores: "BAI: 10" },
    ];
    const details = getPassedInstrumentDetails(evs);
    expect(details).toEqual([
      { name: "BAI", date: "2026-05-01", scores: "BAI: 10" },
      { name: "BDI-II", date: "2026-05-01", scores: "BAI: 10" },
    ]);
  });

  it("ignora evaluaciones pendientes y deduplica por nombre de instrumento", () => {
    const evs: PastEvaluation[] = [
      { id: "e1", patientId: "p1", date: "2026-05-01", status: "pasado", tests: "BDI-II", results: [{ instrument: "BDI-II", rawScore: 10 }] },
      { id: "e2", patientId: "p1", date: "2026-06-01", status: "pasado", tests: "BDI-II", results: [{ instrument: "BDI-II", rawScore: 14 }] },
      { id: "e3", patientId: "p1", date: "2026-07-01", status: "pendiente", tests: "GAD-7" },
    ];
    const details = getPassedInstrumentDetails(evs);
    expect(details.map(d => d.name)).toEqual(["BDI-II"]);
    expect(details[0].date).toBe("2026-05-01"); // primera aparición, igual que el comportamiento previo
  });
});

describe("getInstrumentSeries (PSI-18)", () => {
  const ev = (id: string, date: string, status: PastEvaluation["status"], results?: PastEvaluation["results"]): PastEvaluation => ({
    id, patientId: "p1", date, status, tests: "", results,
  });

  it("devuelve los puntos del instrumento pedido, ordenados por fecha ascendente", () => {
    const evs = [
      ev("e2", "2026-06-01", "pasado", [{ instrument: "PHQ-9", rawScore: 16, severity: "Grave" }]),
      ev("e1", "2026-05-01", "pasado", [{ instrument: "PHQ-9", rawScore: 8, severity: "Leve" }]),
    ];
    expect(getInstrumentSeries(evs, "PHQ-9")).toEqual([
      { date: "2026-05-01", rawScore: 8, severity: "Leve" },
      { date: "2026-06-01", rawScore: 16, severity: "Grave" },
    ]);
  });

  it("ignora evaluaciones pendientes y las de otro instrumento", () => {
    const evs = [
      ev("e1", "2026-05-01", "pendiente", [{ instrument: "PHQ-9", rawScore: 8 }]),
      ev("e2", "2026-06-01", "pasado", [{ instrument: "GAD-7", rawScore: 10 }]),
    ];
    expect(getInstrumentSeries(evs, "PHQ-9")).toEqual([]);
  });

  it("con 0 o 1 aplicaciones devuelve un array corto (el llamador decide si pinta la gráfica)", () => {
    expect(getInstrumentSeries([], "PHQ-9")).toEqual([]);
    const evs = [ev("e1", "2026-05-01", "pasado", [{ instrument: "PHQ-9", rawScore: 8 }])];
    expect(getInstrumentSeries(evs, "PHQ-9")).toHaveLength(1);
  });
});

describe("detectPsychometricDecline (PSI-18)", () => {
  const phq9 = INSTRUMENTS["PHQ-9"];

  it("sube de tramo de severidad (8 'Leve' -> 16 'Grave') => true", () => {
    expect(detectPsychometricDecline({ rawScore: 8 }, { rawScore: 16 }, phq9)).toBe(true);
  });

  it("baja de tramo de severidad => false", () => {
    expect(detectPsychometricDecline({ rawScore: 16 }, { rawScore: 8 }, phq9)).toBe(false);
  });

  it("se mantiene en el mismo tramo => false", () => {
    expect(detectPsychometricDecline({ rawScore: 6 }, { rawScore: 9 }, phq9)).toBe(false);
  });

  it("frontera exacta entre tramos ('Mínima' 4 -> 'Leve' 5) => true", () => {
    expect(detectPsychometricDecline({ rawScore: 4 }, { rawScore: 5 }, phq9)).toBe(true);
  });
});

// PSI-19: "hoy" SIEMPRE como parámetro (nunca Date.now() dentro de la función pura).
const TODAY = "2026-07-11";

const pendingEv = (id: string, date: string, status: PastEvaluation["status"] = "pendiente"): PastEvaluation => ({
  id, patientId: "p1", date, status, tests: "PHQ-9, GAD-7",
});

describe("isEvaluationOverdue (PSI-19)", () => {
  it("pendiente de ayer => true", () => {
    expect(isEvaluationOverdue(pendingEv("e1", "2026-07-10"), TODAY)).toBe(true);
  });

  it("pendiente de hoy => false (vence al terminar el día, no al empezar)", () => {
    expect(isEvaluationOverdue(pendingEv("e1", TODAY), TODAY)).toBe(false);
  });

  it("pendiente futura => false", () => {
    expect(isEvaluationOverdue(pendingEv("e1", "2026-08-01"), TODAY)).toBe(false);
  });

  it("'pasado' con fecha antigua => false (solo aplica a pendientes)", () => {
    expect(isEvaluationOverdue(pendingEv("e1", "2026-01-01", "pasado"), TODAY)).toBe(false);
  });
});

describe("sortPendingEvaluations (PSI-19)", () => {
  it("las vencidas encabezan la lista, ordenadas por fecha (más antigua primero)", () => {
    const evs = [
      pendingEv("futura", "2026-08-01"),
      pendingEv("vencida-reciente", "2026-07-10"),
      pendingEv("vencida-antigua", "2026-06-01"),
    ];
    expect(sortPendingEvaluations(evs, TODAY).map(e => e.id)).toEqual([
      "vencida-antigua", "vencida-reciente", "futura",
    ]);
  });

  it("solo futuras: quedan por fecha ascendente", () => {
    const evs = [pendingEv("b", "2026-09-01"), pendingEv("a", "2026-08-01")];
    expect(sortPendingEvaluations(evs, TODAY).map(e => e.id)).toEqual(["a", "b"]);
  });

  it("no muta el array original", () => {
    const evs = [pendingEv("futura", "2026-08-01"), pendingEv("vencida", "2026-07-01")];
    const copy = [...evs];
    sortPendingEvaluations(evs, TODAY);
    expect(evs).toEqual(copy);
  });
});

describe("buildRetestEvaluation (PSI-19)", () => {
  const applied: PastEvaluation = {
    id: "e1", patientId: "p1", date: "2026-07-11", status: "pasado",
    tests: "PHQ-9, GAD-7",
    observations: "Colaborador", description: "Seguimiento", scores: "PHQ-9: 8",
    results: [{ instrument: "PHQ-9", rawScore: 8, severity: "Leve" }],
  };

  it("suma exactamente 4/8/12 semanas a la fecha de aplicación", () => {
    expect(buildRetestEvaluation(applied, 4).date).toBe("2026-08-08");
    expect(buildRetestEvaluation(applied, 8).date).toBe("2026-09-05");
    expect(buildRetestEvaluation(applied, 12).date).toBe("2026-10-03");
  });

  it("copia los instrumentos y queda pendiente", () => {
    const retest = buildRetestEvaluation(applied, 4);
    expect(retest.tests).toBe("PHQ-9, GAD-7");
    expect(retest.status).toBe("pendiente");
    expect(retest.patientId).toBe("p1");
  });

  it("NO copia resultados ni id (el id lo genera handleSaveEvaluation)", () => {
    const retest = buildRetestEvaluation(applied, 4);
    expect(retest.id).toBeUndefined();
    expect(retest.results).toBeUndefined();
    expect(retest.scores).toBeUndefined();
    expect(retest.observations).toBeUndefined();
    expect(retest.description).toBeUndefined();
  });

  it("el salto de semanas cruza fin de mes y de año sin desviarse", () => {
    const dec = { ...applied, date: "2026-12-15" };
    expect(buildRetestEvaluation(dec, 8).date).toBe("2027-02-09");
  });
});

describe("summarizeEvaluationsByInstrument (PSI-20)", () => {
  const ev = (id: string, date: string, status: PastEvaluation["status"], results?: PastEvaluation["results"]): PastEvaluation => ({
    id, patientId: "p1", date, status, tests: "", results,
  });

  it("calcula el delta primera vs. última aplicación por instrumento", () => {
    const evs = [
      ev("e1", "2026-05-01", "pasado", [{ instrument: "PHQ-9", rawScore: 18, severity: "Grave", maxScore: 27 }]),
      ev("e2", "2026-06-01", "pasado", [{ instrument: "PHQ-9", rawScore: 8, severity: "Leve", maxScore: 27 }]),
    ];
    const rows = summarizeEvaluationsByInstrument(evs);
    expect(rows).toEqual([
      {
        instrument: "PHQ-9",
        firstDate: "2026-05-01",
        firstScore: 18,
        lastDate: "2026-06-01",
        lastScore: 8,
        maxScore: 27,
        severity: "Leve",
        delta: -10,
      },
    ]);
  });

  it("ignora evaluaciones pendientes y las que solo tienen texto libre (sin results[])", () => {
    const evs = [
      ev("e1", "2026-05-01", "pendiente", [{ instrument: "PHQ-9", rawScore: 18 }]),
      { id: "e2", patientId: "p1", date: "2026-06-01", status: "pasado" as const, tests: "GAD-7" },
    ];
    expect(summarizeEvaluationsByInstrument(evs)).toEqual([]);
  });

  it("agrupa varios instrumentos y ordena alfabéticamente", () => {
    const evs = [
      ev("e1", "2026-05-01", "pasado", [{ instrument: "GAD-7", rawScore: 10 }]),
      ev("e2", "2026-05-01", "pasado", [{ instrument: "BDI-II", rawScore: 20 }]),
    ];
    expect(summarizeEvaluationsByInstrument(evs).map(r => r.instrument)).toEqual(["BDI-II", "GAD-7"]);
  });

  it("única aplicación => delta 0 y firstDate === lastDate", () => {
    const evs = [ev("e1", "2026-05-01", "pasado", [{ instrument: "PHQ-9", rawScore: 10 }])];
    const [row] = summarizeEvaluationsByInstrument(evs);
    expect(row.delta).toBe(0);
    expect(row.firstDate).toBe(row.lastDate);
  });
});

describe("renderEvaluationsPlaceholder / renderEvaluationsPlaceholderHtml (PSI-20)", () => {
  const evs: PastEvaluation[] = [
    {
      id: "e1", patientId: "p1", date: "2026-05-01", status: "pasado", tests: "",
      results: [{ instrument: "PHQ-9", rawScore: 18, severity: "Grave", maxScore: 27 }],
    },
    {
      id: "e2", patientId: "p1", date: "2026-06-01", status: "pasado", tests: "",
      results: [{ instrument: "PHQ-9", rawScore: 8, severity: "Leve", maxScore: 27 }],
    },
  ];

  it("sin evaluaciones estructuradas devuelve el texto neutro (nunca rompe el informe)", () => {
    expect(renderEvaluationsPlaceholder([])).toBe("Sin evaluaciones registradas");
    expect(renderEvaluationsPlaceholderHtml([])).toBe("Sin evaluaciones registradas");
  });

  it("con evaluaciones, la versión texto incluye instrumento, puntuación, severidad y delta", () => {
    const text = renderEvaluationsPlaceholder(evs);
    expect(text).toContain("PHQ-9");
    expect(text).toContain("2026-06-01");
    expect(text).toContain("8/27");
    expect(text).toContain("Leve");
    expect(text).toContain("-10 (18 → 8)");
  });

  it("con evaluaciones, la versión HTML genera una tabla con los mismos datos", () => {
    const html = renderEvaluationsPlaceholderHtml(evs);
    expect(html).toContain("<table>");
    expect(html).toContain("<td>PHQ-9</td>");
    expect(html).toContain("<td>8/27</td>");
    expect(html).toContain("-10 (18 → 8)");
  });

  it("solo con evaluaciones pendientes o sin results[] devuelve el texto neutro", () => {
    const soloPendientes: PastEvaluation[] = [
      { id: "e1", patientId: "p1", date: "2026-05-01", status: "pendiente", tests: "PHQ-9" },
    ];
    expect(renderEvaluationsPlaceholder(soloPendientes)).toBe("Sin evaluaciones registradas");
  });
});
