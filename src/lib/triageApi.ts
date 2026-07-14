/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Cliente del endpoint `/api/gemini/triage` (PSI-48b, ADR-16). Envía ÚNICAMENTE el
// motivo de consulta y el consentimiento de IA — jamás nombre, DNI, contacto ni texto
// de notas clínicas. `buildTriagePayload` es pura para poder testear la minimización
// del payload sin red.

import { apiFetch } from "./api";
import type { TriageAISymptom } from "../utils/triage";

export type { TriageAISymptom };

/** Payload exacto enviado al servidor — nunca más campos que estos dos. */
export function buildTriagePayload(motivo: string, aiConsent: boolean): { motivo: string; aiConsent: boolean } {
  return { motivo, aiConsent };
}

/**
 * Llama a `/api/gemini/triage`. Sin consentimiento (403) o ante cualquier fallo de
 * red/servidor, devuelve una lista vacía sin lanzar — la UI sigue funcionando con el
 * matching local (`runLocalTriage`), nunca se rompe por falta de IA.
 */
export async function fetchTriageAI(motivo: string, aiConsent: boolean): Promise<TriageAISymptom[]> {
  try {
    const response = await apiFetch("/api/gemini/triage", {
      method: "POST",
      body: JSON.stringify(buildTriagePayload(motivo, aiConsent)),
    });
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data.symptoms) ? data.symptoms : [];
  } catch {
    return [];
  }
}
