/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Cliente del endpoint `/api/gemini/structure-note` (PSI-30).
// Recibe solo el texto ya transcrito localmente (nunca audio) y devuelve
// una nota estructurada en formato SOAP (borrador siempre editable).
//
// El servidor verifica `aiProcessingConsent` en la BD (no se fía del cliente).
// Sin consentimiento, devuelve 403 y la UI muestra la plantilla SOAP local
// (sin IA, sin dependencia de Gemini).
//
// `structureNote` es pura para poder testear la llamada sin red.

import { apiFetch } from "./api";

/**
 * Llama a `/api/gemini/structure-note` para estructurar texto transcrito
 * en formato SOAP (borrador editable, nunca se guarda sin revisión).
 *
 * Sin consentimiento (403) o ante cualquier fallo de red/servidor, devuelve
 * `null` — la UI muestra la plantilla SOAP local como fallback determinista.
 */
export async function structureNote(
  patientId: string,
  rawText: string,
): Promise<string | null> {
  try {
    const response = await apiFetch("/api/gemini/structure-note", {
      method: "POST",
      body: JSON.stringify({ patientId, rawText }),
    });
    if (response.status === 403) return null; // Sin consentimiento.
    if (!response.ok) return null;
    const data = await response.json();
    return (data.structuredText as string) ?? null;
  } catch {
    return null;
  }
}
