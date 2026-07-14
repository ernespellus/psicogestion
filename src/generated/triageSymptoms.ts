/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// AUTO-GENERADO por `scripts/compile-knowledge.ts` a partir de `knowledge/`.
// NO EDITAR A MANO — los cambios se pierden en la siguiente compilación.
// Regenerar con: npm run compile:knowledge

export interface GeneratedTriageSymptom {
  id: string;
  label: string;
  synonyms: string[];
  flows: string[];
  evidences?: string[];
  source: string;
}

export const TRIAGE_SYMPTOMS: GeneratedTriageSymptom[] = [
  {
    "id": "apatia",
    "label": "Apatía / pérdida de interés",
    "synonyms": [
      "apatia",
      "sin ganas",
      "no le apetece",
      "le cuesta levantarse",
      "no disfruta",
      "perdida de interes",
      "anhedonia"
    ],
    "flows": [
      "depresion"
    ],
    "evidences": [
      "dep_anhedonia"
    ],
    "source": "knowledge/protocolos/adultos-depresion.md"
  },
  {
    "id": "llanto",
    "label": "Llanto frecuente",
    "synonyms": [
      "llora",
      "llanto",
      "ganas de llorar",
      "llora por las noches"
    ],
    "flows": [
      "depresion"
    ],
    "evidences": [
      "dep_animo_bajo"
    ],
    "source": "knowledge/protocolos/adultos-depresion.md"
  },
  {
    "id": "preocupacion",
    "label": "Preocupación excesiva",
    "synonyms": [
      "preocupado",
      "preocupada",
      "le preocupa todo",
      "no puede dejar de pensar",
      "preocupacion excesiva"
    ],
    "flows": [
      "ansiedad"
    ],
    "evidences": [
      "ans_preocupacion_excesiva"
    ],
    "source": "knowledge/protocolos/adultos-ansiedad.md"
  },
  {
    "id": "nerviosismo",
    "label": "Nerviosismo / inquietud",
    "synonyms": [
      "nervioso",
      "nerviosa",
      "inquieto",
      "inquieta",
      "en tension",
      "tension muscular"
    ],
    "flows": [
      "ansiedad"
    ],
    "evidences": [
      "ans_sintomas_fisicos"
    ],
    "source": "knowledge/protocolos/adultos-ansiedad.md"
  },
  {
    "id": "insomnio",
    "label": "Alteración del sueño",
    "synonyms": [
      "no duerme bien",
      "insomnio",
      "se despierta por la noche",
      "le cuesta dormir"
    ],
    "flows": [
      "ansiedad"
    ],
    "evidences": [
      "ans_sintomas_fisicos"
    ],
    "source": "knowledge/protocolos/adultos-ansiedad.md"
  },
  {
    "id": "evitacion",
    "label": "Evitación de situaciones",
    "synonyms": [
      "evita",
      "evita situaciones",
      "no quiere salir",
      "evitacion"
    ],
    "flows": [
      "ansiedad"
    ],
    "source": "knowledge/protocolos/adultos-ansiedad.md"
  }
];
