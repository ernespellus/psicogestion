---
id: ansiedad
title: "Ansiedad generalizada — cribado y severidad (GAD-7)"
source: "knowledge/protocolos/adultos-ansiedad.md; knowledge/02-evaluacion-pruebas.md"
---

# Flujo: Ansiedad generalizada (GAD-7 → severidad → diferencial)

Cribado con GAD-7 (`knowledge/02-evaluacion-pruebas.md`) y recomendación de protocolo
de primera línea para TAG (`knowledge/protocolos/adultos-ansiedad.md`) según severidad.
Tras el cribado, dos preguntas de discriminación diferencial (duración ≥6 meses del
TAG, estresor identificable → trastorno de adaptación CIE-11 6B43) y cribado cruzado
con PHQ-9 (comorbilidad/diferencial depresivo), según el Paso 4 de
`knowledge/01-conceptualizacion.md`.

Los criterios diagnósticos citados con `CIE-11`/`DSM-5-TR` no están transcritos
literalmente en la skill `psico-supervisor`: son una curación provisional, pendiente de
revisión formal (PSI-46).

```yaml
firstStep: gad7_total
steps:
  gad7_total:
    instrument: GAD-7
    branches:
      - condition: { scoreGte: 15 }
        next: ans_q_duracion
        evidences: [ans_severidad_clinica]
        recommendation:
          text: "Ansiedad generalizada grave (GAD-7 ≥15). 1ª línea: TCC específica para TAG — modelo de intolerancia a la incertidumbre, metacognitivo o de Borkovec (Div.12: fuerte; NICE CG113); monitorizar PSWQ + GAD-7."
          source: "knowledge/protocolos/adultos-ansiedad.md"
      - condition: { scoreGte: 10, scoreLte: 14 }
        next: ans_q_duracion
        evidences: [ans_severidad_clinica]
        recommendation:
          text: "Ansiedad generalizada moderada (GAD-7 10-14). 1ª línea: TCC específica para TAG según análisis funcional (Div.12: fuerte; NICE CG113)."
          source: "knowledge/protocolos/adultos-ansiedad.md"
      - condition: { scoreGte: 5, scoreLte: 9 }
        next: ans_q_duracion
        recommendation:
          text: "Ansiedad generalizada leve (GAD-7 5-9). Vigilancia activa o intervención breve; reevaluar en 2-4 semanas."
          source: "knowledge/02-evaluacion-pruebas.md"
      - condition: { scoreGte: 0, scoreLte: 4 }
        next: ans_q_duracion
        recommendation:
          text: "Síntomas mínimos (GAD-7 0-4). No cumple criterio de severidad clínica del cribado."
          source: "knowledge/02-evaluacion-pruebas.md"
  ans_q_duracion:
    question: "¿La preocupación excesiva está presente la mayoría de los días desde hace 6 meses o más? (0 = no, 1 = sí)"
    branches:
      - condition: { scoreGte: 1 }
        next: ans_q_estresor
        evidences: [ans_duracion]
      - condition: { scoreGte: 0, scoreLte: 0 }
        next: ans_q_estresor
        evidences: [adapt_duracion_corta]
  ans_q_estresor:
    question: "¿El inicio está ligado a un estresor psicosocial identificable (últimos 3 meses)? (0 = no, 1 = sí)"
    branches:
      - condition: { scoreGte: 1 }
        next: phq9_cribado
        evidences: [adapt_estresor]
      - condition: { scoreGte: 0, scoreLte: 0 }
        next: phq9_cribado
  phq9_cribado:
    instrument: PHQ-9
    branches:
      - condition: { scoreGte: 10 }
        evidences: [dep_comorb_severidad]
        recommendation:
          text: "Cribado cruzado PHQ-9 ≥10: severidad depresiva clínicamente significativa. Valorar comorbilidad o diferencial depresivo — abrir el flujo de depresión para contrastar la hipótesis (incluye ítem 9 de riesgo)."
          source: "knowledge/02-evaluacion-pruebas.md"
      - condition: { scoreGte: 0, scoreLte: 9 }
        recommendation:
          text: "Cribado cruzado PHQ-9 <10: sin severidad depresiva clínicamente significativa en este cribado."
          source: "knowledge/02-evaluacion-pruebas.md"
criteria:
  - id: ans_preocupacion_excesiva
    label: "Preocupación excesiva y difícil de controlar, la mayoría de los días"
    source: "CIE-11 6B00 / DSM-5-TR criterio A de TAG (curado provisionalmente por el arquitecto de PSI-21 — no transcrito literalmente en la skill; pendiente de revisión en PSI-46)"
  - id: ans_severidad_clinica
    label: "Severidad clínicamente significativa en el cribado psicométrico (GAD-7 ≥10)"
    source: "knowledge/02-evaluacion-pruebas.md"
  - id: ans_sintomas_fisicos
    label: "Síntomas físicos asociados (tensión muscular, inquietud, alteración del sueño)"
    source: "CIE-11 6B00 / DSM-5-TR criterio C de TAG (curado provisionalmente — pendiente de revisión en PSI-46)"
  - id: ans_deterioro_funcional
    label: "Deterioro funcional relevante (trabajo, relaciones, autonomía) — WSAS/WHODAS"
    source: "knowledge/02-evaluacion-pruebas.md (curado provisionalmente — pendiente de revisión en PSI-46)"
  - id: ans_duracion
    label: "Preocupación presente la mayoría de los días durante al menos 6 meses"
    source: "CIE-11 6B00 / DSM-5-TR criterio de duración de TAG (curado provisionalmente — pendiente de revisión en PSI-46)"
  - id: adapt_estresor
    label: "Inicio ligado a un estresor psicosocial identificable (últimos 3 meses)"
    source: "CIE-11 6B43 trastorno de adaptación — reacción a estresor identificable (curado provisionalmente — pendiente de revisión en PSI-46)"
  - id: adapt_duracion_corta
    label: "Cuadro que no alcanza el criterio de duración del TAG (< 6 meses)"
    source: "CIE-11 6B43 trastorno de adaptación — síntomas que no cumplen criterios de otro trastorno mental (curado provisionalmente — pendiente de revisión en PSI-46)"
  - id: dep_comorb_severidad
    label: "Severidad depresiva clínicamente significativa en cribado cruzado (PHQ-9 ≥10)"
    source: "knowledge/02-evaluacion-pruebas.md"
hypotheses:
  - id: ans_generalizada
    label: "Trastorno de Ansiedad Generalizada"
    instrument: GAD-7
    cie11Code: "6B00"
    criteria:
      - ans_preocupacion_excesiva
      - ans_severidad_clinica
      - ans_sintomas_fisicos
      - ans_deterioro_funcional
      - ans_duracion
  - id: tr_adaptativo
    label: "Trastorno de adaptación (diferencial)"
    cie11Code: "6B43"
    criteria:
      - adapt_estresor
      - adapt_duracion_corta
      - ans_deterioro_funcional
  - id: dep_comorbida
    label: "Depresión comórbida (diferencial — abrir flujo de depresión)"
    instrument: PHQ-9
    cie11Code: "6A70"
    criteria:
      - dep_comorb_severidad
```
