---
id: anamnesis_adulto
title: Entrevista inicial estructurada (anamnesis de adulto)
source: "knowledge/01-conceptualizacion.md; knowledge/00-reglas-nucleo.md"
---

# Entrevista inicial estructurada (anamnesis)

Plantilla compilable de la anamnesis mínima del Paso 1 de
`knowledge/01-conceptualizacion.md`. La app la renderiza como checklist/formulario
en el subapartado "Evaluación" de la ficha del paciente; las respuestas se guardan
estructuradas en `Patient.initialInterview` con la versión de knowledge vigente.

Principios:

- El cribado de riesgo es **obligatorio siempre**, aunque la demanda no sea afectiva
  (`knowledge/00-reglas-nucleo.md`). Una respuesta afirmativa dispara un aviso
  determinista en la UI — nunca lo decide una IA.
- Cada ítem cita su fuente; un ítem puede marcarse como "omitido" conscientemente
  (≠ sin responder) para que el progreso refleje decisiones clínicas, no huecos.
- La recogida sistemática de información y la medición rutinaria mejoran los
  resultados clínicos (measurement-based care: Fortney et al., 2017,
  *A Tipping Point for Measurement-Based Care*, Psychiatr Serv 68(2):179-188,
  doi:10.1176/appi.ps.201500439).

```yaml
templateId: anamnesis_adulto
sections:
  - id: demanda
    title: "Demanda y expectativas"
    source: "knowledge/01-conceptualizacion.md"
    items:
      - id: demanda_paciente
        label: "Qué pide el paciente con sus palabras; quién deriva; expectativas"
        type: text
        required: true
        source: "knowledge/01-conceptualizacion.md"
  - id: problema_actual
    title: "Problema actual"
    source: "knowledge/01-conceptualizacion.md"
    items:
      - id: problema_descripcion
        label: "Descripción conductual: qué hace/piensa/siente/evita; frecuencia, intensidad, duración"
        type: text
        required: true
        source: "knowledge/01-conceptualizacion.md"
      - id: problema_inicio_curso
        label: "Inicio, curso y desencadenantes identificables"
        type: text
        required: true
        source: "knowledge/01-conceptualizacion.md"
      - id: problema_parametros
        label: "Situaciones en que aparece/no aparece (discriminantes); qué lo alivia y qué lo empeora"
        type: text
        required: true
        source: "knowledge/01-conceptualizacion.md"
  - id: impacto
    title: "Consecuencias e impacto funcional"
    source: "knowledge/01-conceptualizacion.md"
    items:
      - id: impacto_funcional
        label: "Impacto en trabajo, relaciones, ocio y autonomía; qué ha dejado de hacer"
        type: text
        required: true
        source: "knowledge/01-conceptualizacion.md"
  - id: intentos_previos
    title: "Intentos de solución previos"
    source: "knowledge/01-conceptualizacion.md"
    items:
      - id: intentos_solucion
        label: "Qué ha probado (incluidos tratamientos anteriores y su resultado) — los intentos fallidos suelen ser parte del mantenimiento"
        type: text
        required: true
        source: "knowledge/01-conceptualizacion.md"
  - id: historia
    title: "Historia"
    source: "knowledge/01-conceptualizacion.md"
    items:
      - id: historia_biografia
        label: "Biografía relevante e historia de aprendizaje del problema"
        type: text
        required: true
        source: "knowledge/01-conceptualizacion.md"
      - id: historia_familiar
        label: "Antecedentes familiares"
        type: text
        required: true
        source: "knowledge/01-conceptualizacion.md"
  - id: salud
    title: "Salud, medicación, sueño y sustancias"
    source: "knowledge/01-conceptualizacion.md"
    items:
      - id: salud_medicacion
        label: "Enfermedades y medicación actual"
        type: text
        required: true
        source: "knowledge/01-conceptualizacion.md"
      - id: salud_sustancias
        label: "Consumo de sustancias"
        type: text
        required: true
        source: "knowledge/01-conceptualizacion.md"
      - id: salud_sueno_chequeo
        label: "Sueño y último chequeo médico (descartar organicidad)"
        type: text
        required: true
        source: "knowledge/01-conceptualizacion.md"
  - id: riesgo
    title: "Cribado de riesgo (obligatorio)"
    source: "knowledge/00-reglas-nucleo.md; knowledge/01-conceptualizacion.md"
    items:
      - id: riesgo_ideacion
        label: "Cribado explícito de ideación suicida — SIEMPRE, aunque la demanda no sea afectiva"
        type: yesno_notes
        required: true
        alertOnYes: true
        source: "knowledge/00-reglas-nucleo.md; knowledge/01-conceptualizacion.md"
  - id: recursos
    title: "Recursos, apoyo social y valores"
    source: "knowledge/01-conceptualizacion.md"
    items:
      - id: recursos_apoyo
        label: "Fortalezas, apoyo social, qué le importa (orienta objetivos)"
        type: text
        required: true
        source: "knowledge/01-conceptualizacion.md"
```
