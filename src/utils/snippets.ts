/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Snippets / atajos de texto para notas clínicas (PSI-31).
 * Un snippet es un atajo como /mse que se expande a texto completo.
 * Se almacenan en localStorage y se aprenden de forma adaptativa.
 */

/** Un snippet: trigger (ej. "/mse") → texto expandido. */
export interface Snippet {
  trigger: string; // ej. "/mse" — debe empezar con "/"
  expanded: string; // texto completo de expansión
  /** Cuántas veces se ha usado (para ordenar por frecuencia). */
  useCount: number;
}

const SNIPPETS_STORAGE_KEY = "psico_snippets";

/** Catálogo inicial de snippets clínicos en español. */
export const DEFAULT_SNIPPETS: Snippet[] = [
  {
    trigger: "/mse",
    expanded:
      "Exploración del Estado Mental:\n• Aspecto general: ",
    useCount: 0,
  },
  {
    trigger: "/s",
    expanded: "Sesión ",
    useCount: 0,
  },
  {
    trigger: "/hx",
    expanded: "Historia clínica: ",
    useCount: 0,
  },
  {
    trigger: "/dx",
    expanded: "Diagnóstico: ",
    useCount: 0,
  },
  {
    trigger: "/rx",
    expanded: "Conducta a seguir: ",
    useCount: 0,
  },
  {
    trigger: "/pe",
    expanded:
      "Exploración Psicológica:\n• Estado de ánimo: ",
    useCount: 0,
  },
  {
    trigger: "/obs",
    expanded: "Observación clínica: ",
    useCount: 0,
  },
  {
    trigger: "/obj",
    expanded: "Objetivos de la sesión: ",
    useCount: 0,
  },
  {
    trigger: "/plan",
    expanded: "Plan terapéutico: ",
    useCount: 0,
  },
  {
    trigger: "/evol",
    expanded: "Evolución desde la última sesión: ",
    useCount: 0,
  },
];

/** Obtiene todos los snippets almacenados (融合 con defaults si no hay nada guardado). */
export function getSnippets(): Snippet[] {
  try {
    const raw = localStorage.getItem(SNIPPETS_STORAGE_KEY);
    if (!raw) return [...DEFAULT_SNIPPETS];
    const stored: Snippet[] = JSON.parse(raw);
    // Fusionar: defaults cubren nuevos triggers que el usuario no haya definido
    const storedTriggers = new Set(stored.map(s => s.trigger));
    const merged = [...stored];
    for (const def of DEFAULT_SNIPPETS) {
      if (!storedTriggers.has(def.trigger)) merged.push(def);
    }
    return merged;
  } catch {
    return [...DEFAULT_SNIPPETS];
  }
}

/**
 * Devuelve los snippets cuyo trigger empieza con `prefix`.
 * Ordenados por frecuencia de uso.
 */
export function getSnippetSuggestions(prefix: string): Snippet[] {
  if (!prefix.startsWith("/")) return [];
  const all = getSnippets();
  return all
    .filter(s => s.trigger.startsWith(prefix.toLowerCase()))
    .sort((a, b) => b.useCount - a.useCount)
    .slice(0, 5);
}

/** Expande un trigger. Devuelve null si no existe. */
export function expandSnippet(trigger: string): string | null {
  const all = getSnippets();
  return all.find(s => s.trigger === trigger.toLowerCase())?.expanded ?? null;
}

/** Incrementa el contador de uso de un snippet y persiste. */
export function useSnippet(trigger: string): void {
  const all = getSnippets();
  const idx = all.findIndex(s => s.trigger === trigger.toLowerCase());
  if (idx === -1) return;
  all[idx] = { ...all[idx], useCount: all[idx].useCount + 1 };
  try {
    localStorage.setItem(SNIPPETS_STORAGE_KEY, JSON.stringify(all));
  } catch {}
}

/** Guarda un snippet definido por el usuario (crea o actualiza). */
export function saveSnippet(trigger: string, expanded: string): void {
  const normalized = trigger.toLowerCase().startsWith("/")
    ? trigger.toLowerCase()
    : `/${trigger.toLowerCase()}`;
  const all = getSnippets();
  const idx = all.findIndex(s => s.trigger === normalized);
  if (idx >= 0) {
    all[idx] = { ...all[idx], expanded };
  } else {
    all.push({ trigger: normalized, expanded, useCount: 0 });
  }
  try {
    localStorage.setItem(SNIPPETS_STORAGE_KEY, JSON.stringify(all));
  } catch {}
}

/** Elimina un snippet por trigger. */
export function deleteSnippet(trigger: string): void {
  const all = getSnippets().filter(s => s.trigger !== trigger.toLowerCase());
  try {
    localStorage.setItem(SNIPPETS_STORAGE_KEY, JSON.stringify(all));
  } catch {}
}
