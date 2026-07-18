/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import {
  DECISION_FLOWS,
  getFlow,
  matchesCondition,
  advance,
  runFlow,
  criteriaStatus,
  severityToNorm,
  hypothesisScore,
  HYPOTHESIS_SCORE_VERSION,
} from "./decisionFlows";

const depresionFlow = getFlow("depresion")!;
const ansiedadFlow = getFlow("ansiedad")!;

describe("DECISION_FLOWS (compilado desde knowledge/)", () => {
  it("incluye al menos los flujos de depresión y ansiedad", () => {
    expect(depresionFlow).toBeDefined();
    expect(ansiedadFlow).toBeDefined();
    expect(DECISION_FLOWS.length).toBeGreaterThanOrEqual(2);
  });

  it("anti-alucinación: toda recomendación y todo criterio citan una fuente no vacía", () => {
    for (const flow of DECISION_FLOWS) {
      expect(flow.source.trim().length, `flow ${flow.id} sin source`).toBeGreaterThan(0);
      for (const [stepId, step] of Object.entries(flow.steps)) {
        for (const branch of step.branches) {
          if (branch.recommendation) {
            expect(branch.recommendation.source.trim().length, `${flow.id}/${stepId} recommendation sin source`).toBeGreaterThan(0);
          }
        }
      }
      for (const criterion of flow.criteria ?? []) {
        expect(criterion.source.trim().length, `${flow.id} criterio ${criterion.id} sin source`).toBeGreaterThan(0);
      }
    }
  });
});

describe("matchesCondition", () => {
  it("una condición vacía siempre coincide", () => {
    expect(matchesCondition({}, {})).toBe(true);
    expect(matchesCondition({}, { score: 5 })).toBe(true);
  });

  it("aplica scoreGte/scoreLte como AND (rango cerrado)", () => {
    expect(matchesCondition({ scoreGte: 10, scoreLte: 14 }, { score: 10 })).toBe(true);
    expect(matchesCondition({ scoreGte: 10, scoreLte: 14 }, { score: 14 })).toBe(true);
    expect(matchesCondition({ scoreGte: 10, scoreLte: 14 }, { score: 9 })).toBe(false);
    expect(matchesCondition({ scoreGte: 10, scoreLte: 14 }, { score: 15 })).toBe(false);
  });

  it("no coincide si falta el dato numérico exigido", () => {
    expect(matchesCondition({ scoreGte: 10 }, {})).toBe(false);
  });

  it("aplica answer como igualdad exacta", () => {
    expect(matchesCondition({ answer: "si" }, { answer: "si" })).toBe(true);
    expect(matchesCondition({ answer: "si" }, { answer: "no" })).toBe(false);
  });
});

describe("advance / runFlow — determinismo", () => {
  it("el mismo flujo + los mismos inputs producen siempre el mismo recorrido", () => {
    const inputs = [{ score: 18 }, { score: 0 }];
    const run1 = runFlow(depresionFlow, inputs);
    const run2 = runFlow(depresionFlow, inputs);
    expect(JSON.stringify(run1)).toBe(JSON.stringify(run2));
  });

  it("advance devuelve undefined si el step no existe", () => {
    expect(advance(depresionFlow, "no_existe", { score: 1 })).toBeUndefined();
  });

  it("advance devuelve undefined si ninguna branch coincide", () => {
    // phq9_item9 solo tiene branches para scoreGte:1 y scoreGte:0/scoreLte:0
    expect(advance(depresionFlow, "phq9_item9", { score: -1 })).toBeUndefined();
  });
});

describe("runFlow — PHQ-9 = 18 (depresión moderadamente grave)", () => {
  // Recorrido completo del flujo ampliado: total → ítem 9 → duración → estresor → GAD-7.
  const FULL_INPUTS = [{ score: 18 }, { score: 0 }, { score: 1 }, { score: 0 }, { score: 4 }];

  it("llega a la recomendación correcta de la guía citada, con fuente visible", () => {
    const result = runFlow(depresionFlow, FULL_INPUTS);

    expect(result.path).toHaveLength(5);
    expect(result.path[0].stepId).toBe("phq9_total");
    expect(result.path[1].stepId).toBe("phq9_item9");
    expect(result.path[2].stepId).toBe("dep_q_duracion");
    expect(result.path[3].stepId).toBe("dep_q_estresor");
    expect(result.path[4].stepId).toBe("gad7_cribado");
    expect(result.terminated).toBe(true);

    const severityRecommendation = result.recommendations[0];
    expect(severityRecommendation.text).toContain("moderadamente grave");
    expect(severityRecommendation.source).toBe("knowledge/protocolos/adultos-depresion.md");

    // La evidencia de severidad clínica queda registrada para el tracker de hipótesis.
    expect(result.path[0].branch.evidences).toContain("dep_severidad_clinica");
  });

  it("con ítem 9 en 0, no añade la recomendación de bandera roja de riesgo", () => {
    const result = runFlow(depresionFlow, [{ score: 18 }, { score: 0 }]);
    const riskText = result.recommendations.map(r => r.text).join(" ");
    expect(riskText).not.toContain("Bandera roja");
  });
});

