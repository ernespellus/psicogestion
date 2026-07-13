---
id: depresion
title: "Depresión — cribado y severidad (PHQ-9)"
source: "knowledge/protocolos/adultos-depresion.md; knowledge/02-evaluacion-pruebas.md"
---

# Flujo: Depresión (PHQ-9 → severidad → riesgo)

Cribado con PHQ-9 (`knowledge/02-evaluacion-pruebas.md`), severidad orientativa por banda
de corte y comprobación del ítem 9 (riesgo suicida) como **paso independiente** — nunca
derivado del total (regla dura del ticket PSI-21 / `knowledge/00-reglas-nucleo.md`).

Los criterios diagnósticos citados con `CIE-11`/`DSM-5-TR` no están transcritos
literalmente en la skill `psico-supervisor`: son una curación provisional para poder
construir el tracker de hipótesis, pendiente de revisión formal (PSI-46).

```yaml
firstStep: phq9_total
steps:
  phq9_total:
    instrument: PHQ-9
    branches:
      - condition: { scoreGte: 20 }
        next: phq9_item9
        evidences: [dep_severidad_clinica]
        recommendation:
          text: "Depresión grave (PHQ-9 ≥20). 1ª línea equivalente en evidencia: Activación Conductual, Terapia Cognitiva o Terapia Interpersonal según análisis funcional; valorar combinación TCC+fármaco y coordinar psiquiatría por gravedad."
          source: "knowledge/protocolos/adultos-depresion.md"
      - condition: { scoreGte: 15, scoreLte: 19 }
        next: phq9_item9
        evidences: [dep_severidad_clinica]
        recommendation:
          text: "Depresión moderadamente grave (PHQ-9 15-19). 1ª línea equivalente en evidencia: Activación Conductual, Terapia Cognitiva o Terapia Interpersonal según análisis funcional (Div.12: fuerte; NICE NG222); monitorizar PHQ-9/BDI-II cada 2 semanas."
          source: "knowledge/protocolos/adultos-depresion.md"
      - condition: { scoreGte: 10, scoreLte: 14 }
        next: phq9_item9
        evidences: [dep_severidad_clinica]
        recommendation:
          text: "Depresión moderada (PHQ-9 10-14). 1ª línea equivalente en evidencia: Activación Conductual, Terapia Cognitiva, Terapia Interpersonal o Terapia de Solución de Problemas según análisis funcional."
          source: "knowledge/protocolos/adultos-depresion.md"
      - condition: { scoreGte: 5, scoreLte: 9 }
        next: phq9_item9
        recommendation:
          text: "Depresión leve (PHQ-9 5-9). Vigilancia activa o intervención breve según análisis funcional; reevaluar en 2-4 semanas."
          source: "knowledge/protocolos/adultos-depresion.md"
      - condition: { scoreGte: 0, scoreLte: 4 }
        next: phq9_item9
        recommendation:
          text: "Síntomas mínimos (PHQ-9 0-4). No cumple criterio de severidad clínica del cribado; monitorizar si persiste la demanda."
          source: "knowledge/02-evaluacion-pruebas.md"
  phq9_item9:
    question: "Ítem 9 del PHQ-9 (pensamientos de autolesión o de que estaría mejor muerto/a), puntuación 0-3"
    branches:
      - condition: { scoreGte: 1 }
        recommendation:
          text: "Bandera roja: riesgo suicida (PHQ-9 ítem 9 > 0), con independencia del total. Evaluación específica inmediata (ideación→plan→medios→intentos previos→protectores) y plan de seguridad (Stanley & Brown, 2012); documentar todo por escrito."
          source: "knowledge/00-reglas-nucleo.md"
      - condition: { scoreGte: 0, scoreLte: 0 }
        recommendation:
          text: "Ítem 9 del PHQ-9 en 0: sin indicadores de riesgo suicida en este ítem. Cribado de riesgo sigue siendo obligatorio en la entrevista (Flujo 1)."
          source: "knowledge/02-evaluacion-pruebas.md"
criteria:
  - id: dep_animo_bajo
    label: "Estado de ánimo deprimido la mayor parte del día, casi cada día"
    source: "CIE-11 6A70.0 / DSM-5-TR criterio A1 de episodio depresivo mayor (curado provisionalmente por el arquitecto de PSI-21 — no transcrito literalmente en la skill; pendiente de revisión en PSI-46)"
  - id: dep_anhedonia
    label: "Anhedonia marcada: pérdida de interés o placer"
    source: "CIE-11 6A70.0 / DSM-5-TR criterio A2 de episodio depresivo mayor (curado provisionalmente por el arquitecto de PSI-21 — no transcrito literalmente en la skill; pendiente de revisión en PSI-46)"
  - id: dep_severidad_clinica
    label: "Severidad clínicamente significativa en el cribado psicométrico (PHQ-9 ≥10)"
    source: "knowledge/02-evaluacion-pruebas.md"
  - id: dep_deterioro_funcional
    label: "Deterioro funcional relevante (trabajo, relaciones, autonomía) — WSAS/WHODAS"
    source: "knowledge/02-evaluacion-pruebas.md (curado provisionalmente — pendiente de revisión en PSI-46)"
  - id: dep_duracion
    label: "Duración de los síntomas de al menos 2 semanas"
    source: "CIE-11 6A70 / DSM-5-TR criterio de duración de episodio depresivo mayor (curado provisionalmente por el arquitecto de PSI-21 — no transcrito literalmente en la skill; pendiente de revisión en PSI-46)"
hypotheses:
  - id: dep_mayor
    label: "Depresión Mayor"
    criteria:
      - dep_animo_bajo
      - dep_anhedonia
      - dep_severidad_clinica
      - dep_deterioro_funcional
      - dep_duracion
```
