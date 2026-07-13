/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import { evaluateRedFlags } from "./redFlags";
import { RED_FLAG_RULES } from "../generated/redFlags";

describe("RED_FLAG_RULES (compilado desde knowledge/red-flags.md)", () => {
  it("anti-alucinación: toda regla cita una fuente y una acción no vacías", () => {
    for (const rule of RED_FLAG_RULES) {
      expect(rule.source.trim().length, `${rule.id} sin source`).toBeGreaterThan(0);
      expect(rule.action.trim().length, `${rule.id} sin action`).toBeGreaterThan(0);
    }
  });
});

describe("evaluateRedFlags", () => {
  it("sin contexto, no hay banderas", () => {
    expect(evaluateRedFlags({})).toEqual([]);
  });

  it("PHQ-9 ítem 9 = 2 con total bajo activa la bandera, con independencia del total", () => {
    const flags = evaluateRedFlags({ answers: { phq9_item9: 2 } });
    expect(flags.some(f => f.id === "riesgo_suicida_phq9")).toBe(true);
    const flag = flags.find(f => f.id === "riesgo_suicida_phq9")!;
    expect(flag.source.trim().length).toBeGreaterThan(0);
  });

  it("PHQ-9 ítem 9 = 0 no activa la bandera de riesgo suicida", () => {
    const flags = evaluateRedFlags({ answers: { phq9_item9: 0 } });
    expect(flags.some(f => f.id === "riesgo_suicida_phq9")).toBe(false);
  });

  it("BDI-II ítem 9 >= 2 activa su propia bandera (independiente del PHQ-9)", () => {
    const flags = evaluateRedFlags({ answers: { bdi2_item9: 2 } });
    expect(flags.some(f => f.id === "riesgo_suicida_bdi2")).toBe(true);
  });

  it("BDI-II ítem 9 = 1 no activa la bandera (corte es >= 2)", () => {
    const flags = evaluateRedFlags({ answers: { bdi2_item9: 1 } });
    expect(flags.some(f => f.id === "riesgo_suicida_bdi2")).toBe(false);
  });

  it("EAT-26 >= 20 activa la bandera de TCA", () => {
    const flags = evaluateRedFlags({ results: [{ instrument: "EAT-26", rawScore: 20 }] });
    expect(flags.some(f => f.id === "tca_eat26")).toBe(true);
  });

  it("EAT-26 = 19 no activa la bandera", () => {
    const flags = evaluateRedFlags({ results: [{ instrument: "EAT-26", rawScore: 19 }] });
    expect(flags.some(f => f.id === "tca_eat26")).toBe(false);
  });

  it("SCOFF >= 2 activa la bandera de TCA", () => {
    const flags = evaluateRedFlags({ results: [{ instrument: "SCOFF", rawScore: 2 }] });
    expect(flags.some(f => f.id === "tca_scoff")).toBe(true);
  });

  it("CTS-2 positivo (>=1) activa la contraindicación de terapia de pareja conjunta", () => {
    const flags = evaluateRedFlags({ results: [{ instrument: "CTS-2", rawScore: 1 }] });
    expect(flags.some(f => f.id === "violencia_pareja_cts2")).toBe(true);
  });

  it("CTS-2 en 0 no activa la bandera", () => {
    const flags = evaluateRedFlags({ results: [{ instrument: "CTS-2", rawScore: 0 }] });
    expect(flags.some(f => f.id === "violencia_pareja_cts2")).toBe(false);
  });

  it("acumula varias banderas simultáneas sin interferencia entre reglas", () => {
    const flags = evaluateRedFlags({
      answers: { phq9_item9: 3 },
      results: [{ instrument: "EAT-26", rawScore: 25 }],
    });
    expect(flags.map(f => f.id).sort()).toEqual(["riesgo_suicida_phq9", "tca_eat26"]);
  });

  it("es determinista: mismo contexto → mismas banderas siempre", () => {
    const ctx = { answers: { phq9_item9: 1 } };
    expect(evaluateRedFlags(ctx)).toEqual(evaluateRedFlags(ctx));
  });
});
