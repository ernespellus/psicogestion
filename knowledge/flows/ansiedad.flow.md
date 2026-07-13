---
id: ansiedad
title: "Ansiedad generalizada — cribado y severidad (GAD-7)"
source: "knowledge/protocolos/adultos-ansiedad.md; knowledge/02-evaluacion-pruebas.md"
---

# Flujo: Ansiedad generalizada (GAD-7 → severidad)

Cribado con GAD-7 (`knowledge/02-evaluacion-pruebas.md`) y recomendación de protocolo
de primera línea para TAG (`knowledge/protocolos/adultos-ansiedad.md`) según severidad.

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
        evidences: [ans_severidad_clinica]
        recommendation:
          text: "Ansiedad generalizada grave (GAD-7 ≥15). 1ª línea: TCC específica para TAG — modelo de intolerancia a la incertidumbre, metacognitivo o de Borkovec (Div.12: fuerte; NICE CG113); monitorizar PSWQ + GAD-7."
          source: "knowledge/protocolos/adultos-ansiedad.md"
      - condition: { scoreGte: 10, scoreLte: 14 }
        evidences: [ans_severidad_clinica]
        recommendation:
          text: "Ansiedad generalizada moderada (GAD-7 10-14). 1ª línea: TCC específica para TAG según análisis funcional (Div.12: fuerte; NICE CG113)."
          source: "knowledge/protocolos/adultos-ansiedad.md"
      - condition: { scoreGte: 5, scoreLte: 9 }
        recommendation:
          text: "Ansiedad generalizada leve (GAD-7 5-9). Vigilancia activa o intervención breve; reevaluar en 2-4 semanas."
          source: "knowledge/02-evaluacion-pruebas.md"
      - condition: { scoreGte: 0, scoreLte: 4 }
        recommendation:
          text: "Síntomas mínimos (GAD-7 0-4). No cumple criterio de severidad clínica del cribado."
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
hypotheses:
  - id: ans_generalizada
    label: "Trastorno de Ansiedad Generalizada"
    criteria:
      - ans_preocupacion_excesiva
      - ans_severidad_clinica
      - ans_sintomas_fisicos
      - ans_deterioro_funcional
```
