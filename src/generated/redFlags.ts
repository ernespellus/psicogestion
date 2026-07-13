/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// AUTO-GENERADO por `scripts/compile-knowledge.ts` a partir de `knowledge/`.
// NO EDITAR A MANO — los cambios se pierden en la siguiente compilación.
// Regenerar con: npm run compile:knowledge

export interface GeneratedRedFlagTrigger {
  kind: "answer" | "resultScore";
  stepId?: string;
  instrument?: string;
  op: "gt" | "gte" | "eq";
  value: number;
}

export interface GeneratedRedFlagRule {
  id: string;
  label: string;
  source: string;
  trigger: GeneratedRedFlagTrigger;
  action: string;
}

export const RED_FLAG_RULES: GeneratedRedFlagRule[] = [
  {
    "id": "riesgo_suicida_phq9",
    "label": "Riesgo suicida — PHQ-9 ítem 9 > 0",
    "source": "knowledge/00-reglas-nucleo.md",
    "trigger": {
      "kind": "answer",
      "stepId": "phq9_item9",
      "op": "gt",
      "value": 0
    },
    "action": "Evaluación específica inmediata de riesgo (ideación→plan→medios→intentos previos→protectores) y plan de seguridad (Stanley & Brown, 2012). Documentar todo por escrito."
  },
  {
    "id": "riesgo_suicida_bdi2",
    "label": "Riesgo suicida — BDI-II ítem 9 ≥ 2",
    "source": "knowledge/00-reglas-nucleo.md",
    "trigger": {
      "kind": "answer",
      "stepId": "bdi2_item9",
      "op": "gte",
      "value": 2
    },
    "action": "Evaluación específica inmediata de riesgo (ideación→plan→medios→intentos previos→protectores) y plan de seguridad (Stanley & Brown, 2012). Documentar todo por escrito."
  },
  {
    "id": "tca_eat26",
    "label": "TCA — EAT-26 por encima del punto de corte",
    "source": "knowledge/02-evaluacion-pruebas.md",
    "trigger": {
      "kind": "resultScore",
      "instrument": "EAT-26",
      "op": "gte",
      "value": 20
    },
    "action": "Derivación a valoración médica ANTES de intervención psicológica; tratamiento coordinado (endocrino + USM/unidad TCA)."
  },
  {
    "id": "tca_scoff",
    "label": "TCA — SCOFF por encima del punto de corte",
    "source": "knowledge/02-evaluacion-pruebas.md",
    "trigger": {
      "kind": "resultScore",
      "instrument": "SCOFF",
      "op": "gte",
      "value": 2
    },
    "action": "Evaluación completa + valoración médica antes de intervención psicológica."
  },
  {
    "id": "violencia_pareja_cts2",
    "label": "Violencia en la pareja — CTS-2 positivo",
    "source": "knowledge/protocolos/pareja.md",
    "trigger": {
      "kind": "resultScore",
      "instrument": "CTS-2",
      "op": "gte",
      "value": 1
    },
    "action": "Terapia de pareja conjunta contraindicada; abordaje individual + recursos especializados (016)."
  }
];
