/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  parseCSV,
  autoDetectColumn,
  autoDetectMapping,
  parseRows,
} from "./patientImport";

// Mock localDB
vi.mock("./localDB", () => ({
  localDB: {
    getPatients: () => [],
    savePatient: vi.fn(),
    addAuditLog: vi.fn(),
  },
}));

describe("patientImport.ts", () => {
  describe("parseCSV", () => {
    it("devuelve filas sin líneas vacías", () => {
      const text = "Nombre,Email\nAna,a@test.com\n\nPepe,b@test.com\n";
      const rows = parseCSV(text);
      // Header + Ana + Pepe = 3 (las líneas vacías se filtran)
      expect(rows).toHaveLength(3);
      expect(rows[0]).toEqual(["Nombre", "Email"]);
      expect(rows[1]).toEqual(["Ana", "a@test.com"]);
      expect(rows[2]).toEqual(["Pepe", "b@test.com"]);
    });

    it("parsea campos entrecomillados con comas dentro", () => {
      const text = "Nombre,Email\n\"Ana García, Pérez\",a@test.com";
      const rows = parseCSV(text);
      expect(rows[0]).toEqual(["Nombre", "Email"]);
      // Las comillas y comas dentro se preservan
      expect(rows[1]).toContain("Ana García, Pérez");
    });

    it("parsea campos vacíos", () => {
      const rows = parseCSV("Nombre,Email,DNI\nAna,,12345678A");
      expect(rows[0]).toEqual(["Nombre", "Email", "DNI"]);
      expect(rows[1]).toEqual(["Ana", "", "12345678A"]);
    });
  });

  describe("autoDetectColumn", () => {
    it("detecta nombre", () => {
      expect(autoDetectColumn("Nombre")).toBe("name");
      expect(autoDetectColumn("NOMBRE COMPLETO")).toBe("name");
      expect(autoDetectColumn("Patient")).toBe("name");
    });

    it("detecta email", () => {
      expect(autoDetectColumn("Email")).toBe("email");
      expect(autoDetectColumn("e-mail")).toBe("email");
      expect(autoDetectColumn("Correo electrónico")).toBe("email");
    });

    it("detecta DNI", () => {
      expect(autoDetectColumn("DNI")).toBe("dni");
      expect(autoDetectColumn("NIF")).toBe("dni");
    });

    it("detecta teléfono", () => {
      expect(autoDetectColumn("Teléfono")).toBe("phone");
      expect(autoDetectColumn("Móvil")).toBe("phone");
      expect(autoDetectColumn("Phone")).toBe("phone");
    });

    it("detecta fecha nacimiento", () => {
      expect(autoDetectColumn("Fecha de nacimiento")).toBe("dateOfBirth");
      expect(autoDetectColumn("Date of Birth")).toBe("dateOfBirth");
      expect(autoDetectColumn("DOB")).toBe("dateOfBirth");
    });

    it("devuelve ignore para cabeceras desconocidas", () => {
      expect(autoDetectColumn("xyz123")).toBe("ignore");
      expect(autoDetectColumn("cosas varias")).toBe("ignore");
    });
  });

  describe("autoDetectMapping", () => {
    it("asigna cada columna a un target sin duplicados", () => {
      const headers = ["Nombre", "Email", "DNI", "Teléfono", "Notas"];
      const mapping = autoDetectMapping(headers);
      const targets = mapping.map(m => m.targetKey);

      const nonIgnore = targets.filter(t => t !== "ignore");
      expect(new Set(nonIgnore).size).toBe(nonIgnore.length);

      expect(targets).toContain("name");
      expect(targets).toContain("email");
      expect(targets).toContain("dni");
    });

    it("marca como ignore las cabeceras sobrantes", () => {
      const headers = ["Nombre", "Email", "DNI", "Teléfono", "Notas", "Campo Extra"];
      const mapping = autoDetectMapping(headers);
      const extraMappings = mapping.filter(m => m.targetKey === "ignore");
      expect(extraMappings.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe("parseRows", () => {
    // Helper: headers + rows (sin cabecera)
    function parse(headers: string[], dataRows: string[][], extraMapping?: any) {
      const mapping = extraMapping ?? autoDetectMapping(headers);
      return parseRows(headers, dataRows, mapping);
    }

    it("parsea una fila válida sin errores", () => {
      const headers = ["Nombre", "Email", "Teléfono"];
      const rows = [["Ana García", "ana@test.com", "600123456"]];
      const results = parse(headers, rows);

      expect(results).toHaveLength(1);
      expect(results[0].errors).toHaveLength(0);
      expect(results[0].parsed.name).toBe("Ana García");
      expect(results[0].parsed.email).toBe("ana@test.com");
      expect(results[0].parsed.phone).toBe("600123456");
      expect(results[0].selected).toBe(true);
    });

    it("marca error en email inválido", () => {
      const headers = ["Nombre", "Email"];
      const rows = [["Ana", "no-es-email"]];
      const results = parse(headers, rows);

      expect(results[0].errors.some((e: string) => e.includes("Email inválido"))).toBe(true);
      expect(results[0].selected).toBe(false);
    });

    it("marca error en DNI inválido", () => {
      const headers = ["Nombre", "DNI"];
      const rows = [["Ana", "ZZZZZZZZ"]];
      const results = parse(headers, rows);

      expect(results[0].errors.some((e: string) => e.includes("DNI/NIE inválido"))).toBe(true);
      expect(results[0].selected).toBe(false);
    });

    it("parsea fecha en formato DD/MM/YYYY", () => {
      const headers = ["Nombre", "Fecha nacimiento"];
      const rows = [["Ana", "15/03/1990"]];
      const results = parse(headers, rows);

      expect(results[0].parsed.dateOfBirth).toBe("1990-03-15");
      expect(results[0].errors).toHaveLength(0);
    });

    it("parsea fecha en formato YYYY-MM-DD", () => {
      const headers = ["Nombre", "Fecha nacimiento"];
      const rows = [["Ana", "1990-03-15"]];
      const results = parse(headers, rows);

      expect(results[0].parsed.dateOfBirth).toBe("1990-03-15");
      expect(results[0].errors).toHaveLength(0);
    });

    it("marca error si falta nombre, email y DNI", () => {
      const headers = ["Nombre"];
      const rows = [[""]];
      const results = parse(headers, rows);

      expect(results[0].errors.some((e: string) => e.includes("Falta identificar"))).toBe(true);
      expect(results[0].selected).toBe(false);
    });

    it("es válido si tiene email aunque sin nombre", () => {
      const headers = ["Nombre", "Email"];
      const rows = [["", "ana@test.com"]];
      const results = parse(headers, rows);

      expect(results[0].errors.some((e: string) => e.includes("Falta identificar"))).toBe(false);
      expect(results[0].errors).toHaveLength(0);
      expect(results[0].selected).toBe(true);
    });

    it("parsea nombre sin comillas", () => {
      const headers = ["Nombre", "Email"];
      const rows = [["José García López", "j@test.com"]];
      const results = parse(headers, rows);

      expect(results[0].parsed.name).toBe("José García López");
      expect(results[0].errors).toHaveLength(0);
    });
  });
});
