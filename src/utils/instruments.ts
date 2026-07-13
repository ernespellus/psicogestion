/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Catálogo único de instrumentos psicométricos y sus puntos de corte publicados
// (PSI-17). Sustituye a los dos `COMMON_TESTS` divergentes que había en
// `EvaluationWizard.tsx` y `PatientDetailsPage.tsx`. Datos, no lógica: cada
// corrección debe poder verificarse contra la fuente citada.

export interface CutoffBand {
  min: number;
  max: number;
  severity: string;
}

export interface Instrument {
  acronym: string;
  name: string;
  maxScore: number;
  /** Fuente de los puntos de corte (para citar en informes/dossier). */
  source: string;
  cutoffs: CutoffBand[];
}

export const INSTRUMENTS: Record<string, Instrument> = {
  "PHQ-9": {
    acronym: "PHQ-9",
    name: "Cuestionario de Salud del Paciente-9 (depresión)",
    maxScore: 27,
    source: "Kroenke, Spitzer & Williams (2001)",
    cutoffs: [
      { min: 0, max: 4, severity: "Mínima" },
      { min: 5, max: 9, severity: "Leve" },
      { min: 10, max: 14, severity: "Moderada" },
      { min: 15, max: 19, severity: "Moderadamente grave" },
      { min: 20, max: 27, severity: "Grave" },
    ],
  },
  "GAD-7": {
    acronym: "GAD-7",
    name: "Escala de Trastorno de Ansiedad Generalizada-7",
    maxScore: 21,
    source: "Spitzer, Kroenke, Williams & Löwe (2006)",
    cutoffs: [
      { min: 0, max: 4, severity: "Mínima" },
      { min: 5, max: 9, severity: "Leve" },
      { min: 10, max: 14, severity: "Moderada" },
      { min: 15, max: 21, severity: "Grave" },
    ],
  },
  "BDI-II": {
    acronym: "BDI-II",
    name: "Inventario de Depresión de Beck-II",
    maxScore: 63,
    source: "Beck, Steer & Brown (1996)",
    cutoffs: [
      { min: 0, max: 13, severity: "Mínima" },
      { min: 14, max: 19, severity: "Leve" },
      { min: 20, max: 28, severity: "Moderada" },
      { min: 29, max: 63, severity: "Grave" },
    ],
  },
  "BAI": {
    acronym: "BAI",
    name: "Inventario de Ansiedad de Beck",
    maxScore: 63,
    source: "Beck, Epstein, Brown & Steer (1988)",
    cutoffs: [
      { min: 0, max: 7, severity: "Mínima" },
      { min: 8, max: 15, severity: "Leve" },
      { min: 16, max: 25, severity: "Moderada" },
      { min: 26, max: 63, severity: "Grave" },
    ],
  },
  "STAI": {
    acronym: "STAI",
    name: "Cuestionario de Ansiedad Estado-Rasgo (por subescala)",
    maxScore: 60,
    source: "Spielberger, Gorsuch & Lushene (1970); baremos orientativos por percentil",
    cutoffs: [
      { min: 0, max: 29, severity: "Baja" },
      { min: 30, max: 44, severity: "Moderada" },
      { min: 45, max: 60, severity: "Alta" },
    ],
  },
  "SCL-90-R": {
    acronym: "SCL-90-R",
    name: "Listado de Síntomas SCL-90-R (Índice de Severidad Global, GSI 0-4)",
    maxScore: 4,
    source: "Derogatis (1994); caseness clínico habitual T≥63 en GSI",
    cutoffs: [
      { min: 0, max: 0.99, severity: "No clínico" },
      { min: 1, max: 1.99, severity: "Leve" },
      { min: 2, max: 2.99, severity: "Moderado" },
      { min: 3, max: 4, severity: "Grave" },
    ],
  },
  "LSAS": {
    acronym: "LSAS",
    name: "Escala de Ansiedad Social de Liebowitz",
    maxScore: 144,
    source: "Mennin et al. (2002)",
    cutoffs: [
      { min: 0, max: 29, severity: "No clínicamente significativa" },
      { min: 30, max: 49, severity: "Leve" },
      { min: 50, max: 64, severity: "Moderada" },
      { min: 65, max: 79, severity: "Marcada" },
      { min: 80, max: 94, severity: "Grave" },
      { min: 95, max: 144, severity: "Muy grave" },
    ],
  },
  "MBI": {
    acronym: "MBI",
    name: "Inventario de Burnout de Maslach (subescala Cansancio Emocional, 0-54)",
    maxScore: 54,
    source: "Maslach & Jackson (1981); nota: el MBI original tiene 3 subescalas — aquí se modela Cansancio Emocional como proxy principal",
    cutoffs: [
      { min: 0, max: 16, severity: "Bajo" },
      { min: 17, max: 26, severity: "Moderado" },
      { min: 27, max: 54, severity: "Alto" },
    ],
  },
  // Alta PSI-21b: banderas rojas deterministas (TCA y violencia de pareja) necesitan
  // estos instrumentos en el catálogo para poder leer su corte desde `results[]`.
  "EAT-26": {
    acronym: "EAT-26",
    name: "Test de Actitudes hacia la Alimentación-26 (cribado de TCA)",
    maxScore: 78,
    source: "Gandarillas et al.; García-Campayo (2005) — knowledge/02-evaluacion-pruebas.md",
    cutoffs: [
      { min: 0, max: 19, severity: "Por debajo del punto de corte" },
      { min: 20, max: 78, severity: "Por encima del punto de corte — riesgo clínico" },
    ],
  },
  "SCOFF": {
    acronym: "SCOFF",
    name: "Cuestionario SCOFF (cribado breve de TCA, 5 ítems sí/no)",
    maxScore: 5,
    source: "García-Campayo (2005) — knowledge/02-evaluacion-pruebas.md",
    cutoffs: [
      { min: 0, max: 1, severity: "Por debajo del punto de corte" },
      { min: 2, max: 5, severity: "Por encima del punto de corte — riesgo clínico" },
    ],
  },
  "CTS-2": {
    acronym: "CTS-2",
    name: "Escala de Tácticas de Conflicto Revisada (cribado de violencia de pareja)",
    maxScore: 100,
    source: "Loinaz et al. — knowledge/02-evaluacion-pruebas.md; knowledge/protocolos/pareja.md",
    cutoffs: [
      { min: 0, max: 0, severity: "Sin indicadores" },
      { min: 1, max: 100, severity: "Indicadores de violencia — contraindica terapia de pareja conjunta" },
    ],
  },
};

/** Severidad calculada a partir de la puntuación bruta y los puntos de corte del instrumento. */
export function scoreToSeverity(acronym: string, rawScore: number): string | undefined {
  const instrument = INSTRUMENTS[acronym];
  if (!instrument) return undefined;
  const band = instrument.cutoffs.find(c => rawScore >= c.min && rawScore <= c.max);
  return band?.severity;
}
