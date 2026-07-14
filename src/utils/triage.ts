/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Motor puro de triaje local de motivo de consulta (PSI-48, ADR-16).
//
// 100% determinista, sin React/localDB/red: matching por substring (normalizado sin
// tildes/mayúsculas) sobre el diccionario cerrado de `knowledge/06-triaje-sintomas.md`
// (compilado a `src/generated/triageSymptoms.ts`). Nunca introduce un síntoma fuera
// del diccionario — es el techo de vocabulario del triaje (ADR-16).
//
// Se ejecuta SIEMPRE sobre el campo "motivo de consulta"
// (`patient.customFields["Motivo de Consulta"]`), nunca sobre notas clínicas.

import { TRIAGE_SYMPTOMS, GeneratedTriageSymptom } from "../generated/triageSymptoms";

export type TriageSymptom = GeneratedTriageSymptom;

export interface TriageSymptomMatch {
  id: string;
  label: string;
  flows: string[];
  evidences: string[];
  matchedTerm: string;
  source: "local";
}

export interface LocalTriageResult {
  symptoms: TriageSymptomMatch[];
  suggestedFlows: string[];
}

/** Normaliza texto para matching: minúsculas, sin tildes/diacríticos. */
export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

/**
 * Matching determinista por substring del "motivo de consulta" contra los sinónimos
 * del diccionario. Un síntoma aparece como máximo una vez (el primer sinónimo que
 * coincide, en el orden declarado en `knowledge/`). Sin IA, sin conexión.
 */
export function matchSymptomsLocal(
  motivo: string,
  dict: TriageSymptom[] = TRIAGE_SYMPTOMS,
): TriageSymptomMatch[] {
  const normalizedMotivo = normalizeText(motivo ?? "");
  if (normalizedMotivo === "") return [];

  const matches: TriageSymptomMatch[] = [];
  for (const symptom of dict) {
    const matchedTerm = symptom.synonyms.find(syn => normalizedMotivo.includes(normalizeText(syn)));
    if (matchedTerm) {
      matches.push({
        id: symptom.id,
        label: symptom.label,
        flows: symptom.flows,
        evidences: symptom.evidences ?? [],
        matchedTerm,
        source: "local",
      });
    }
  }
  return matches;
}

/** Flujos únicos (orden de primera aparición) sugeridos por un conjunto de síntomas. */
export function suggestedFlowsFromSymptoms(matches: { flows: string[] }[]): string[] {
  const seen = new Set<string>();
  const flows: string[] = [];
  for (const match of matches) {
    for (const flowId of match.flows) {
      if (!seen.has(flowId)) {
        seen.add(flowId);
        flows.push(flowId);
      }
    }
  }
  return flows;
}

/** Ejecuta el triaje local completo: motivo de consulta → síntomas + flujos sugeridos. */
export function runLocalTriage(motivo: string): LocalTriageResult {
  const symptoms = matchSymptomsLocal(motivo);
  return {
    symptoms,
    suggestedFlows: suggestedFlowsFromSymptoms(symptoms),
  };
}

// ---------------------------------------------------------------------------
// Filtro anti-alucinación de la extracción con IA (PSI-48b, ADR-16)
// ---------------------------------------------------------------------------

/** Entidad de síntoma devuelta por la extracción con Gemini (`/api/gemini/triage`). */
export interface TriageAISymptom {
  id: string;
  label: string;
  frequency?: string;
  duration?: string;
}

/**
 * Filtra las entidades devueltas por el modelo contra el diccionario cerrado:
 * cualquier `id` que no exista en `dict` se descarda. El `label` se sobrescribe
 * SIEMPRE con el del diccionario (nunca se persiste ni se muestra texto de
 * `label` redactado por el modelo) — el `id` es la única clave de confianza;
 * `frequency`/`duration` son los únicos campos de texto libre permitidos, por
 * ser metadatos descriptivos y no el síntoma en sí. Pura, sin red — garantía
 * anti-alucinación server-side (ADR-16), nunca se confía en el modelo a ciegas.
 */
export function filterTriageToDictionary(
  raw: TriageAISymptom[],
  dict: TriageSymptom[] = TRIAGE_SYMPTOMS,
): TriageAISymptom[] {
  const byId = new Map(dict.map(s => [s.id, s]));
  const result: TriageAISymptom[] = [];
  for (const entity of raw) {
    const known = byId.get(entity?.id);
    if (!known) continue;
    result.push({
      id: known.id,
      label: known.label,
      ...(entity.frequency ? { frequency: entity.frequency } : {}),
      ...(entity.duration ? { duration: entity.duration } : {}),
    });
  }
  return result;
}

// ---------------------------------------------------------------------------
// Seed de evidencias para el paso sintético de triaje (PSI-48c)
// ---------------------------------------------------------------------------

/**
 * Evidencias (`criteria[].id`) que aportan los síntomas confirmados por el clínico,
 * restringidas a los criterios declarados por el flujo elegido (`flowCriterionIds`).
 * Pura y determinista — alimenta el `seedStep` sintético (`stepId: "__triage__"`) que
 * `useDecisionFlow` antepone al recorrido para que el tracker de hipótesis (ADR-15)
 * ya cuente con la evidencia aportada por el triaje.
 */
export function evidencesForConfirmedSymptoms(
  confirmedSymptomIds: string[],
  flowCriterionIds: string[],
  dict: TriageSymptom[] = TRIAGE_SYMPTOMS,
): string[] {
  const criterionSet = new Set(flowCriterionIds);
  const evidences = new Set<string>();
  for (const id of confirmedSymptomIds) {
    const entry = dict.find(s => s.id === id);
    for (const evidenceId of entry?.evidences ?? []) {
      if (criterionSet.has(evidenceId)) evidences.add(evidenceId);
    }
  }
  return Array.from(evidences);
}
