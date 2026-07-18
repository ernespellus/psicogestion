/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Test-lint de seguridad de logs (PSI-56): además de los casos sintéticos,
// escanea el código fuente REAL (server.ts + src/**) y falla si alguien
// introduce un `console.*` que loguee cuerpos clínicos, PII o un objeto de
// error desnudo en el server. Es el enforcement en CI del invariante
// "notas clínicas jamás en logs".

import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { redactError, scanSourceForUnsafeLogs } from "./logSafety";

const ROOT = path.resolve(__dirname, "../..");

// logSafety.ts y este test contienen los tokens sensibles como DATOS del
// escáner, no como logs: se excluyen del escaneo real.
const EXCLUDED = new Set(["logSafety.ts", "logSafety.test.ts"]);

function collectSources(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      collectSources(full, out);
    } else if (/\.(ts|tsx)$/.test(entry) && !EXCLUDED.has(entry)) {
      out.push(full);
    }
  }
  return out;
}

describe("redactError", () => {
  it("devuelve solo .message truncado a 200 caracteres", () => {
    expect(redactError(new Error("boom"))).toBe("boom");
    expect(redactError({ message: "x".repeat(500) })).toHaveLength(200);
  });

  it("errores sin message → texto genérico (nunca serializa el objeto)", () => {
    expect(redactError(undefined)).toBe("error desconocido");
    expect(redactError(null)).toBe("error desconocido");
    expect(redactError({ prompt: "contenido clínico" })).toBe("error desconocido");
    expect(redactError("string suelto")).toBe("error desconocido");
  });
});

describe("scanSourceForUnsafeLogs — casos sintéticos", () => {
  it("detecta console.* con cuerpo de request o campo clínico", () => {
    const bad = [
      `console.log("body", req.body);`,
      `console.warn("nota", note.content);`,
      `console.error("triaje", motivo);`,
    ].join("\n");
    const violations = scanSourceForUnsafeLogs(bad);
    expect(violations).toHaveLength(3);
    expect(violations.every(v => v.rule === "clinical-arg")).toBe(true);
    expect(violations[0].line).toBe(1);
  });

  it("detecta el objeto de error desnudo solo con bareErrorCheck", () => {
    const bad = `console.error("Gemini failed:", error);`;
    expect(scanSourceForUnsafeLogs(bad)).toEqual([]);
    const violations = scanSourceForUnsafeLogs(bad, { bareErrorCheck: true });
    expect(violations).toHaveLength(1);
    expect(violations[0].rule).toBe("bare-error");
  });

  it("logs seguros no producen violaciones", () => {
    const ok = [
      `console.warn("[sync] fallo subiendo tabla/id:", redactError(err));`,
      `console.error("fallo:", error.message);`,
      `console.log("paciente sincronizado", patient.id);`,
    ].join("\n");
    expect(scanSourceForUnsafeLogs(ok, { bareErrorCheck: true })).toEqual([]);
  });
});

describe("scanSourceForUnsafeLogs — código fuente real", () => {
  it("server.ts no loguea cuerpos clínicos ni errores desnudos", () => {
    const source = readFileSync(path.join(ROOT, "server.ts"), "utf8");
    expect(scanSourceForUnsafeLogs(source, { bareErrorCheck: true })).toEqual([]);
  });

  it("src/**/*.{ts,tsx} no loguea campos clínicos ni PII", () => {
    const offenders: Record<string, unknown> = {};
    for (const file of collectSources(path.join(ROOT, "src"))) {
      const violations = scanSourceForUnsafeLogs(readFileSync(file, "utf8"));
      if (violations.length) offenders[path.relative(ROOT, file)] = violations;
    }
    expect(offenders).toEqual({});
  });
});
