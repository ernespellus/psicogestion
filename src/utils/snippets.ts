/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Snippets — atajos de texto reutilizables en las notas clínicas (PSI-31).
 *
 * Un snippet es una expansión de texto corta → texto completo, activada
 * al escribir el atajo (empezando por `/`) en un campo de texto.
 *
 * También incluye utilidades para el temporizador de sesión y el precio
 * por defecto.
 */

import type { Appointment } from "../types";
import { localDB } from "./localDB";

// ---------------------------------------------------------------------------
// Snippets
// ---------------------------------------------------------------------------

export interface Snippet {
  id: string;
  trigger: string;   // p. ej. "/mse"
  label: string;     // "Exploración del estado mental"
  content: string;   // texto expandido
  category: "clinical" | "admin" | "billing";
  /** Populated after expansion by expandSnippet(). */
  expanded?: string;
}

/** @deprecated Use useSnippetUsage + updateSnippetUsage instead. */
export function useSnippet(trigger: string): void {
  updateSnippetUsage(trigger);
}

export function getSnippetUsage(trigger: string): number {
  try {
    const stored = localStorage.getItem("psico_snippet_usage");
    const map: Record<string, number> = stored ? JSON.parse(stored) : {};
    return map[trigger] ?? 0;
  } catch {
    return 0;
  }
}

export function updateSnippetUsage(trigger: string): void {
  try {
    const stored = localStorage.getItem("psico_snippet_usage");
    const map: Record<string, number> = stored ? JSON.parse(stored) : {};
    map[trigger] = (map[trigger] ?? 0) + 1;
    localStorage.setItem("psico_snippet_usage", JSON.stringify(map));
  } catch {}
}

export function sortSnippetsByUsage(snippets: Snippet[]): Snippet[] {
  return [...snippets].sort((a, b) => getSnippetUsage(b.trigger) - getSnippetUsage(a.trigger));
}

/**
 * Devuelve snippets que coinciden con el prefijo de trigger dado.
 * Cada resultado incluye `expanded` = contenido completo.
 * Ordenados por frecuencia de uso.
 */
export function getSnippetSuggestions(prefix: string): Snippet[] {
  const all = localStorage.getItem("psico_snippets");
  const userSnippets: Snippet[] = all ? JSON.parse(all) : [];
  const combined = [...DEFAULT_SNIPPETS, ...userSnippets];
  const lower = prefix.toLowerCase();
  return combined
    .filter(s => s.trigger.toLowerCase().startsWith(lower))
    .sort((a, b) => getSnippetUsage(b.trigger) - getSnippetUsage(a.trigger))
    .map(s => ({ ...s, expanded: s.content }));
}

/** Snippets precargados. El usuario puede añadir más desde Ajustes. */
export const DEFAULT_SNIPPETS: Snippet[] = [
  {
    id: "mse",
    trigger: "/mse",
    label: "Exploración del estado mental",
    category: "clinical",
    content: `## Exploración del Estado Mental
**Apariencia:** \n**Conducta:** \n**Estado de ánimo:** \n**Afecto:** \n**Lenguaje:** \n**Pensamiento:** \n**Percepción:** \n**Cognición:** \n**Volemia:** \n**Juicio:** \n**Insight:** `,
  },
  {
    id: "soep",
    trigger: "/soep",
    label: "Nota SOAP",
    category: "clinical",
    content: `## Nota SOAP
**S (Subjetivo):**
**O (Objetivo):**
**E (Evaluación):**
**P (Plan):**`,
  },
  {
    id: "cie",
    trigger: "/cie",
    label: "Código CIE-11",
    category: "clinical",
    content: `**Diagnóstico CIE-11:**
Código:  Descripción:
`,
  },
  {
    id: "inter",
    trigger: "/inter",
    label: "Plan de intervención",
    category: "clinical",
    content: `## Plan de Intervención
**Objetivos:**
**Técnicas:**
**Tareas entre sesiones:**
**Frecuencia:** `,
  },
  {
    id: "evol",
    trigger: "/evol",
    label: "Evolución",
    category: "clinical",
    content: `## Evolución desde la última sesión
El paciente refiere que  Se observa que  En relación con los objetivos terapéuticos, `,
  },
  {
    id: "contra",
    trigger: "/contra",
    label: "Contraindicaciones",
    category: "clinical",
    content: `## Contraindicaciones / Precauciones
-
`,
  },
  {
    id: "ape",
    trigger: "/ape",
    label: "APE (Antecedentes Personales)",
    category: "clinical",
    content: `## Antecedentes Personales
**Médicos:**
**Psiquiátricos:**
**Quirúrgicos:**
**Alergias:**
**Tratamiento farmacológico actual:} `,
  },
  {
    id: "ahf",
    trigger: "/ahf",
    label: "Antecedentes Familiares",
    category: "clinical",
    content: `## Antecedentes Familiares
**Psiquiátricos:**
**Médicos:**
`,
  },
];

/**
 * Dada una cadena de texto y una lista de snippets, devuelve el texto
 * con el trigger reemplazado por el contenido completo (solo el primer match).
 * Si no hay trigger que matchee, devuelve null.
 */
export function expandSnippet(
  text: string,
  snippets: Snippet[],
): { expanded: string; wasExpanded: boolean } {
  for (const s of snippets) {
    const idx = text.lastIndexOf(s.trigger);
    if (idx === -1) continue;
    // Solo expandir si el trigger está al final o seguido de espacio
    const after = text.slice(idx + s.trigger.length);
    if (after === "" || /^\s/.test(after)) {
      const before = text.slice(0, idx);
      const afterRest = after.match(/^\s+(.*)/s)?.[1] ?? "";
      return {
        expanded: before + s.content + (afterRest ? "\n" + afterRest : ""),
        wasExpanded: true,
      };
    }
  }
  return { expanded: text, wasExpanded: false };
}

/**
 * Devuelve todos los triggers de snippet disponibles (para autocompletado).
 */
export function getSnippetTriggers(snippets: Snippet[]): string[] {
  return snippets.map(s => s.trigger);
}

// ---------------------------------------------------------------------------
// Session Timer
// ---------------------------------------------------------------------------

/** Calcula el timestamp (Date.now()) en que debe sonar la alerta de fin de sesión. */
export function sessionEndTime(
  appointment: Pick<Appointment, "date" | "time" | "durationMinutes">,
): number {
  const durationMs = (appointment.durationMinutes ?? 50) * 60 * 1000;
  const start = new Date(`${appointment.date}T${appointment.time || "00:00"}:00`).getTime();
  return start + durationMs;
}

/** Timestamp en que debe sonar el aviso de "5 min restantes". */
export function session5MinWarning(
  appointment: Pick<Appointment, "date" | "time" | "durationMinutes">,
  warningBeforeMinutes = 5,
): number {
  return sessionEndTime(appointment) - warningBeforeMinutes * 60 * 1000;
}

// ---------------------------------------------------------------------------
// Default Session Price (PSI-31)
// ---------------------------------------------------------------------------

export function getDefaultSessionPrice(): number {
  return localDB.getSettings().defaultSessionPrice ?? 60;
}

export function setDefaultSessionPrice(price: number): void {
  const s = localDB.getSettings();
  localDB.saveSettings({ ...s, defaultSessionPrice: price });
}
