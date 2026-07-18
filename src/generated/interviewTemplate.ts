/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// AUTO-GENERADO por `scripts/compile-knowledge.ts` a partir de `knowledge/`.
// NO EDITAR A MANO — los cambios se pierden en la siguiente compilación.
// Regenerar con: npm run compile:knowledge

export interface GeneratedInterviewItem {
  id: string;
  label: string;
  type: "text" | "yesno_notes" | "number";
  required?: boolean;
  alertOnYes?: boolean;
  source: string;
}

export interface GeneratedInterviewSection {
  id: string;
  title: string;
  source: string;
  items: GeneratedInterviewItem[];
}

export interface GeneratedInterviewTemplate {
  templateId: string;
  sections: GeneratedInterviewSection[];
}

export const INTERVIEW_TEMPLATE: GeneratedInterviewTemplate = {
  "templateId": "anamnesis_adulto",
  "sections": [
    {
      "id": "demanda",
      "title": "Demanda y expectativas",
      "source": "knowledge/01-conceptualizacion.md",
      "items": [
        {
          "id": "demanda_paciente",
          "label": "Qué pide el paciente con sus palabras; quién deriva; expectativas",
          "type": "text",
          "required": true,
          "source": "knowledge/01-conceptualizacion.md"
        }
      ]
    },
    {
      "id": "problema_actual",
      "title": "Problema actual",
      "source": "knowledge/01-conceptualizacion.md",
      "items": [
        {
          "id": "problema_descripcion",
          "label": "Descripción conductual: qué hace/piensa/siente/evita; frecuencia, intensidad, duración",
          "type": "text",
          "required": true,
          "source": "knowledge/01-conceptualizacion.md"
        },
        {
          "id": "problema_inicio_curso",
          "label": "Inicio, curso y desencadenantes identificables",
          "type": "text",
          "required": true,
          "source": "knowledge/01-conceptualizacion.md"
        },
        {
          "id": "problema_parametros",
          "label": "Situaciones en que aparece/no aparece (discriminantes); qué lo alivia y qué lo empeora",
          "type": "text",
          "required": true,
          "source": "knowledge/01-conceptualizacion.md"
        }
      ]
    },
    {
      "id": "impacto",
      "title": "Consecuencias e impacto funcional",
      "source": "knowledge/01-conceptualizacion.md",
      "items": [
        {
          "id": "impacto_funcional",
          "label": "Impacto en trabajo, relaciones, ocio y autonomía; qué ha dejado de hacer",
          "type": "text",
          "required": true,
          "source": "knowledge/01-conceptualizacion.md"
        }
      ]
    },
    {
      "id": "intentos_previos",
      "title": "Intentos de solución previos",
      "source": "knowledge/01-conceptualizacion.md",
      "items": [
        {
          "id": "intentos_solucion",
          "label": "Qué ha probado (incluidos tratamientos anteriores y su resultado) — los intentos fallidos suelen ser parte del mantenimiento",
          "type": "text",
          "required": true,
          "source": "knowledge/01-conceptualizacion.md"
        }
      ]
    },
    {
      "id": "historia",
      "title": "Historia",
      "source": "knowledge/01-conceptualizacion.md",
      "items": [
        {
          "id": "historia_biografia",
          "label": "Biografía relevante e historia de aprendizaje del problema",
          "type": "text",
          "required": true,
          "source": "knowledge/01-conceptualizacion.md"
        },
        {
          "id": "historia_familiar",
          "label": "Antecedentes familiares",
          "type": "text",
          "required": true,
          "source": "knowledge/01-conceptualizacion.md"
        }
      ]
    },
    {
      "id": "salud",
      "title": "Salud, medicación, sueño y sustancias",
      "source": "knowledge/01-conceptualizacion.md",
      "items": [
        {
          "id": "salud_medicacion",
          "label": "Enfermedades y medicación actual",
          "type": "text",
          "required": true,
          "source": "knowledge/01-conceptualizacion.md"
        },
        {
          "id": "salud_sustancias",
          "label": "Consumo de sustancias",
          "type": "text",
          "required": true,
          "source": "knowledge/01-conceptualizacion.md"
        },
        {
          "id": "salud_sueno_chequeo",
          "label": "Sueño y último chequeo médico (descartar organicidad)",
          "type": "text",
          "required": true,
          "source": "knowledge/01-conceptualizacion.md"
        }
      ]
    },
    {
      "id": "riesgo",
      "title": "Cribado de riesgo (obligatorio)",
      "source": "knowledge/00-reglas-nucleo.md; knowledge/01-conceptualizacion.md",
      "items": [
        {
          "id": "riesgo_ideacion",
          "label": "Cribado explícito de ideación suicida — SIEMPRE, aunque la demanda no sea afectiva",
          "type": "yesno_notes",
          "required": true,
          "alertOnYes": true,
          "source": "knowledge/00-reglas-nucleo.md; knowledge/01-conceptualizacion.md"
        }
      ]
    },
    {
      "id": "recursos",
      "title": "Recursos, apoyo social y valores",
      "source": "knowledge/01-conceptualizacion.md",
      "items": [
        {
          "id": "recursos_apoyo",
          "label": "Fortalezas, apoyo social, qué le importa (orienta objetivos)",
          "type": "text",
          "required": true,
          "source": "knowledge/01-conceptualizacion.md"
        }
      ]
    }
  ]
};
