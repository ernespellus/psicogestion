/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import { deriveExportPassword } from "./protectedExport";

describe("deriveExportPassword", () => {
  it("genera 3 últimos dígitos del DNI + iniciales en mayúsculas", () => {
    expect(deriveExportPassword("48392019A", "Sofía Martínez Ruiz")).toBe("019SMR");
  });

  it("ignora la letra del DNI y caracteres no numéricos", () => {
    expect(deriveExportPassword("12.345.678-Z", "Ana Beltrán")).toBe("678AB");
  });

  it("devuelve null si el DNI tiene menos de 3 dígitos", () => {
    expect(deriveExportPassword("A1", "Ana Beltrán")).toBeNull();
  });

  it("devuelve null si falta el nombre", () => {
    expect(deriveExportPassword("48392019A", "")).toBeNull();
    expect(deriveExportPassword("48392019A", "   ")).toBeNull();
  });

  it("devuelve null si no hay DNI", () => {
    expect(deriveExportPassword(undefined, "Ana Beltrán")).toBeNull();
  });
});