describe("runFlow — ítem 9 del PHQ-9 nunca se deriva del total", () => {
  it("PHQ-9 total bajo (2) con ítem 9 = 2 igualmente activa la recomendación de riesgo", () => {
    const result = runFlow(depresionFlow, [{ score: 2 }, { score: 2 }]);
    const riskRecommendation = result.recommendations.find(r => r.text.includes("riesgo suicida"));
    expect(riskRecommendation).toBeDefined();
    expect(riskRecommendation!.source).toBe("knowledge/00-reglas-nucleo.md");
  });

  it("el step phq9_item9 se evalúa de forma independiente al step phq9_total", () => {
    // Mismo score de severidad (18) pero distinto ítem 9: los recorridos difieren
    // SOLO en la segunda recomendación, nunca la primera (severidad).
    const withRisk = runFlow(depresionFlow, [{ score: 18 }, { score: 3 }]);
    const withoutRisk = runFlow(depresionFlow, [{ score: 18 }, { score: 0 }]);
    expect(withRisk.recommendations[0]).toEqual(withoutRisk.recommendations[0]);
    expect(withRisk.recommendations[1]).not.toEqual(withoutRisk.recommendations[1]);
  });
});

describe("multi-hipótesis y diferencial (flujos ampliados)", () => {
  it("cada flujo declara varias hipótesis con diferencial de adaptación", () => {
    for (const flow of [depresionFlow, ansiedadFlow]) {
      expect(flow.hypotheses!.length, `flow ${flow.id}`).toBeGreaterThanOrEqual(3);
      expect(flow.hypotheses!.some(h => h.id === "tr_adaptativo"), `flow ${flow.id} sin tr_adaptativo`).toBe(true);
    }
  });

  it("todo cie11Code compilado existe en el catálogo de la app", async () => {
    const { CIE11_DIAGNOSES } = await import("./cie11");
    for (const flow of DECISION_FLOWS) {
      for (const h of flow.hypotheses ?? []) {
        if (h.cie11Code !== undefined) {
          expect(
            CIE11_DIAGNOSES.some(d => d.code === h.cie11Code),
            `${flow.id}/${h.id}: cie11Code ${h.cie11Code} no está en el catálogo`,
          ).toBe(true);
        }
      }
    }
  });

  it("duración corta + estresor identificable aportan evidencias del trastorno de adaptación", () => {
    // PHQ-9=18, ítem9=0, duración<2sem (0), estresor sí (1), GAD-7=12 (cribado cruzado positivo).
    const result = runFlow(depresionFlow, [{ score: 18 }, { score: 0 }, { score: 0 }, { score: 1 }, { score: 12 }]);
    expect(result.terminated).toBe(true);
    const evidences = result.path.flatMap(p => p.branch.evidences ?? []);
    expect(evidences).toContain("adapt_duracion_corta");
    expect(evidences).toContain("adapt_estresor");
    expect(evidences).toContain("ans_comorb_severidad");

    const adaptativo = depresionFlow.hypotheses!.find(h => h.id === "tr_adaptativo")!;
    const status = criteriaStatus(adaptativo, result.path.map(p => p.branch));
    expect(status.met).toEqual(expect.arrayContaining(["adapt_estresor", "adapt_duracion_corta"]));
  });

  it("duración ≥2 semanas sin estresor no aporta evidencias de adaptación (dep_duracion sí)", () => {
    const result = runFlow(depresionFlow, [{ score: 18 }, { score: 0 }, { score: 1 }, { score: 0 }, { score: 4 }]);
    const evidences = result.path.flatMap(p => p.branch.evidences ?? []);
    expect(evidences).toContain("dep_duracion");
    expect(evidences).not.toContain("adapt_duracion_corta");
    expect(evidences).not.toContain("adapt_estresor");
    expect(evidences).not.toContain("ans_comorb_severidad");
  });

  it("flujo de ansiedad: cribado cruzado PHQ-9 ≥10 aporta la evidencia depresiva comórbida", () => {
    // GAD-7=12, duración ≥6m (1), sin estresor (0), PHQ-9=14.
    const result = runFlow(ansiedadFlow, [{ score: 12 }, { score: 1 }, { score: 0 }, { score: 14 }]);
    expect(result.terminated).toBe(true);
    const evidences = result.path.flatMap(p => p.branch.evidences ?? []);
    expect(evidences).toContain("ans_duracion");
    expect(evidences).toContain("dep_comorb_severidad");
  });
});

