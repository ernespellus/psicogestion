/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import { getSoapTemplate, SOAP_TEMPLATE } from "./soapTemplate";

describe("soapTemplate", () => {
  describe("getSoapTemplate", () => {
    it("devuelve la plantilla SOAP completa con las 4 secciones", () => {
      const template = getSoapTemplate();
      expect(template).toContain("S — SUBJETIVO:");
      expect(template).toContain("O — OBJETIVO:");
      expect(template).toContain("A — EVALUACIÓN / ASUNCIÓN:");
      expect(template).toContain("P — PLAN:");
    });

    it("contiene hueco para que el clínico redacte en cada sección", () => {
      const template = getSoapTemplate();
      // Cada sección termina con ":\n\n" dejando espacio para escribir
      expect(template).toContain("Paciente reporta/indica/comunica:");
      expect(template).toContain("Terapeuta observa/durante la sesión:");
      expect(template).toContain("Hipótesis actual / proceso terapéutico en curso:");
      expect(template).toContain("Objetivo de la próxima sesión:");
    });

    it("la plantilla no depende de IA ni red", () => {
      // Llamar múltiples veces devuelve el mismo resultado (idempotente)
      expect(getSoapTemplate()).toBe(getSoapTemplate());
      expect(getSoapTemplate()).toBe(SOAP_TEMPLATE);
    });

    it("la plantilla es una cadena no vacía", () => {
      expect(typeof getSoapTemplate()).toBe("string");
      expect(getSoapTemplate().length).toBeGreaterThan(100);
    });
  });
});
