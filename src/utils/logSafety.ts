/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Seguridad de logs (PSI-56). Invariante de la Constitución: notas clínicas,
// motivos de consulta y PII jamás salen en claro por consola ni en mensajes de
// error. Este módulo es puro (sin dependencias) para poder usarse tanto en el
// servidor (server.ts) como en el frontend, y para que el test-lint
// (`logSafety.test.ts`) escanee el código fuente real con `scanSourceForUnsafeLogs`.

/**
 * Reduce un error desconocido a un texto seguro para loguear: solo `.message`
 * truncado. Nunca serializa el objeto entero (los errores de @google/genai
 * pueden incrustar el prompt completo, que en informes incluye notas clínicas).
 */
export function redactError(err: unknown): string {
  const message = (err as { message?: unknown } | null | undefined)?.message;
  return typeof message === "string" ? message.slice(0, 200) : "error desconocido";
}

export interface LogViolation {
  line: number;      // 1-indexed en el fuente escaneado
  rule: "clinical-arg" | "bare-error";
  snippet: string;   // la línea ofensora, recortada
}

// Tokens que identifican cuerpos/campos clínicos o secretos en un argumento de
// console.*. `req.body` cubre el volcado de cuerpos de request en el server.
const CLINICAL_TOKENS = [
  "req.body",
  ".content",
  "motivo",
  ".dni",
  "sessionNotes",
  "masterKey",
  ".password",
  "redFlagAnswers",
  ".answers",
  ".meta.result",
];

// console.<metodo>( ... )  — se analiza el contenido entre paréntesis línea a línea.
const CONSOLE_CALL = /console\.(log|warn|error|info|debug)\s*\(([^\n]*)/;

// Objeto de error desnudo como argumento final: `, error)` / `, err)` / `, e)`.
// `error.message`, `redactError(err)` etc. no matchean (va seguido de `)` o `,`).
const BARE_ERROR_ARG = /,\s*(error|err|e)\s*[),]/;

/**
 * Escanea un fichero fuente y devuelve las líneas con logs inseguros.
 *
 * Regla `clinical-arg` (siempre): un `console.*` cuyo argumento contiene un
 * token clínico/sensible (p. ej. `console.log("nota", note.content)`).
 * Regla `bare-error` (con `opts.bareErrorCheck`, pensada para server.ts): un
 * `console.*` que recibe el objeto de error entero en vez de `.message` o
 * `redactError(...)` — los errores de SDK pueden incrustar el prompt.
 */
export function scanSourceForUnsafeLogs(
  source: string,
  opts?: { bareErrorCheck?: boolean },
): LogViolation[] {
  const violations: LogViolation[] = [];
  const lines = source.split("\n");

  lines.forEach((line, idx) => {
    const call = line.match(CONSOLE_CALL);
    if (!call) return;
    const args = call[2];

    if (CLINICAL_TOKENS.some(token => args.includes(token))) {
      violations.push({ line: idx + 1, rule: "clinical-arg", snippet: line.trim().slice(0, 160) });
      return;
    }

    if (opts?.bareErrorCheck && BARE_ERROR_ARG.test(args)) {
      violations.push({ line: idx + 1, rule: "bare-error", snippet: line.trim().slice(0, 160) });
    }
  });

  return violations;
}
