/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// AUTO-GENERADO por `scripts/compile-knowledge.ts` a partir de `knowledge/`.
// NO EDITAR A MANO — los cambios se pierden en la siguiente compilación.
// Regenerar con: npm run compile:knowledge

export interface GeneratedCondition {
  scoreGte?: number;
  scoreLte?: number;
  answer?: string | number;
}

export interface GeneratedRecommendation {
  text: string;
  source: string;
}

export interface GeneratedBranch {
  condition: GeneratedCondition;
  next?: string;
  recommendation?: GeneratedRecommendation;
  evidences?: string[];
}

export interface GeneratedStep {
  question?: string;
  instrument?: string;
  branches: GeneratedBranch[];
}

export interface GeneratedCriterion {
  id: string;
  label: string;
  source: string;
}

export interface GeneratedHypothesis {
  id: string;
  label: string;
  criteria: string[];
}

export interface GeneratedFlow {
  id: string;
  title: string;
  source: string;
  firstStep: string;
  steps: Record<string, GeneratedStep>;
  criteria?: GeneratedCriterion[];
  hypotheses?: GeneratedHypothesis[];
}

export const DECISION_FLOWS: GeneratedFlow[] = [
  {
    "id": "ansiedad",
    "title": "Ansiedad generalizada — cribado y severidad (GAD-7)",
    "source": "knowledge/protocolos/adultos-ansiedad.md; knowledge/02-evaluacion-pruebas.md",
    "firstStep": "gad7_total",
    "steps": {
      "gad7_total": {
        "instrument": "GAD-7",
        "branches": [
          {
            "condition": {
              "scoreGte": 15
            },
            "evidences": [
              "ans_severidad_clinica"
            ],
            "recommendation": {
              "text": "Ansiedad generalizada grave (GAD-7 ≥15). 1ª línea: TCC específica para TAG — modelo de intolerancia a la incertidumbre, metacognitivo o de Borkovec (Div.12: fuerte; NICE CG113); monitorizar PSWQ + GAD-7.",
              "source": "knowledge/protocolos/adultos-ansiedad.md"
            }
          },
          {
            "condition": {
              "scoreGte": 10,
              "scoreLte": 14
            },
            "evidences": [
              "ans_severidad_clinica"
            ],
            "recommendation": {
              "text": "Ansiedad generalizada moderada (GAD-7 10-14). 1ª línea: TCC específica para TAG según análisis funcional (Div.12: fuerte; NICE CG113).",
              "source": "knowledge/protocolos/adultos-ansiedad.md"
            }
          },
          {
            "condition": {
              "scoreGte": 5,
              "scoreLte": 9
            },
            "recommendation": {
              "text": "Ansiedad generalizada leve (GAD-7 5-9). Vigilancia activa o intervención breve; reevaluar en 2-4 semanas.",
              "source": "knowledge/02-evaluacion-pruebas.md"
            }
          },
          {
            "condition": {
              "scoreGte": 0,
              "scoreLte": 4
            },
            "recommendation": {
              "text": "Síntomas mínimos (GAD-7 0-4). No cumple criterio de severidad clínica del cribado.",
              "source": "knowledge/02-evaluacion-pruebas.md"
            }
          }
        ]
      }
    },
    "criteria": [
      {
        "id": "ans_preocupacion_excesiva",
        "label": "Preocupación excesiva y difícil de controlar, la mayoría de los días",
        "source": "CIE-11 6B00 / DSM-5-TR criterio A de TAG (curado provisionalmente por el arquitecto de PSI-21 — no transcrito literalmente en la skill; pendiente de revisión en PSI-46)"
      },
      {
        "id": "ans_severidad_clinica",
        "label": "Severidad clínicamente significativa en el cribado psicométrico (GAD-7 ≥10)",
        "source": "knowledge/02-evaluacion-pruebas.md"
      },
      {
        "id": "ans_sintomas_fisicos",
        "label": "Síntomas físicos asociados (tensión muscular, inquietud, alteración del sueño)",
        "source": "CIE-11 6B00 / DSM-5-TR criterio C de TAG (curado provisionalmente — pendiente de revisión en PSI-46)"
      },
      {
        "id": "ans_deterioro_funcional",
        "label": "Deterioro funcional relevante (trabajo, relaciones, autonomía) — WSAS/WHODAS",
        "source": "knowledge/02-evaluacion-pruebas.md (curado provisionalmente — pendiente de revisión en PSI-46)"
      }
    ],
    "hypotheses": [
      {
        "id": "ans_generalizada",
        "label": "Trastorno de Ansiedad Generalizada",
        "criteria": [
          "ans_preocupacion_excesiva",
          "ans_severidad_clinica",
          "ans_sintomas_fisicos",
          "ans_deterioro_funcional"
        ]
      }
    ]
  },
  {
    "id": "depresion",
    "title": "Depresión — cribado y severidad (PHQ-9)",
    "source": "knowledge/protocolos/adultos-depresion.md; knowledge/02-evaluacion-pruebas.md",
    "firstStep": "phq9_total",
    "steps": {
      "phq9_total": {
        "instrument": "PHQ-9",
        "branches": [
          {
            "condition": {
              "scoreGte": 20
            },
            "next": "phq9_item9",
            "evidences": [
              "dep_severidad_clinica"
            ],
            "recommendation": {
              "text": "Depresión grave (PHQ-9 ≥20). 1ª línea equivalente en evidencia: Activación Conductual, Terapia Cognitiva o Terapia Interpersonal según análisis funcional; valorar combinación TCC+fármaco y coordinar psiquiatría por gravedad.",
              "source": "knowledge/protocolos/adultos-depresion.md"
            }
          },
          {
            "condition": {
              "scoreGte": 15,
              "scoreLte": 19
            },
            "next": "phq9_item9",
            "evidences": [
              "dep_severidad_clinica"
            ],
            "recommendation": {
              "text": "Depresión moderadamente grave (PHQ-9 15-19). 1ª línea equivalente en evidencia: Activación Conductual, Terapia Cognitiva o Terapia Interpersonal según análisis funcional (Div.12: fuerte; NICE NG222); monitorizar PHQ-9/BDI-II cada 2 semanas.",
              "source": "knowledge/protocolos/adultos-depresion.md"
            }
          },
          {
            "condition": {
              "scoreGte": 10,
              "scoreLte": 14
            },
            "next": "phq9_item9",
            "evidences": [
              "dep_severidad_clinica"
            ],
            "recommendation": {
              "text": "Depresión moderada (PHQ-9 10-14). 1ª línea equivalente en evidencia: Activación Conductual, Terapia Cognitiva, Terapia Interpersonal o Terapia de Solución de Problemas según análisis funcional.",
              "source": "knowledge/protocolos/adultos-depresion.md"
            }
          },
          {
            "condition": {
              "scoreGte": 5,
              "scoreLte": 9
            },
            "next": "phq9_item9",
            "recommendation": {
              "text": "Depresión leve (PHQ-9 5-9). Vigilancia activa o intervención breve según análisis funcional; reevaluar en 2-4 semanas.",
              "source": "knowledge/protocolos/adultos-depresion.md"
            }
          },
          {
            "condition": {
              "scoreGte": 0,
              "scoreLte": 4
            },
            "next": "phq9_item9",
            "recommendation": {
              "text": "Síntomas mínimos (PHQ-9 0-4). No cumple criterio de severidad clínica del cribado; monitorizar si persiste la demanda.",
              "source": "knowledge/02-evaluacion-pruebas.md"
            }
          }
        ]
      },
      "phq9_item9": {
        "question": "Ítem 9 del PHQ-9 (pensamientos de autolesión o de que estaría mejor muerto/a), puntuación 0-3",
        "branches": [
          {
            "condition": {
              "scoreGte": 1
            },
            "recommendation": {
              "text": "Bandera roja: riesgo suicida (PHQ-9 ítem 9 > 0), con independencia del total. Evaluación específica inmediata (ideación→plan→medios→intentos previos→protectores) y plan de seguridad (Stanley & Brown, 2012); documentar todo por escrito.",
              "source": "knowledge/00-reglas-nucleo.md"
            }
          },
          {
            "condition": {
              "scoreGte": 0,
              "scoreLte": 0
            },
            "recommendation": {
              "text": "Ítem 9 del PHQ-9 en 0: sin indicadores de riesgo suicida en este ítem. Cribado de riesgo sigue siendo obligatorio en la entrevista (Flujo 1).",
              "source": "knowledge/02-evaluacion-pruebas.md"
            }
          }
        ]
      }
    },
    "criteria": [
      {
        "id": "dep_animo_bajo",
        "label": "Estado de ánimo deprimido la mayor parte del día, casi cada día",
        "source": "CIE-11 6A70.0 / DSM-5-TR criterio A1 de episodio depresivo mayor (curado provisionalmente por el arquitecto de PSI-21 — no transcrito literalmente en la skill; pendiente de revisión en PSI-46)"
      },
      {
        "id": "dep_anhedonia",
        "label": "Anhedonia marcada: pérdida de interés o placer",
        "source": "CIE-11 6A70.0 / DSM-5-TR criterio A2 de episodio depresivo mayor (curado provisionalmente por el arquitecto de PSI-21 — no transcrito literalmente en la skill; pendiente de revisión en PSI-46)"
      },
      {
        "id": "dep_severidad_clinica",
        "label": "Severidad clínicamente significativa en el cribado psicométrico (PHQ-9 ≥10)",
        "source": "knowledge/02-evaluacion-pruebas.md"
      },
      {
        "id": "dep_deterioro_funcional",
        "label": "Deterioro funcional relevante (trabajo, relaciones, autonomía) — WSAS/WHODAS",
        "source": "knowledge/02-evaluacion-pruebas.md (curado provisionalmente — pendiente de revisión en PSI-46)"
      },
      {
        "id": "dep_duracion",
        "label": "Duración de los síntomas de al menos 2 semanas",
        "source": "CIE-11 6A70 / DSM-5-TR criterio de duración de episodio depresivo mayor (curado provisionalmente por el arquitecto de PSI-21 — no transcrito literalmente en la skill; pendiente de revisión en PSI-46)"
      }
    ],
    "hypotheses": [
      {
        "id": "dep_mayor",
        "label": "Depresión Mayor",
        "criteria": [
          "dep_animo_bajo",
          "dep_anhedonia",
          "dep_severidad_clinica",
          "dep_deterioro_funcional",
          "dep_duracion"
        ]
      }
    ]
  }
];
