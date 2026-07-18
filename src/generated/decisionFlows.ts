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
  instrument?: string;
  cie11Code?: string;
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
            "next": "ans_q_duracion",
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
            "next": "ans_q_duracion",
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
            "next": "ans_q_duracion",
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
            "next": "ans_q_duracion",
            "recommendation": {
              "text": "Síntomas mínimos (GAD-7 0-4). No cumple criterio de severidad clínica del cribado.",
              "source": "knowledge/02-evaluacion-pruebas.md"
            }
          }
        ]
      },
      "ans_q_duracion": {
        "question": "¿La preocupación excesiva está presente la mayoría de los días desde hace 6 meses o más? (0 = no, 1 = sí)",
        "branches": [
          {
            "condition": {
              "scoreGte": 1
            },
            "next": "ans_q_estresor",
            "evidences": [
              "ans_duracion"
            ]
          },
          {
            "condition": {
              "scoreGte": 0,
              "scoreLte": 0
            },
            "next": "ans_q_estresor",
            "evidences": [
              "adapt_duracion_corta"
            ]
          }
        ]
      },
      "ans_q_estresor": {
        "question": "¿El inicio está ligado a un estresor psicosocial identificable (últimos 3 meses)? (0 = no, 1 = sí)",
        "branches": [
          {
            "condition": {
              "scoreGte": 1
            },
            "next": "phq9_cribado",
            "evidences": [
              "adapt_estresor"
            ]
          },
          {
            "condition": {
              "scoreGte": 0,
              "scoreLte": 0
            },
            "next": "phq9_cribado"
          }
        ]
      },
      "phq9_cribado": {
        "instrument": "PHQ-9",
        "branches": [
          {
            "condition": {
              "scoreGte": 10
            },
            "evidences": [
              "dep_comorb_severidad"
            ],
            "recommendation": {
              "text": "Cribado cruzado PHQ-9 ≥10: severidad depresiva clínicamente significativa. Valorar comorbilidad o diferencial depresivo — abrir el flujo de depresión para contrastar la hipótesis (incluye ítem 9 de riesgo).",
              "source": "knowledge/02-evaluacion-pruebas.md"
            }
          },
          {
            "condition": {
              "scoreGte": 0,
              "scoreLte": 9
            },
            "recommendation": {
              "text": "Cribado cruzado PHQ-9 <10: sin severidad depresiva clínicamente significativa en este cribado.",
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
      },
      {
        "id": "ans_duracion",
        "label": "Preocupación presente la mayoría de los días durante al menos 6 meses",
        "source": "CIE-11 6B00 / DSM-5-TR criterio de duración de TAG (curado provisionalmente — pendiente de revisión en PSI-46)"
      },
      {
        "id": "adapt_estresor",
        "label": "Inicio ligado a un estresor psicosocial identificable (últimos 3 meses)",
        "source": "CIE-11 6B43 trastorno de adaptación — reacción a estresor identificable (curado provisionalmente — pendiente de revisión en PSI-46)"
      },
      {
        "id": "adapt_duracion_corta",
        "label": "Cuadro que no alcanza el criterio de duración del TAG (< 6 meses)",
        "source": "CIE-11 6B43 trastorno de adaptación — síntomas que no cumplen criterios de otro trastorno mental (curado provisionalmente — pendiente de revisión en PSI-46)"
      },
      {
        "id": "dep_comorb_severidad",
        "label": "Severidad depresiva clínicamente significativa en cribado cruzado (PHQ-9 ≥10)",
        "source": "knowledge/02-evaluacion-pruebas.md"
      }
    ],
    "hypotheses": [
      {
        "id": "ans_generalizada",
        "label": "Trastorno de Ansiedad Generalizada",
        "instrument": "GAD-7",
        "cie11Code": "6B00",
        "criteria": [
          "ans_preocupacion_excesiva",
          "ans_severidad_clinica",
          "ans_sintomas_fisicos",
          "ans_deterioro_funcional",
          "ans_duracion"
        ]
      },
      {
        "id": "tr_adaptativo",
        "label": "Trastorno de adaptación (diferencial)",
        "cie11Code": "6B43",
        "criteria": [
          "adapt_estresor",
          "adapt_duracion_corta",
          "ans_deterioro_funcional"
        ]
      },
      {
        "id": "dep_comorbida",
        "label": "Depresión comórbida (diferencial — abrir flujo de depresión)",
        "instrument": "PHQ-9",
        "cie11Code": "6A70",
        "criteria": [
          "dep_comorb_severidad"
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
            "next": "dep_q_duracion",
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
            "next": "dep_q_duracion",
            "recommendation": {
              "text": "Ítem 9 del PHQ-9 en 0: sin indicadores de riesgo suicida en este ítem. Cribado de riesgo sigue siendo obligatorio en la entrevista (Flujo 1).",
              "source": "knowledge/02-evaluacion-pruebas.md"
            }
          }
        ]
      },
      "dep_q_duracion": {
        "question": "¿Los síntomas llevan presentes 2 semanas o más, la mayor parte del día casi cada día? (0 = no, 1 = sí)",
        "branches": [
          {
            "condition": {
              "scoreGte": 1
            },
            "next": "dep_q_estresor",
            "evidences": [
              "dep_duracion"
            ]
          },
          {
            "condition": {
              "scoreGte": 0,
              "scoreLte": 0
            },
            "next": "dep_q_estresor",
            "evidences": [
              "adapt_duracion_corta"
            ]
          }
        ]
      },
      "dep_q_estresor": {
        "question": "¿El inicio está ligado a un estresor psicosocial identificable (últimos 3 meses)? (0 = no, 1 = sí)",
        "branches": [
          {
            "condition": {
              "scoreGte": 1
            },
            "next": "gad7_cribado",
            "evidences": [
              "adapt_estresor"
            ]
          },
          {
            "condition": {
              "scoreGte": 0,
              "scoreLte": 0
            },
            "next": "gad7_cribado"
          }
        ]
      },
      "gad7_cribado": {
        "instrument": "GAD-7",
        "branches": [
          {
            "condition": {
              "scoreGte": 10
            },
            "evidences": [
              "ans_comorb_severidad"
            ],
            "recommendation": {
              "text": "Cribado cruzado GAD-7 ≥10: severidad ansiosa clínicamente significativa. Valorar comorbilidad o diferencial ansioso — abrir el flujo de ansiedad generalizada para contrastar la hipótesis.",
              "source": "knowledge/02-evaluacion-pruebas.md"
            }
          },
          {
            "condition": {
              "scoreGte": 0,
              "scoreLte": 9
            },
            "recommendation": {
              "text": "Cribado cruzado GAD-7 <10: sin severidad ansiosa clínicamente significativa en este cribado.",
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
      },
      {
        "id": "adapt_estresor",
        "label": "Inicio ligado a un estresor psicosocial identificable (últimos 3 meses)",
        "source": "CIE-11 6B43 trastorno de adaptación — reacción a estresor identificable (curado provisionalmente — pendiente de revisión en PSI-46)"
      },
      {
        "id": "adapt_duracion_corta",
        "label": "Cuadro que no alcanza el umbral sindrómico completo del episodio depresivo (duración < 2 semanas)",
        "source": "CIE-11 6B43 trastorno de adaptación — síntomas que no cumplen criterios de otro trastorno mental (curado provisionalmente — pendiente de revisión en PSI-46)"
      },
      {
        "id": "ans_comorb_severidad",
        "label": "Severidad ansiosa clínicamente significativa en cribado cruzado (GAD-7 ≥10)",
        "source": "knowledge/02-evaluacion-pruebas.md"
      }
    ],
    "hypotheses": [
      {
        "id": "dep_mayor",
        "label": "Depresión Mayor",
        "instrument": "PHQ-9",
        "cie11Code": "6A70",
        "criteria": [
          "dep_animo_bajo",
          "dep_anhedonia",
          "dep_severidad_clinica",
          "dep_deterioro_funcional",
          "dep_duracion"
        ]
      },
      {
        "id": "tr_adaptativo",
        "label": "Trastorno de adaptación (diferencial)",
        "cie11Code": "6B43",
        "criteria": [
          "adapt_estresor",
          "adapt_duracion_corta",
          "dep_deterioro_funcional"
        ]
      },
      {
        "id": "ans_comorbida",
        "label": "Ansiedad generalizada comórbida (diferencial — abrir flujo de ansiedad)",
        "instrument": "GAD-7",
        "cie11Code": "6B00",
        "criteria": [
          "ans_comorb_severidad"
        ]
      }
    ]
  }
];
