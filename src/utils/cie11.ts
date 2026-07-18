/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface CIE11Diagnosis {
  code: string;
  name: string;
  synonyms: string[];
  chapter: string;
  description: string;
}

export const CIE11_DIAGNOSES: CIE11Diagnosis[] = [
  {
    code: "6A02",
    name: "Trastorno del espectro del autismo",
    synonyms: ["autismo", "tea", "asperger", "neurodesarrollo"],
    chapter: "Trastornos del neurodesarrollo",
    description: "Caracterizado por déficits persistentes en la capacidad para iniciar y sostener la interacción social y la comunicación recíproca, y por patrones de comportamiento, intereses o actividades restrictivos, repetitivos e inflexibles."
  },
  {
    code: "6A03",
    name: "Trastorno por déficit de atención con hiperactividad",
    synonyms: ["tdah", "hiperactividad", "atención", "impulsividad"],
    chapter: "Trastornos del neurodesarrollo",
    description: "Caracterizado por un patrón persistente de inatención y/o hiperactividad-impulsividad que tiene un impacto directo sobre el funcionamiento académico, ocupacional o social."
  },
  {
    code: "6A20",
    name: "Esquizofrenia",
    synonyms: ["esquizofrenia", "psicosis", "delirios", "alucinaciones"],
    chapter: "Esquizofrenia u otros trastornos psicóticos primarios",
    description: "Caracterizado por perturbaciones significativas en la percepción, el pensamiento, la afectividad, el comportamiento y la autoconciencia. Los síntomas incluyen delirios, alucinaciones y desorganización del pensamiento."
  },
  {
    code: "6A60",
    name: "Trastorno bipolar tipo I",
    synonyms: ["bipolar", "bipolaridad", "manía", "depresión bipolar"],
    chapter: "Trastornos bipolares o trastornos relacionados",
    description: "Trastorno episódico del estado de ánimo definido por la ocurrencia de al menos un episodio maníaco o mixto, alternado generalmente con episodios depresivos."
  },
  {
    code: "6A61",
    name: "Trastorno bipolar tipo II",
    synonyms: ["bipolar tipo ii", "hipomanía", "depresión recurrente"],
    chapter: "Trastornos bipolares o trastornos relacionados",
    description: "Caracterizado por la presencia de uno o más episodios depresivos mayores acompañados por al menos un episodio hipomaníaco."
  },
  {
    code: "6A70",
    name: "Trastorno depresivo de episodio único",
    synonyms: ["depresión", "episodio depresivo", "tristeza", "apatía", "melancolía"],
    chapter: "Trastornos depresivos",
    description: "Presencia de un único episodio depresivo caracterizado por ánimo deprimido, pérdida de interés y placer, disminución de la energía y fatiga durante al menos dos semanas."
  },
  {
    code: "6A71",
    name: "Trastorno depresivo recurrente",
    synonyms: ["depresión recurrente", "depresión mayor", "episodios repetidos"],
    chapter: "Trastornos depresivos",
    description: "Caracterizado por un historial de dos o más episodios depresivos separados por un intervalo de al menos varios meses sin perturbación significativa del estado de ánimo."
  },
  {
    code: "6A72",
    name: "Trastorno distímico (Distimia)",
    synonyms: ["distimia", "depresión crónica", "desánimo persistente"],
    chapter: "Trastornos depresivos",
    description: "Caracterizado por un estado de ánimo crónicamente deprimido que persiste durante la mayor parte del día, durante al menos dos años, pero que no cumple con los criterios de severidad del trastorno depresivo mayor."
  },
  {
    code: "6B00",
    name: "Trastorno de ansiedad generalizada",
    synonyms: ["ansiedad generalizada", "tag", "preocupación crónica", "nerviosismo", "ansiedad"],
    chapter: "Trastornos de ansiedad o trastornos relacionados con el miedo",
    description: "Ansiedad y preocupación generalizadas y persistentes, de carácter excesivo, sobre diversos acontecimientos o actividades cotidianas, acompañadas de tensión motora o hiperactividad autonómica."
  },
  {
    code: "6B01",
    name: "Trastorno de pánico",
    synonyms: ["crisis de pánico", "ataque de pánico", "crisis de ansiedad", "agorafobia"],
    chapter: "Trastornos de ansiedad o trastornos relacionados con el miedo",
    description: "Caracterizado por ataques de pánico recurrentes e inesperados que no están limitados a una situación o circunstancia particular, seguidos por una preocupación persistente por tener nuevos ataques."
  },
  {
    code: "6B02",
    name: "Agorafobia",
    synonyms: ["agorafobia", "espacios abiertos", "multitudes", "fobia a salir"],
    chapter: "Trastornos de ansiedad o trastornos relacionados con el miedo",
    description: "Miedo o ansiedad marcados y desproporcionados ante situaciones donde escapar podría ser difícil o no haber ayuda disponible, como transporte público, espacios abiertos o multitudes."
  },
  {
    code: "6B03",
    name: "Trastorno de ansiedad social",
    synonyms: ["fobia social", "ansiedad social", "miedo al ridículo", "timidez extrema"],
    chapter: "Trastornos de ansiedad o trastornos relacionados con el miedo",
    description: "Miedo o ansiedad intensos ante una o más situaciones sociales en las que el individuo puede ser examinado o evaluado por otros."
  },
  {
    code: "6B20",
    name: "Trastorno obsesivo-compulsivo",
    synonyms: ["toc", "obsesiones", "compulsiones", "manías de limpieza", "comprobación"],
    chapter: "Trastorno obsesivo-compulsivo o trastornos relacionados",
    description: "Caracterizado por la presencia de obsesiones (ideas, imágenes o impulsos intrusivos y no deseados) y/o compulsiones (conductas repetitivas o actos mentales que el sujeto se siente impulsado a realizar)."
  },
  {
    code: "6B40",
    name: "Trastorno de estrés postraumático",
    synonyms: ["tept", "trauma", "estrés postraumático", "flashbacks", "pesadillas"],
    chapter: "Trastornos específicamente asociados con el estrés",
    description: "Se desarrolla tras la exposición a un evento extremadamente amenazante u horroroso. Se caracteriza por revivir el trauma (flashbacks), evitación de estímulos asociados y un estado de hiperalerta."
  },
  {
    code: "6B41",
    name: "Trastorno de estrés postraumático complejo",
    synonyms: ["tept complejo", "trauma complejo", "abuso continuado", "desregulación emocional"],
    chapter: "Trastornos específicamente asociados con el estrés",
    description: "Surge tras traumas prolongados y repetitivos. Incluye los síntomas del TEPT sumados a graves alteraciones en la regulación del afecto, autoconcepto negativo y dificultades en las relaciones."
  },
  {
    code: "6B43",
    name: "Trastorno de adaptación",
    synonyms: ["adaptativo", "reacción a estrés", "estresor identificable", "crisis vital", "problemas de adaptación"],
    chapter: "Trastornos específicamente asociados con el estrés",
    description: "Reacción desadaptativa a un estresor psicosocial identificable (habitualmente en el último mes y dentro de los 6 meses del estresor), con preocupación por él o sus consecuencias y deterioro funcional; los síntomas suelen remitir al resolverse el estresor o al desarrollarse nuevas estrategias de afrontamiento."
  },
  {
    code: "6B60",
    name: "Trastorno de duelo prolongado",
    synonyms: ["duelo patológico", "pérdida", "luto crónico", "fallecimiento"],
    chapter: "Trastornos específicamente asociados con el estrés",
    description: "Respuesta de duelo anormalmente prolongada y clínicamente incapacitante ante la muerte de un ser querido, que excede las normas culturales o sociales esperables."
  },
  {
    code: "6D10",
    name: "Anorexia nerviosa",
    synonyms: ["anorexia", "tca", "pérdida de peso", "distorsión corporal"],
    chapter: "Trastornos de la conducta alimentaria",
    description: "Caracterizado por una restricción severa de la ingesta de alimentos que conduce a un peso corporal significativamente bajo, acompañado de un miedo intenso a ganar peso y distorsión de la imagen corporal."
  },
  {
    code: "6D11",
    name: "Bulimia nerviosa",
    synonyms: ["bulimia", "atracones", "purgas", "tca", "vómitos"],
    chapter: "Trastornos de la conducta alimentaria",
    description: "Caracterizado por episodios repetidos de atracones de comida seguidos de conductas compensatorias inapropiadas, como el vómito autoinducido, el uso excesivo de laxantes o el ejercicio extremo."
  },
  {
    code: "7A00",
    name: "Insomnio crónico",
    synonyms: ["insomnio", "sueño", "dificultad para dormir", "desvelarse"],
    chapter: "Trastornos del ciclo sueño-vigilia",
    description: "Dificultad persistente para iniciar o mantener el sueño, o sueño no reparador, que ocurre a pesar de condiciones adecuadas para dormir y causa malestar o deterioro clínico significativo por más de 3 meses."
  },
  {
    code: "6C50",
    name: "Trastorno por juego de azar",
    synonyms: ["ludopatía", "juego patológico", "apuestas", "casino"],
    chapter: "Trastornos debidos a comportamientos adictivos",
    description: "Patrón persistente de comportamiento de juego de azar caracterizado por la pérdida de control sobre el juego, el aumento de la prioridad otorgada al juego y la continuación a pesar de consecuencias negativas."
  },
  {
    code: "6C51",
    name: "Trastorno por uso de videojuegos",
    synonyms: ["adicción al móvil", "adicción a videojuegos", "gaming disorder", "pantallas"],
    chapter: "Trastornos debidos a comportamientos adictivos",
    description: "Caracterizado por un patrón de comportamiento de juego digital persistente o recurrente, que se traduce en un deterioro del control sobre el juego y problemas en ámbitos personales, familiares y sociales."
  },
  {
    code: "QD85",
    name: "Síndrome de desgaste ocupacional (Burnout)",
    synonyms: ["burnout", "estrés laboral", "quemado", "desgaste profesional", "agotamiento"],
    chapter: "Factores que influyen en el estado de salud (Problemas asociados con el empleo)",
    description: "Resultado de un estrés crónico en el lugar de trabajo que no ha sido manejado con éxito. Se caracteriza por sentimientos de agotamiento de la energía, distanciamiento mental del trabajo y eficacia profesional reducida."
  },
  {
    code: "6D70",
    name: "Trastorno de inestabilidad emocional de la personalidad (Límite)",
    synonyms: ["tlp", "trastorno límite de la personalidad", "inestabilidad", "impulsividad afectiva"],
    chapter: "Trastornos de la personalidad y rasgos relacionados",
    description: "Caracterizado por un patrón generalizado de inestabilidad en las relaciones interpersonales, la autoimagen y los afectos, junto con una marcada impulsividad."
  }
];

export function searchCIE11(query: string): CIE11Diagnosis[] {
  if (!query) return [];
  const q = query.toLowerCase().trim();
  return CIE11_DIAGNOSES.filter(diag => {
    return (
      diag.code.toLowerCase().includes(q) ||
      diag.name.toLowerCase().includes(q) ||
      diag.chapter.toLowerCase().includes(q) ||
      diag.description.toLowerCase().includes(q) ||
      diag.synonyms.some(syn => syn.toLowerCase().includes(q))
    );
  });
}
