/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import { INSTRUMENTS, scoreToSeverity } from "./instruments";

describe("INSTRUMENTS", () => {
  it("incluye el catálogo mínimo requerido por PSI-17", () => {
    for (const acronym of ["BDI-II", "BAI", "PHQ-9", "GAD-7", "STAI", "SCL-90-R", "LSAS", "MBI"]) {
      expect(INSTRUMENTS[acronym], `falta ${acronym}`).toBeDefined();
      expect(INSTRUMENTS[acronym].cutoffs.length).toBeGreaterThan(0);
    }
  });
});

describe("scoreToSeverity", () => {
  it("PHQ-9: valores frontera de cada tramo", () => {
    expect(scoreToSeverity("PHQ-9", 0)).toBe("Mínima");
    expect(scoreToSeverity("PHQ-9", 4)).toBe("Mínima");
    expect(scoreToSeverity("PHQ-9", 5)).toBe("Leve");
    expect(scoreToSeverity("PHQ-9", 9)).toBe("Leve");
    expect(scoreToSeverity("PHQ-9", 10)).toBe("Moderada");
    expect(scoreToSeverity("PHQ-9", 14)).toBe("Moderada");
    expect(scoreToSeverity("PHQ-9", 15)).toBe("Moderadamente grave");
    expect(scoreToSeverity("PHQ-9", 19)).toBe("Moderadamente grave");
    expect(scoreToSeverity("PHQ-9", 20)).toBe("Grave");
    expect(scoreToSeverity("PHQ-9", 27)).toBe("Grave");
  });

  it("GAD-7: valores frontera de cada tramo", () => {
    expect(scoreToSeverity("GAD-7", 4)).toBe("Mínima");
    expect(scoreToSeverity("GAD-7", 5)).toBe("Leve");
    expect(scoreToSeverity("GAD-7", 9)).toBe("Leve");
    expect(scoreToSeverity("GAD-7", 10)).toBe("Moderada");
    expect(scoreToSeverity("GAD-7", 14)).toBe("Moderada");
    expect(scoreToSeverity("GAD-7", 15)).toBe("Grave");
    expect(scoreToSeverity("GAD-7", 21)).toBe("Grave");
  });

  it("BDI-II: valores frontera de cada tramo", () => {
    expect(scoreToSeverity("BDI-II", 13)).toBe("Mínima");
    expect(scoreToSeverity("BDI-II", 14)).toBe("Leve");
    expect(scoreToSeverity("BDI-II", 19)).toBe("Leve");
    expect(scoreToSeverity("BDI-II", 20)).toBe("Moderada");
    expect(scoreToSeverity("BDI-II", 28)).toBe("Moderada");
    expect(scoreToSeverity("BDI-II", 29)).toBe("Grave");
    expect(scoreToSeverity("BDI-II", 63)).toBe("Grave");
  });

  it("BAI: valores frontera de cada tramo", () => {
    expect(scoreToSeverity("BAI", 7)).toBe("Mínima");
    expect(scoreToSeverity("BAI", 8)).toBe("Leve");
    expect(scoreToSeverity("BAI", 15)).toBe("Leve");
    expect(scoreToSeverity("BAI", 16)).toBe("Moderada");
    expect(scoreToSeverity("BAI", 25)).toBe("Moderada");
    expect(scoreToSeverity("BAI", 26)).toBe("Grave");
    expect(scoreToSeverity("BAI", 63)).toBe("Grave");
  });

  it("devuelve undefined para un instrumento desconocido", () => {
    expect(scoreToSeverity("NO-EXISTE", 10)).toBeUndefined();
  });

  it("devuelve undefined si la puntuación no cae en ningún tramo (fuera de rango)", () => {
    expect(scoreToSeverity("PHQ-9", -1)).toBeUndefined();
    expect(scoreToSeverity("PHQ-9", 28)).toBeUndefined();
  });
});
