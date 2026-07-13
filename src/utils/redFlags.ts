/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Banderas rojas deterministas (PSI-21b, ADR-10). 100% locales: funcionan sin IA y
// sin conexión. Las reglas son DATOS compilados desde `knowledge/red-flags.md`
// (PSI-21a) — este módulo solo las evalúa, nunca las declara a mano.
//
// Regla dura: el ítem 9 del PHQ-9 (y el ítem 9 del BDI-II) se leen de `answers`,
// keyed por el id del paso-pregunta dedicado del flujo (`phq9_item9`/`bdi2_item9`) —
// JAMÁS se derivan del total. Ver `knowledge/flows/depresion.flow.md`.

import { RED_FLAG_RULES } from "../generated/redFlags";
import type { EvaluationResult } from "../types";

export interface RedFlagContext {
  /** Respuestas de pasos-pregunta del flujo, keyed por stepId (p. ej. `phq9_item9`). */
  answers?: Record<string, number | string>;
  /** Resultados estructurados de instrumentos (PSI-17), p. ej. EAT-26/SCOFF/CTS-2. */
  results?: EvaluationResult[];
}

export interface RedFlag {
  id: string;
  label: string;
  source: string;
  action: string;
}

function matchesOp(value: number, op: "gt" | "gte" | "eq", threshold: number): boolean {
  switch (op) {
    case "gt":
      return value > threshold;
    case "gte":
      return value >= threshold;
    case "eq":
      return value === threshold;
    default:
      return false;
  }
}

/**
 * Evalúa todas las reglas de `RED_FLAG_RULES` contra el contexto dado. Pura y
 * determinista: mismo contexto → mismas banderas siempre. No requiere consentimiento
 * de IA ni conexión — es el motor de seguridad de ADR-10.
 */
export function evaluateRedFlags(ctx: RedFlagContext): RedFlag[] {
  const flags: RedFlag[] = [];

  for (const rule of RED_FLAG_RULES) {
    if (rule.trigger.kind === "answer") {
      const stepId = rule.trigger.stepId;
      if (!stepId) continue;
      const value = ctx.answers?.[stepId];
      if (typeof value !== "number") continue;
      if (matchesOp(value, rule.trigger.op, rule.trigger.value)) {
        flags.push({ id: rule.id, label: rule.label, source: rule.source, action: rule.action });
      }
    } else if (rule.trigger.kind === "resultScore") {
      const instrument = rule.trigger.instrument;
      if (!instrument) continue;
      const result = ctx.results?.find(r => r.instrument === instrument);
      if (!result) continue;
      if (matchesOp(result.rawScore, rule.trigger.op, rule.trigger.value)) {
        flags.push({ id: rule.id, label: rule.label, source: rule.source, action: rule.action });
      }
    }
  }

  return flags;
}
