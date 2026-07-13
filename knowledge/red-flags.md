---
id: red-flags
title: "Banderas rojas deterministas"
source: "knowledge/00-reglas-nucleo.md; knowledge/02-evaluacion-pruebas.md; knowledge/protocolos/pareja.md"
---

# Banderas rojas deterministas (PSI-21, ADR-10)

Reglas locales, sin IA, sin conexión. El ítem 9 del PHQ-9 y el ítem 9 del BDI-II se
capturan como pasos-pregunta dedicados de los flujos (`knowledge/flows/`) — **nunca**
se derivan del total. EAT-26, SCOFF y CTS-2 se evalúan sobre `results[]` (puntuaciones
estructuradas de PSI-17, ver `src/utils/instruments.ts`).

```yaml
rules:
  - id: riesgo_suicida_phq9
    label: "Riesgo suicida — PHQ-9 ítem 9 > 0"
    source: "knowledge/00-reglas-nucleo.md"
    trigger:
      kind: answer
      stepId: phq9_item9
      op: gt
      value: 0
    action: "Evaluación específica inmediata de riesgo (ideación→plan→medios→intentos previos→protectores) y plan de seguridad (Stanley & Brown, 2012). Documentar todo por escrito."
  - id: riesgo_suicida_bdi2
    label: "Riesgo suicida — BDI-II ítem 9 ≥ 2"
    source: "knowledge/00-reglas-nucleo.md"
    trigger:
      kind: answer
      stepId: bdi2_item9
      op: gte
      value: 2
    action: "Evaluación específica inmediata de riesgo (ideación→plan→medios→intentos previos→protectores) y plan de seguridad (Stanley & Brown, 2012). Documentar todo por escrito."
  - id: tca_eat26
    label: "TCA — EAT-26 por encima del punto de corte"
    source: "knowledge/02-evaluacion-pruebas.md"
    trigger:
      kind: resultScore
      instrument: EAT-26
      op: gte
      value: 20
    action: "Derivación a valoración médica ANTES de intervención psicológica; tratamiento coordinado (endocrino + USM/unidad TCA)."
  - id: tca_scoff
    label: "TCA — SCOFF por encima del punto de corte"
    source: "knowledge/02-evaluacion-pruebas.md"
    trigger:
      kind: resultScore
      instrument: SCOFF
      op: gte
      value: 2
    action: "Evaluación completa + valoración médica antes de intervención psicológica."
  - id: violencia_pareja_cts2
    label: "Violencia en la pareja — CTS-2 positivo"
    source: "knowledge/protocolos/pareja.md"
    trigger:
      kind: resultScore
      instrument: CTS-2
      op: gte
      value: 1
    action: "Terapia de pareja conjunta contraindicada; abordaje individual + recursos especializados (016)."
```
