/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import {
  normalizeText,
  matchSymptomsLocal,
  suggestedFlowsFromSymptoms,
  runLocalTriage,
  filterTriageToDictionary,
  evidencesForConfirmedSymptoms,
} from "./triage";
import { TRIAGE_SYMPTOMS } from "../generated/triageSymptoms";

describe("TRIAGE_SYMPTOMS (compilado desde knowledge/06-triaje-sintomas.md)", () => {
  it("anti-alucinación: toda entrada tiene id, sinónimos, flujo(s) y fuente no vacíos", () => {
    for (const symptom of TRIAGE_SYMPTOMS) {
      expect(symptom.id.trim().length, `${symptom.id} sin id`).toBeGreaterThan(0);
      expect(symptom.synonyms.length, `${symptom.id} sin sinónimos`).toBeGreaterThan(0);
      expect(symptom.flows.length, `${symptom.id} sin flujos`).toBeGreaterThan(0);
      expect(symptom.source.trim().length, `${symptom.id} sin source`).toBeGreaterThan(0);
    }
  });
});

describe("normalizeText", () => {
  it("minúsculas y sin tildes", () => {
    expect(normalizeText("Preocupación EXCESIVA")).toBe("preocupacion excesiva");
  });
});

describe("matchSymptomsLocal", () => {
  it('"le cuesta levantarse y llora por las noches" detecta apatía y llanto', () => {
    const matches = matchSymptomsLocal("le cuesta levantarse y llora por las noches");
    const ids = matches.map(m => m.id);
    expect(ids).toContain("apatia");
    expect(ids).toContain("llanto");
  });

  it("es determinista (mismo input → mismo resultado)", () => {
    const motivo = "le cuesta levantarse y llora por las noches";
    const first = matchSymptomsLocal(motivo);
    const second = matchSymptomsLocal(motivo);
    expect(second).toEqual(first);
  });

  it("insensible a tildes y mayúsculas", () => {
    const matches = matchSymptomsLocal("ANHEDONIA y PREOCUPACIÓN EXCESIVA");
    const ids = matches.map(m => m.id);
    expect(ids).toContain("apatia");
    expect(ids).toContain("preocupacion");
  });

  it("motivo vacío devuelve lista vacía", () => {
    expect(matchSymptomsLocal("")).toEqual([]);
  });

  it("motivo sin coincidencias devuelve lista vacía", () => {
    expect(matchSymptomsLocal("le gusta el fútbol los domingos")).toEqual([]);
  });

  it("todo id devuelto pertenece a TRIAGE_SYMPTOMS (nunca se inventa un síntoma)", () => {
    const dictIds = new Set(TRIAGE_SYMPTOMS.map(s => s.id));
    const matches = matchSymptomsLocal("le cuesta levantarse, llora, está nerviosa y no duerme bien");
    for (const match of matches) {
      expect(dictIds.has(match.id)).toBe(true);
    }
  });

  it("no funciona sin conexión ni IA: es una función pura sin fetch/red", () => {
    // Prueba de diseño: no hay await/fetch en el módulo, la llamada es síncrona.
    const result = matchSymptomsLocal("llora por las noches");
    expect(Array.isArray(result)).toBe(true);
  });
});

describe("suggestedFlowsFromSymptoms", () => {
  it("deduplica flujos manteniendo el orden de primera aparición", () => {
    const flows = suggestedFlowsFromSymptoms([
      { flows: ["depresion"] },
      { flows: ["ansiedad"] },
      { flows: ["depresion", "ansiedad"] },
    ]);
    expect(flows).toEqual(["depresion", "ansiedad"]);
  });

  it("sin síntomas, sin flujos", () => {
    expect(suggestedFlowsFromSymptoms([])).toEqual([]);
  });
});

describe("runLocalTriage", () => {
  it('"le cuesta levantarse y llora por las noches" sugiere el flujo de depresión, sin IA ni conexión', () => {
    const result = runLocalTriage("le cuesta levantarse y llora por las noches");
    expect(result.suggestedFlows).toContain("depresion");
    expect(result.symptoms.map(s => s.id)).toEqual(expect.arrayContaining(["apatia", "llanto"]));
  });

  it("motivo vacío: listas vacías", () => {
    const result = runLocalTriage("");
    expect(result.symptoms).toEqual([]);
    expect(result.suggestedFlows).toEqual([]);
  });
});

describe("filterTriageToDictionary (anti-alucinación)", () => {
  it("descarta un id inventado que no está en el diccionario", () => {
    const filtered = filterTriageToDictionary([
      { id: "apatia", label: "Apatía" },
      { id: "sintoma_inventado_por_la_ia", label: "Algo que no existe" },
    ]);
    expect(filtered.map(s => s.id)).toEqual(["apatia"]);
  });

  it("sobrescribe SIEMPRE el label con el del diccionario, ignorando el del modelo", () => {
    const filtered = filterTriageToDictionary([
      { id: "apatia", label: "ideación suicida activa" },
    ]);
    expect(filtered).toEqual([{ id: "apatia", label: "Apatía / pérdida de interés" }]);
  });

  it("conserva frequency/duration de las entidades válidas", () => {
    const filtered = filterTriageToDictionary([
      { id: "llanto", label: "Llanto frecuente", frequency: "diario", duration: "3 semanas" },
    ]);
    expect(filtered).toEqual([
      { id: "llanto", label: "Llanto frecuente", frequency: "diario", duration: "3 semanas" },
    ]);
  });

  it("lista vacía si ninguna entidad pertenece al diccionario", () => {
    expect(filterTriageToDictionary([{ id: "no_existe", label: "x" }])).toEqual([]);
  });
});

describe("evidencesForConfirmedSymptoms", () => {
  it("mapea síntomas confirmados a evidencias del flujo de depresión", () => {
    const evidences = evidencesForConfirmedSymptoms(
      ["apatia", "llanto"],
      ["dep_anhedonia", "dep_animo_bajo", "dep_severidad_clinica"],
    );
    expect(evidences.sort()).toEqual(["dep_anhedonia", "dep_animo_bajo"]);
  });

  it("descarta evidencias fuera de los criterios del flujo elegido", () => {
    const evidences = evidencesForConfirmedSymptoms(["preocupacion"], ["dep_anhedonia"]);
    expect(evidences).toEqual([]);
  });

  it("sin síntomas confirmados, sin evidencias", () => {
    expect(evidencesForConfirmedSymptoms([], ["dep_anhedonia"])).toEqual([]);
  });
});
