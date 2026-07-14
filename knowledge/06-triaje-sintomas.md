---
id: triaje-sintomas
title: "Diccionario de síntomas para triaje de motivo de consulta"
source: "knowledge/00-reglas-nucleo.md"
---

# Triaje de motivo de consulta → síntomas → flujos (PSI-48, ADR-16)

Diccionario cerrado síntoma→sinónimos que marca el techo de vocabulario del triaje
híbrido de motivo de consulta (ADR-16): el matching local (`src/utils/triage.ts`) y la
extracción opcional con IA (`server.ts`, endpoint `/api/gemini/triage`) **nunca**
introducen un síntoma fuera de este diccionario. Cada síntoma referencia el/los flujo(s)
de `knowledge/flows/*.flow.md` a los que da acceso directo y, opcionalmente, el/los
`criteria[].id` de esos flujos que aporta como evidencia al tracker de hipótesis
(ADR-15) cuando el clínico confirma el chip.

El diccionario crece vía `knowledge/` y el bucle de curación de PSI-46; por ahora cubre
depresión y ansiedad (los dos flujos existentes de PSI-21).

```yaml
symptoms:
  - id: apatia
    label: "Apatía / pérdida de interés"
    synonyms: ["apatia", "sin ganas", "no le apetece", "le cuesta levantarse", "no disfruta", "perdida de interes", "anhedonia"]
    flows: [depresion]
    evidences: [dep_anhedonia]
    source: "knowledge/protocolos/adultos-depresion.md"
  - id: llanto
    label: "Llanto frecuente"
    synonyms: ["llora", "llanto", "ganas de llorar", "llora por las noches"]
    flows: [depresion]
    evidences: [dep_animo_bajo]
    source: "knowledge/protocolos/adultos-depresion.md"
  - id: preocupacion
    label: "Preocupación excesiva"
    synonyms: ["preocupado", "preocupada", "le preocupa todo", "no puede dejar de pensar", "preocupacion excesiva"]
    flows: [ansiedad]
    evidences: [ans_preocupacion_excesiva]
    source: "knowledge/protocolos/adultos-ansiedad.md"
  - id: nerviosismo
    label: "Nerviosismo / inquietud"
    synonyms: ["nervioso", "nerviosa", "inquieto", "inquieta", "en tension", "tension muscular"]
    flows: [ansiedad]
    evidences: [ans_sintomas_fisicos]
    source: "knowledge/protocolos/adultos-ansiedad.md"
  - id: insomnio
    label: "Alteración del sueño"
    synonyms: ["no duerme bien", "insomnio", "se despierta por la noche", "le cuesta dormir"]
    flows: [ansiedad]
    evidences: [ans_sintomas_fisicos]
    source: "knowledge/protocolos/adultos-ansiedad.md"
  - id: evitacion
    label: "Evitación de situaciones"
    synonyms: ["evita", "evita situaciones", "no quiere salir", "evitacion"]
    flows: [ansiedad]
    source: "knowledge/protocolos/adultos-ansiedad.md"
```
