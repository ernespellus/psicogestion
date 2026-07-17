/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import { getSelfAdministrableInstrument, validateAssessmentAnswers, scoreAssessment } from "./assessments";

describe("getSelfAdministrableInstrument", () => {
  it("devuelve PHQ-9 y GAD-7 con items+scale", () => {
    const phq9 = getSelfAdministrableInstrument("PHQ-9");
    expect(phq9?.items).toHaveLength(9);
    expect(phq9?.scale?.options).toHaveLength(4);

    const gad7 = getSelfAdministrableInstrument("GAD-7");
    expect(gad7?.items).toHaveLength(7);
  });

  it("devuelve undefined para un instrumento no autoadministrable (p. ej. BDI-II)", () => {
    expect(getSelfAdministrableInstrument("BDI-II")).toBeUndefined();
  });

  it("devuelve undefined para un instrumento desconocido", () => {
    expect(getSelfAdministrableInstrument("NO-EXISTE")).toBeUndefined();
  });
});

describe("validateAssessmentAnswers", () => {
  it("PHQ-9: 9 respuestas válidas (0-3) → ok", () => {
    const res = validateAssessmentAnswers("PHQ-9", [0, 1, 2, 3, 0, 1, 2, 3, 0]);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.values).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 0]);
  });

  it("longitud incorrecta → ok:false", () => {
    const res = validateAssessmentAnswers("PHQ-9", [0, 1, 2]);
    expect(res.ok).toBe(false);
  });

  it("valor fuera de rango (4) → ok:false", () => {
    const res = validateAssessmentAnswers("PHQ-9", [0, 0, 0, 0, 0, 0, 0, 0, 4]);
    expect(res.ok).toBe(false);
  });

  it("no-array → ok:false", () => {
    const res = validateAssessmentAnswers("PHQ-9", "no soy un array");
    expect(res.ok).toBe(false);
  });

  it("instrumento no autoadministrable → ok:false", () => {
    const res = validateAssessmentAnswers("BDI-II", [0, 1]);
    expect(res.ok).toBe(false);
  });

  it("valores no numéricos → ok:false", () => {
    const res = validateAssessmentAnswers("PHQ-9", [0, 0, 0, 0, 0, 0, 0, 0, "2" as unknown as number]);
    expect(res.ok).toBe(false);
  });
});

describe("scoreAssessment", () => {
  it("PHQ-9 todo ceros → raw 0, severidad Mínima, redFlagAnswers.phq9_item9 = 0", () => {
    const { result, redFlagAnswers } = scoreAssessment("PHQ-9", [0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(result).toEqual({ instrument: "PHQ-9", rawScore: 0, maxScore: 27, severity: "Mínima" });
    expect(redFlagAnswers).toEqual({ phq9_item9: 0 });
  });

  it("PHQ-9 con item9=2 → redFlagAnswers.phq9_item9 === 2, independientemente del resto", () => {
    const { redFlagAnswers } = scoreAssessment("PHQ-9", [0, 0, 0, 0, 0, 0, 0, 0, 2]);
    expect(redFlagAnswers.phq9_item9).toBe(2);
  });

  it("mismo total con distinto reparto: la bandera solo depende del ítem 9, nunca del total", () => {
    // Total 6 con item9=0 (repartido en otros ítems) vs. total 2 con item9=2.
    const a = scoreAssessment("PHQ-9", [2, 2, 2, 0, 0, 0, 0, 0, 0]); // total 6, item9=0
    const b = scoreAssessment("PHQ-9", [0, 0, 0, 0, 0, 0, 0, 0, 2]); // total 2, item9=2
    expect(a.redFlagAnswers.phq9_item9).toBe(0);
    expect(b.redFlagAnswers.phq9_item9).toBe(2);
    expect(a.result.rawScore).toBeGreaterThan(b.result.rawScore);
  });

  it("GAD-7 corte 15 → Grave, sin redFlagAnswers (ningún ítem lo define)", () => {
    const { result, redFlagAnswers } = scoreAssessment("GAD-7", [3, 3, 3, 3, 3, 0, 0]); // suma 15
    expect(result.rawScore).toBe(15);
    expect(result.severity).toBe("Grave");
    expect(redFlagAnswers).toEqual({});
  });
});