describe("criteriaStatus", () => {
  const hypothesis = depresionFlow.hypotheses!.find(h => h.id === "dep_mayor")!;

  it("PHQ-9=18 aporta 1 de 5 criterios (severidad clínica) — reproducible", () => {
    const result = runFlow(depresionFlow, [{ score: 18 }, { score: 0 }]);
    const status1 = criteriaStatus(hypothesis, result.path.map(p => p.branch));
    const status2 = criteriaStatus(hypothesis, result.path.map(p => p.branch));
    expect(status1).toEqual(status2);
    expect(status1.met).toEqual(["dep_severidad_clinica"]);
    expect(status1.missing).toHaveLength(4);
    expect(status1.met.length + status1.missing.length).toBe(hypothesis.criteria.length);
  });

  it("sin ninguna evidencia recogida, todos los criterios quedan pendientes", () => {
    const status = criteriaStatus(hypothesis, []);
    expect(status.met).toHaveLength(0);
    expect(status.missing).toEqual(hypothesis.criteria);
  });
});

describe("severityToNorm", () => {
  it("normaliza a [0,1] según la posición ordinal de la banda (PHQ-9, 5 bandas)", () => {
    expect(severityToNorm("PHQ-9", 0)).toBe(0); // banda 0 de 5 (Mínima)
    expect(severityToNorm("PHQ-9", 7)).toBeCloseTo(0.25); // banda 1 de 5 (Leve)
    expect(severityToNorm("PHQ-9", 12)).toBeCloseTo(0.5); // banda 2 de 5 (Moderada)
    expect(severityToNorm("PHQ-9", 27)).toBe(1); // última banda (Grave)
  });

  it("undefined si el instrumento no existe o la puntuación no cae en ninguna banda", () => {
    expect(severityToNorm("NO-EXISTE", 10)).toBeUndefined();
    expect(severityToNorm("PHQ-9", -1)).toBeUndefined();
    expect(severityToNorm("PHQ-9", 999)).toBeUndefined();
  });

  it("es reproducible: mismo instrumento + misma puntuación → mismo resultado siempre", () => {
    expect(severityToNorm("GAD-7", 12)).toBe(severityToNorm("GAD-7", 12));
  });
});

describe("hypothesisScore (v2, ADR-15)", () => {
  it("expone la versión de la fórmula", () => {
    expect(HYPOTHESIS_SCORE_VERSION).toBe("v2");
  });

  it("regresión v1→v2: la fórmula es idéntica — solo cambia la selección del severityNorm", () => {
    // Valores de referencia calculados con la fórmula v1 (tests originales de PSI-21):
    // recorridos mono-instrumento deben producir exactamente el mismo score.
    expect(hypothesisScore(1 / 5, severityToNorm("PHQ-9", 18))).toBe(42); // 0.6*0.2 + 0.4*0.75
    expect(hypothesisScore(0.5, 0.5)).toBe(50);
    expect(hypothesisScore(1, 0)).toBe(60);
  });

  it("sin severidad: score = round(100 * fracCrit)", () => {
    expect(hypothesisScore(0)).toBe(0);
    expect(hypothesisScore(1)).toBe(100);
    expect(hypothesisScore(0.5)).toBe(50);
    expect(hypothesisScore(1 / 3)).toBe(33);
  });

  it("con severidad: score = round(100 * (0.6*fracCrit + 0.4*severityNorm))", () => {
    expect(hypothesisScore(1, 1)).toBe(100);
    expect(hypothesisScore(0, 0)).toBe(0);
    expect(hypothesisScore(0.5, 0.5)).toBe(50);
    expect(hypothesisScore(1, 0)).toBe(60);
    expect(hypothesisScore(0, 1)).toBe(40);
  });

  it("clamp [0,100] incluso con entradas fuera de rango", () => {
    expect(hypothesisScore(-1)).toBe(0);
    expect(hypothesisScore(2)).toBe(100);
    expect(hypothesisScore(0.5, -1)).toBe(30); // severityNorm se clampa a 0 antes de ponderar
    expect(hypothesisScore(0.5, 2)).toBe(70); // severityNorm se clampa a 1 antes de ponderar
  });

  it("es reproducible: mismos datos → mismo % siempre (test de reproducibilidad)", () => {
    const a = hypothesisScore(0.4, 0.75);
    const b = hypothesisScore(0.4, 0.75);
    expect(a).toBe(b);
  });
});
