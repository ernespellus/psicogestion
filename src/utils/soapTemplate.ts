/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Plantilla SOAP local (PSI-30).
 * Sin IA, sin dependencias externas — disponible siempre aunque Gemini no responda.
 * El clínico puede usarla directamente o como punto de partida antes de dictar.
 *
 * Formato SOAP:
 *   S  — Subjetivo: lo que el paciente dice (percepción, preocupaciones,
 *         emociones expresadas, cambios reportados desde la última sesión).
 *   O  — Objetivo: lo que observa el terapeuta (conducta en sesión, estado
 *         observables, discurso, lenguaje corporal, respuestas emocionales).
 *   A  — Evaluación / Asunción: hipótesis clínica actual, comprensión
 *         integradora del proceso, evaluación de la alianza y los factores
 *         manteniendo el problema.
 *   P  — Plan: objetivo de la próxima sesión, técnicas a aplicar,
 *         tarea entre sesiones si procede, acuerdos con el paciente.
 */

/** Plantilla SOAP en español, lista para redactar. */
export const SOAP_TEMPLATE = `S — SUBJETIVO:
Paciente reporta/indica/comunica:


O — OBJETIVO:
Terapeuta observa/durante la sesión:


A — EVALUACIÓN / ASUNCIÓN:
Hipótesis actual / proceso terapéutico en curso:


P — PLAN:
- Objetivo de la próxima sesión:
- Técnicas:
- Tarea entre sesiones:
`;

/**
 * Devuelve la plantilla SOAP local.
 * Se ofrece como fallback cuando el paciente no ha dado `aiProcessingConsent`
 * o cuando la llamada a Gemini falla (respuesta null).
 */
export function getSoapTemplate(): string {
  return SOAP_TEMPLATE;
}
