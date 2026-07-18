/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Catalogo de intervenciones psicologicas con apoyo empirico por diagnostico CIE-11,
// compilado desde `knowledge/protocolos/*.md` y la tabla de procesos de mantenimiento
// de `knowledge/03-seleccion-tratamiento.md`.
//
// PSI-23: recomendador de intervencion basada en evidencia + tareas entre sesiones.

import { CIE11_DIAGNOSES } from "./cie11";

// ---------------------------------------------------------------------------
// Niveles de evidencia (APA/Div.12)
// ---------------------------------------------------------------------------
export type EvidenceLevel = "fuerte" | "moderada" | "emergente";

export const EVIDENCE_LABELS: Record<EvidenceLevel, string> = {
  fuerte: "Evidencia fuerte (ensayos controlados, Div.12/NICE/GPC-SNS)",
  moderada: "Evidencia moderada (ensayos abiertos, series)",
  emergente: "Evidencia emergente (casos, estudios prelim.)",
};

// ---------------------------------------------------------------------------
// Procesos de mantenimiento -> tecnica indicada (knowledge/03-seleccion-tratamiento.md)
// Tabla central: al pedir tecnicas se justifican por el proceso que atacan.
// ---------------------------------------------------------------------------
export interface MaintenanceProcessTechnique {
  process: string;
  technique: string;
  justification: string;
}

export const MAINTENANCE_PROCESS_TECHNIQUES: MaintenanceProcessTechnique[] = [
  {
    process: "Evitacion conductual (R-)",
    technique: "Exposicion graduada en vivo; prevencion de respuesta",
    justification: "La exposicion repetida sin neutralizacion es el mecanismo de cambio nuclear en los trastornos de evitacion.",
  },
  {
    process: "Evitacion interoceptiva",
    technique: "Exposicion interoceptiva [Barlow]",
    justification: "Desactiva el miedo a las sensaciones corporales sin eliminarlas - cambia la interpretacion.",
  },
  {
    process: "Evitacion experiencial amplia",
    technique: "ACT: defusion, aceptacion, accion con valores [Hayes et al., 1999]",
    justification: "Reduce la evitacion experiencial ensin convertir el contenido de la emocion en blanco de reestructuracion.",
  },
  {
    process: "Conductas de seguridad",
    technique: "Experimentos conductuales con retirada de CS [Clark]",
    justification: "Los experimentos permiten al paciente testar sus predicciones catastrophicas en vivo.",
  },
  {
    process: "Bajo nivel de actividad/reforzamiento",
    technique: "Activacion conductual: monitorizacion, programacion por valores [Martell et al., 2001]",
    justification: "La activacion conductual rompe el ciclo TRAP/TRAC y restaura reforzadores naturales.",
  },
  {
    process: "Rumiacion/preocupacion",
    technique: "Entrenamiento en control de estimulos de la preocupacion, RFCBT [Watkins], tiempo basal de preocupacion",
    justification: "La preocupacion es un escape experiencial: restringirla a ventanas controladas reduce la rumiacion.",
  },
  {
    process: "Creencias disfuncionales activas",
    technique: "Reestructuracion cognitiva, dialogo socratico, experimentos [Beck]",
    justification: "La reestructuracion cambia la relacion con los pensamientos sin suprimirlos ni analizarlos en bucle.",
  },
  {
    process: "Deficit de habilidades",
    technique: "Entrenamiento especifico: HHSS, asertividad, resolucion de problemas [D'Zurilla & Nezu]",
    justification: "El deficit de habilidades se aborda con entrenamiento, no con insight.",
  },
  {
    process: "Desregulacion emocional",
    technique: "Habilidades DBT (regulacion, tolerancia al malestar) [Linehan, 1993]",
    justification: "DBT ensena regulacion antes de solicitar cambio emocional voluntario.",
  },
  {
    process: "Acomodacion familiar",
    technique: "Psicoeducacion + retirada gradual de acomodacion (clave TOC/infantil, p. ej. SPACE [Lebowitz])",
    justification: "La acomodacion familiar mantiene el problema al evitar que el paciente aprenda que puede tolerar el malestar.",
  },
  {
    process: "Higiene/condicionamiento del sueno",
    technique: "Control de estimulos + restriccion de sueno (CBT-I) [Morin]",
    justification: "La higiene del sueno por si sola es insuficiente; el cambio requiere reorganizar la asociacion cama-sueno.",
  },
];

// ---------------------------------------------------------------------------
// Tecnicas psicoteraputicas con nivel de evidencia
// ---------------------------------------------------------------------------
export interface Technique {
  name: string;
  evidenceLevel: EvidenceLevel;
  source: string;
  description: string;
}

export const TECHNIQUES: Technique[] = [
  {
    name: "Exposicion graduada en vivo",
    evidenceLevel: "fuerte",
    source: "Ost, 1989; Craske et al., 2014; Div.12",
    description: "Contacto progresivo y prolongado con el estimulo temido segun jerarquia, orientado al aprendizaje inhibitorio (violacion de expectativa) y la retirada de conductas de seguridad.",
  },
  {
    name: "Exposicion interoceptiva",
    evidenceLevel: "fuerte",
    source: "Barlow & Craske; Div.12",
    description: "Induccion deliberada de sensaciones corporales temidas para modificar su interpretacion catastrophica sin evitarlas.",
  },
  {
    name: "Reestructuracion cognitiva (modelo Beck)",
    evidenceLevel: "fuerte",
    source: "Beck et al., 1979; Div.12; NICE NG222",
    description: "Identificacion y modificacion de creencias disfuncionales mediante dialogo socratico y experimentos conductuales.",
  },
  {
    name: "Activacion conductual",
    evidenceLevel: "fuerte",
    source: "Martell et al., 2001; Jacobson et al., 1996; Div.12; NICE NG222",
    description: "Monitorizacion actividad-estado -> identificacion de TRAP/TRAC -> programacion jerarquica de actividades ligadas a valores -> manejo de rumiacion.",
  },
  {
    name: "Terapia Interpersonal (IPT)",
    evidenceLevel: "fuerte",
    source: "Klerman & Weissman; NICE NG222",
    description: "Trabajo focal sobre transiciones de rol, disputas interpersonales y duelos como factores mantenedores de la depresion.",
  },
  {
    name: "Exposicion con Prevencion de Respuesta (EPR)",
    evidenceLevel: "fuerte",
    source: "Foa; Div.12; NICE CG31",
    description: "Exposicion a obsesiones SIN rituales (manifiestos ni encubiertos), incluyendo exposicion en imaginacion para consecuencias no testables.",
  },
  {
    name: "Exposicion prolongada ( trauma)",
    evidenceLevel: "fuerte",
    source: "Foa; NICE NG116; Div.12",
    description: "Exposicion imaginaria y en vivo repetida al recuerdo traumatico y a las situaciones evitadas, con procesamiento de significados.",
  },
  {
    name: "EMDR",
    evidenceLevel: "fuerte",
    source: "Shapiro; NICE NG116",
    description: "Estimulacion bilateral (movimientos oculares u otra) durante la activacion del recuerdo traumatico para facilitar el procesamiento.",
  },
  {
    name: "Terapia de Procesamiento Cognitivo (TC)",
    evidenceLevel: "fuerte",
    source: "Resick; NICE NG116",
    description: "Reestructuracion de las creencias centrales culpable/vergonzosas mediante hojas de trabajo estructuradas.",
  },
  {
    name: "TCC especifica para TAG",
    evidenceLevel: "fuerte",
    source: "Dugas & Ladouceur; Wells; Div.12; NICE CG113",
    description: "Modelo de intolerancia a la incertidumbre + exposicion a la incertidumbre (no-comprobacion) + control de estimulos de preocupacion.",
  },
  {
    name: "TCC modelo Clark & Wells (fobia social)",
    evidenceLevel: "fuerte",
    source: "Clark & Wells; NICE CG159",
    description: "Formulacion individual con atencion autofocalizada e imagen del yo + experimentos conductuales + entrenamiento atencional hacia el exterior + video-feedback.",
  },
  {
    name: "Control de estimulos + restriccion de sueno (TCC-I)",
    evidenceLevel: "fuerte",
    source: "Morin; Div.12",
    description: "Cama solo para dormir (no para leer/ver el movil) + restriccion de tiempo en cama a la ventana de eficiencia real.",
  },
  {
    name: "Resolucion de problemas ( PST)",
    evidenceLevel: "fuerte",
    source: "D'Zurilla & Nezu; Div.12",
    description: "Entrenamiento estructurado en identificacion, definicion, generacion de alternativas, toma de decisiones y evaluacion de resultados.",
  },
  {
    name: "Entrenamiento de padres en manejo de contingencias",
    evidenceLevel: "fuerte",
    source: "Div.12 (Incredible Years, Triple P, PCIT, programa de Barkley)",
    description: "Atencion diferencial (tiempo especial + ignorar), instrucciones claras, refuerzo sistematico (economia de fichas), consecuencias calmadas y consistentes.",
  },
  {
    name: "CBIT / Reversion de habito (tics)",
    evidenceLevel: "fuerte",
    source: "Piacentini et al., 2010; Div.12",
    description: "Terapia conductual para tics: conciencia de los tics, entrenamiento en respuesta incompatible, exposicion con conciencia de la urgencia.",
  },
  {
    name: "Alarma de enuresis",
    evidenceLevel: "fuerte",
    source: "Div.12",
    description: "Condicionamiento clasico con alarma sonora/humeda que despierta al nino al inicio de la miccion.",
  },
  {
    name: "Terapia cognitivo-conductual (Salkovskis) para ansiedad por la salud",
    evidenceLevel: "fuerte",
    source: "Salkovskis & Warwick; evidencia solida en ensayos",
    description: "Formulacion alternativa (problema de ansiedad, no de enfermedad) + exposicion a desencadenantes + prevencion de comprobacion/reaseguro.",
  },
  {
    name: "SPACE (coaching de padres para ansiedad infantil)",
    evidenceLevel: "fuerte",
    source: "Lebowitz et al., 2020; Div.12",
    description: "Se trabaja SOLO con los padres reduciendo la acomodacion. Evidencia de no-inferioridad frente a TCC individual.",
  },
  {
    name: "Protocolo Unificado transdiagnostico (B Barlow)",
    evidenceLevel: "fuerte",
    source: "Barlow et al., 2011; Div.12; ensayo Barlow et al., 2017",
    description: "Modulos: motivacion -> psicoeducacion emocional -> conciencia emocional (mindfulness) -> flexibilidad cognitiva -> contrarrestar evitacion emocional -> exposicion interoceptiva -> exposiciones emocionales situacionales -> prevencion de recaidas.",
  },
  {
    name: "ACT (Acceptance and Commitment Therapy)",
    evidenceLevel: "fuerte",
    source: "Hayes et al., 1999; Div.12",
    description: "Procesos: aceptacion, defusion, contacto con el presente, yo-contexto, valores, accion comprometida.",
  },
  {
    name: "Terapia Integradora de Pareja (IBCT)",
    evidenceLevel: "fuerte",
    source: "Jacobson & Christensen; Div.12; Christensen et al., 2004",
    description: "Fase 1 (aceptacion): union empatica, separacion unificada. Fase 2 (cambio): intercambio conductual, entrenamiento en comunicacion.",
  },
  {
    name: "TCC de pareja conductual",
    evidenceLevel: "fuerte",
    source: "Div.12; Jacobson & Margolin",
    description: "Intercambio conductual positivo, comunicacion, resolucion de problemas maritales.",
  },
  {
    name: "EFT (Emotionally Focused Therapy) para pareja",
    evidenceLevel: "fuerte",
    source: "Johnson; evidencia solida en ensayos",
    description: "Reestructuracion de los apegos inseguros en la pareja mediante ciclos de acercamiento-alejamiento.",
  },
  {
    name: "Terapia Familiar Breve Estrategica (TF BE)",
    evidenceLevel: "emergente",
    source: "Madanes; Haley; estudios abiertos",
    description: "Redefinicion sintomatologias en terminos sistemicos; prescripciones e rituaciones estrategicas.",
  },
  {
    name: "CBASP (Cognitive Behavioral Analysis System of Psychotherapy)",
    evidenceLevel: "moderada",
    source: "McCullough; Div.12",
    description: "Para depresion cronica/distimia: disciplina de resolucion de problemas interpersonales (PIP) como ultimo recurso cuando fallan las interleuciones de primera linea.",
  },
  {
    name: "Terapia de Duelo Complicado (CGT)",
    evidenceLevel: "fuerte",
    source: "Shear et al., 2005; Div.12",
    description: "Exposicion al relato de la perdida, restauracion de proyectos vitales y revinculacion con actividades significativas.",
  },
  {
    name: "Tension aplicada (tics)",
    evidenceLevel: "fuerte",
    source: "Ost & Sterner",
    description: "Contraccion muscular isometrica para prevenir el sincope vasovagal en fobia a sangre-inyecciones.",
  },
  {
    name: "Entrenamiento en habilidades sociales (HHSS)",
    evidenceLevel: "moderada",
    source: "Liberman; Div.12",
    description: "Modelado, role-playing, practica graduada y retroalimentacion para deficits especificos de habilidades sociales.",
  },
  {
    name: "Mindfulness / Conciencia plena",
    evidenceLevel: "moderada",
    source: "Kabat-Zinn; Div.12",
    description: "Atencion plena al momento presente sin juicio, para reducir rumiacion y aumentar defusion cognitiva.",
  },
  {
    name: "Entrenamiento en inoculacion de estres",
    evidenceLevel: "moderada",
    source: "Meichenbaum",
    description: "Psicoeducacion sobre estres, entrenamiento en relajacion, reestructuracion cognitiva y aplicacion gradual.",
  },
];

// ---------------------------------------------------------------------------
// Intervenciones con evidencia empirica por diagnostico CIE-11
// Compiladas desde knowledge/protocolos/*.md
// ---------------------------------------------------------------------------
export interface BetweenSessionTask {
  id: string;
  label: string;
  description: string;
  instructions: string;
}

export interface Intervention {
  key: string;
  name: string;
  cie11Codes: string[];
  evidenceLevel: EvidenceLevel;
  source: string;
  description: string;
  techniques: string[];
  betweenSessionTasks: BetweenSessionTask[];
  sessions?: string;
}

export const INTERVENTIONS: Intervention[] = [
  // -- ANSIEDAD ----------------------------------------------------------------
  {
    key: "tcc-panico",
    name: "TCC para Trastorno de Panico y Agorafobia",
    cie11Codes: ["6B01", "6B02"],
    evidenceLevel: "fuerte",
    source: "Barlow & Craske; Div.12: fuerte; NICE CG113",
    description:
      "TCC estructurada de 8-14 sesiones. Componentes: psicoeducacion del circulo del panico -> reentrenamiento respiratorio (opcional, no como conducta de seguridad) -> reestructuracion de interpretaciones catastrophicas -> exposicion interoceptiva -> exposicion en vivo a situaciones evitadas -> retirada de conductas de seguridad.",
    techniques: [
      "Exposicion graduada en vivo",
      "Exposicion interoceptiva",
      "Reestructuracion cognitiva (modelo Beck)",
    ],
    betweenSessionTasks: [
      {
        id: "registro-crisis-panico",
        label: "Registro de crisis de panico",
        description: "Anotar cada crisis: fecha, hora, situacion, pensamientos, intensidad (0-10) y duracion.",
        instructions:
          "Lleva un cuaderno o usa la app. En cuanto notes las primeras senales de una crisis, anota la fecha, hora y que estabas haciendo. Despues de la crisis, registra que pensabas durante el pico y cuanto duro.",
      },
      {
        id: "diario-exposicion-panico",
        label: "Diario de exposicion",
        description: "Registrar cada practica de exposicion: que situacion, nivel de ansiedad antes (0-10) y despues, duracion.",
        instructions:
          "Antes de cada practica de exposicion, anota el nivel de ansiedad (0-10). Durante la exposicion, permanece el tiempo acordado aunque la ansiedad suba. Al terminar, anota el nivel final y la duracion.",
      },
    ],
    sessions: "8-14",
  },
  {
    key: "tcc-tag",
    name: "TCC Especifica para Trastorno de Ansiedad Generalizada",
    cie11Codes: ["6B00"],
    evidenceLevel: "fuerte",
    source: "Dugas & Ladouceur; Wells; Div.12: fuerte; NICE CG113",
    description:
      "Modelo de intolerancia a la incertidumbre (Duras & Ladouceur) o modelo metacognitivo (Wells) - elegir segun analisis funcional. Tecnicas: distinguir preocupacion productiva/improductiva, exposicion a la incertidumbre (experimentos de no-comprobacion), exposicion en imaginacion al peor escenario, control de estimulos de preocupacion, resolucion de problemas.",
    techniques: [
      "TCC especifica para TAG",
      "Resolucion de problemas (PST)",
      "Reestructuracion cognitiva (modelo Beck)",
    ],
    betweenSessionTasks: [
      {
        id: "bloques-preocupacion",
        label: "Bloques de preocupacion controlada",
        description: "Acordar con el terapeuta una ventana de 30 min para preocupacion unica al dia. Anotar tema y resultado.",
        instructions:
          "Elige un lugar y hora fijos para tu bloque de preocupacion (ej. lunes a viernes a las 19:00 en el salon). Durante ese bloque, permite que la preocupacion ocurra. Fuera del bloque, cuando venga la preocupacion, anota el tema y postpone deliberadamente al bloque siguiente.",
      },
      {
        id: "experimento-incertidumbre",
        label: "Experimentos de no-comprobacion",
        description: "Elegir 2-3 situaciones de incertidumbre que sueles comprobar (ej. mirar el telefono, revisar emails) y NO hacer la comprobacion. Registrar la ansiedad resultante.",
        instructions:
          "Identifica tus rituales de comprobacion. Elige uno que puedas resistir hoy sin que pase nada terrible. Cuando venga el impulso de comprobar, espera 5 minutos mas. Registra que predices que pasara y que paso realmente.",
      },
    ],
    sessions: "12-16",
  },
  {
    key: "tcc-fobia-social",
    name: "TCC Modelo Clark & Wells para Fobia Social",
    cie11Codes: ["6B03"],
    evidenceLevel: "fuerte",
    source: "Clark & Wells; NICE CG159: fuerte (individual sobre grupal); Div.12",
    description:
      "Modelo Clark & Wells. Componentes: formulacion individual con atencion autofocalizada e imagen del yo; experimentos conductuales con retirada de conductas de seguridad; entrenamiento atencional hacia el exterior; video-feedback para corregir imagen distorsionada; procesamiento pre/post evento.",
    techniques: [
      "TCC modelo Clark & Wells (fobia social)",
      "Exposicion graduada en vivo",
      "Reestructuracion cognitiva (modelo Beck)",
    ],
    betweenSessionTasks: [
      {
        id: "registro-autofoco",
        label: "Registro de atencion autofocalizada",
        description: "Despues de interacciones sociales, anotar que creia que los demas veian de mi vs. lo que realmente paso.",
        instructions:
          "Despues de cada interaccion social relevante, completa: 'Crei que parecia... (ansioso/tembloroso/tonto) basado en que sensacion interna. La realidad fue: ...' Usa la segunda sesion para comparar predicciones con resultados.",
      },
      {
        id: "experimentos-conductuales",
        label: "Experimentos conductuales sociales",
        description: "Tareas de exposicion acordadas con el terapeuta: buscar informacion concreta de una interaccion (no evaluar rendimiento).",
        instructions:
          "Acordar con el terapeuta un experimento: una situacion social especifica con una pregunta concreta que quieras responder (ej. 'Me interrumpiran si hablo?'). No te evaluaras como 'apto/reprobado', solo recopilars informacion. Registra que predijiste y queoccurrio.",
      },
    ],
    sessions: "12-16",
  },
  {
    key: "exposicion-vivo-fobias",
    name: "Exposicion en Vivo para Fobias Especificas",
    cie11Codes: ["6B04", "6B05"],
    evidenceLevel: "fuerte",
    source: "Ost, 1989; Div.12: fuerte",
    description:
      "Diseno de sesion unica prolongada con exposicion急促 al estimulo. Jerarquia + exposicion prolongada con aprendizaje por violacion de expectativa (Craske et al., 2014): variar contextos y estimulos, no buscar solo habituacion. Para fobia a sangre-inyecciones: anyadir tension aplicada [Ost & Sterner].",
    techniques: [
      "Exposicion graduada en vivo",
      "Tension aplicada (tics)",
    ],
    betweenSessionTasks: [
      {
        id: "jerarquia-exposicion",
        label: "Construccion de jerarquia de miedo",
        description: "Crear lista de situaciones temidas ordenadas de menor a mayor miedo (0-100).",
        instructions:
          "Con ayuda del terapeuta, elabora tu lista de situaciones relacionadas con tu miedo. Para cada situacion, puntua del 0 al 100 cuanto evitaras ahora y cuanto miedo te daria enfrentarla. Ordena de menor a mayor puntuacion.",
      },
      {
        id: "practica-exposicion",
        label: "Practica de exposicion",
        description: "Realizar 2-3 sesiones de exposicion diarias de 30-60 min usando la jerarquia acordada.",
        instructions:
          "Elige una situacion de tu jerarquia con puntuacion moderada (40-60). Quedate el tiempo suficiente para que la ansiedad baje al menos un 50% (puede tardar 20-60 min). Registra: situacion, nivel antes, nivel despues de 30 min, y duracion total.",
      },
    ],
    sessions: "1-3",
  },
  {
    key: "epr-toc",
    name: "Exposicion con Prevencion de Respuesta (EPR) para TOC",
    cie11Codes: ["6B20"],
    evidenceLevel: "fuerte",
    source: "Foa; Div.12: fuerte; NICE CG31",
    description:
      "14-20 sesiones, frecuencia idealmente >=1/semana. Componentes: jerarquia de obsesiones/desencadenantes; exposicion a la obsesion SIN ritual (manifiesto NI encubierto); incluir exposicion en imaginacion para consecuencias temidas no testables; retirada de reaseguro (incluida la familia - mapa de acomodacion familiar); mantenimiento.",
    techniques: [
      "Exposicion con Prevencion de Respuesta (EPR)",
      "Reestructuracion cognitiva (modelo Beck)",
    ],
    betweenSessionTasks: [
      {
        id: "registro-compulsiones",
        label: "Registro de compulsiones",
        description: "Registrar cada compulsion: que situacion la disparo, que pensabas, que hiciste, cuanto malestar tenias (0-10).",
        instructions:
          "Lleva un registro cada vez que sientas el impulso de hacer un ritual. Anota: fecha/hora, que obsesion aparecio, que compulsion hiciste (o no hiciste si estas practicando prevencion), y el nivel de ansiedad antes y despues de la compulsion.",
      },
      {
        id: "exposicion-sin-ritual",
        label: "Exposicion sin ritual",
        description: "Tarea acordada con el terapeuta: exponerse a la obsesion y NO realizar el ritual habitual.",
        instructions:
          "El terapeuta te asignara una situacion especifica de tu jerarquia de TOC y te pedira que la realices sin hacer tu ritual habitual. Puede ser muy incomodo al principio: eso es la exposicion funcionando. Registra que paso, cuanto duro la ansiedad, y si pudiste resistir el ritual.",
      },
    ],
    sessions: "14-20",
  },
  {
    key: "tcc-trauma",
    name: "TCC Centrada en Trauma (Exposicion Prolongada / TC / EMDR)",
    cie11Codes: ["6B40"],
    evidenceLevel: "fuerte",
    source: "Foa (EP); Resick (TC); Shapiro (EMDR); NICE NG116: fuerte; Div.12",
    description:
      "TCC centrada en trauma (Exposicion Prolongada, Terapia de Procesamiento Cognitivo o EMDR - elegir segun presentacion y preferencia del paciente). Componentes comunes: psicoeducacion; exposicion en imaginacion al recuerdo + en vivo a evitaciones; procesamiento/actualizacion de significados ('puntos calientes'). Regla: el trauma se aborda directamente, no se pospone por 'fortalecer antes'.",
    techniques: [
      "Exposicion prolongada ( trauma)",
      "Terapia de Procesamiento Cognitivo (TC)",
      "EMDR",
      "Reestructuracion cognitiva (modelo Beck)",
    ],
    betweenSessionTasks: [
      {
        id: "registro-flashbacks",
        label: "Registro de revivencias traumaticas",
        description: "Anotar cada flashback o recuerdo intrusivo: que lo disparo, duracion, emociones intensas.",
        instructions:
          "Despues de cada flashback o recuerdo intrusivo, anota: fecha/hora, que lo disparo (si lo identificas), cuanto duro, y que emociones experimentaste (miedo, culpa, asco, etc.).",
      },
      {
        id: "exposicion-vivo-trauma",
        label: "Exposicion en vivo a evitaciones traumaticas",
        description: "Acordar con el terapeuta situaciones evitadas relacionadas con el trauma para practicar aproximacion gradual.",
        instructions:
          "Identifica situaciones que evitas porque te recuerdan al trauma. Con el terapeuta, acuerda cual practicar esta semana. Puede ser algo sencillo (pasar cerca del lugar, ver una foto). Registra: situacion, nivel de malestar antes y despues de 30 min.",
      },
    ],
    sessions: "8-15",
  },
  {
    key: "tcc-ansiedad-salud",
    name: "TCC Especifica para Ansiedad por la Salud (Hipocondria)",
    cie11Codes: ["6B21"],
    evidenceLevel: "fuerte",
    source: "Salkovskis & Warwick; evidencia solida en ensayos",
    description:
      "Componentes: formulacion alternativa ('problema de ansiedad, no de enfermedad') como hipotesis a testar; exposicion a desencadenantes + prevencion de comprobacion/reaseguro (autoexploracion, busquedas en internet, visitas medicas extra); reestructuracion de malinterpretacion de sintomas; pacto con AP de un calendario razonable de consultas. Regla dura: el terapeuta NUNCA da reaseguro medico.",
    techniques: [
      "Terapia cognitivo-conductual (Salkovskis) para ansiedad por la salud",
      "Reestructuracion cognitiva (modelo Beck)",
      "Resolucion de problemas (PST)",
    ],
    betweenSessionTasks: [
      {
        id: "registro-comprobaciones",
        label: "Registro de conductas de comprobacion",
        description: "Anotar cada vez que sientas el impulso de buscar en internet, tocarte, o pedir reaseguro a alguien sobre tu salud.",
        instructions:
          "Cada vez que sientas el impulso de comprobar algo de tu salud (buscar sintomas, tocar lunares, pedir a alguien que te confirme que estas bien), anotalo en el registro en vez de hacerlo. Registra: fecha/hora, que comprobacion querias hacer, que predijiste que pasaria si no lo hacia.",
      },
      {
        id: "experimento-salud",
        label: "Experimento de no-comprobacion medica",
        description: "Acordar con el terapeuta un dia/semana sin buscar sintomas en internet ni consultar a nadie sobre tu salud.",
        instructions:
          "Elige un dia completo donde no buscars sintomas en internet, no te harnas autoexploraciones, y no pedirs reaseguro a familiares. Registra como te sentiste sin esas conductas y que predijiste que pasaria.",
      },
    ],
    sessions: "8-12",
  },

  // -- DEPRESION ----------------------------------------------------------------
  {
    key: "activacion-conductual",
    name: "Activacion Conductual para Depresion",
    cie11Codes: ["6A70", "6A71", "6A72"],
    evidenceLevel: "fuerte",
    source: "Martell et al., 2001; Jacobson et al., 1996; Div.12: fuerte; NICE NG222",
    description:
      "Indicada especialmente si el AF muestra perdida de reforzadores, evitacion conductual y rumiacion. 12-16 sesiones. Estructura: monitorizacion actividad-estado de animo -> identificar patrones de evasion (TRAP/TRAC) -> programacion jerarquica de actividades ligadas a VALORES (no solo agradables) -> manejo de rumiacion como conducta -> prevencion de recaidas.",
    techniques: [
      "Activacion conductual",
      "Resolucion de problemas (PST)",
    ],
    betweenSessionTasks: [
      {
        id: "monitorizacion-actividad-animo",
        label: "Monitorizacion de actividad y estado de animo",
        description: "Registrar cada hora que actividad realizas y como esta tu estado de animo (1-10).",
        instructions:
          "Usa la plantilla facilitada por el terapeuta. Cada hora, anota que has hecho en la ultima hora y puntua tu estado de animo del 1 al 10. Al final del dia, busca patrones: que actividades van asociadas a mejor animo? A que horas sientes mas bajon?",
      },
      {
        id: "programacion-actividades-valor",
        label: "Programacion de actividades por valores",
        description: "Elegir 1-2 actividades valoradas (no solo placenteras) para programar esta semana.",
        instructions:
          "Piensa en actividades que te importan por como te hacen ser como persona (no solo lo agradable). Elige 1-2 para esta semana, aunque no tengas ganas al principio. Registra: que actividad, cuando la harnas, como te sentiste durante/despues.",
      },
      {
        id: "ruptura-rumiacion",
        label: "Rutina de ruptura de rumiacion",
        description: "Cuando detectes rumiacion, usar la tecnica acordada (ej. cambiar habitacion, decir 'alto', escribir el pensamiento).",
        instructions:
          "Identifica tu senal de aviso de que estas empezando a rumear (ej. 'vuelvo a lo mismo'). Cuando la detectes, usa tu estrategia: levantate y ve a otra habitacion, pon musica alta y baila 3 min, o escribe el pensamiento en un papel y dejamelo para la proxima sesion.",
      },
    ],
    sessions: "12-16",
  },
  {
    key: "tc-depresion",
    name: "Terapia Cognitiva para Depresion",
    cie11Codes: ["6A70", "6A71"],
    evidenceLevel: "fuerte",
    source: "Beck et al., 1979; Div.12: fuerte; NICE NG222",
    description:
      "Indicada si predominan esquemas/creencias activas y el paciente conecta con el modelo. Estructura: identificacion de pensamientos automaticos distorsionadores -> evaluacion de evidencia -> pensamientos alternativos -> experimentos conductuales para testarlos.",
    techniques: [
      "Reestructuracion cognitiva (modelo Beck)",
      "Activacion conductual",
    ],
    betweenSessionTasks: [
      {
        id: "registro-pensamientos",
        label: "Registro de pensamientos automaticos (RPA)",
        description: "En Situation-Thought-Emotion (STE), identificar pensamientos distorsionadores y buscar evidencia.",
        instructions:
          "Usa la plantilla RPA. Cuando notes un cambio emocional, anota: situacion, pensamiento automatico que came (que creiste en ese momento), emocion e intensidad (1-10), y respuesta alternativa con evidencia a favor/en contra.",
      },
      {
        id: "experimento-cognitivo",
        label: "Experimento cognitivo",
        description: "Acordar con el terapeuta un experimento para testar una creencia negativa.",
        instructions:
          "El terapeuta te ayudara a identificar una creencia que quieres testar (ej. 'Si digo lo que pienso, me rechazaran'). Disenamos juntos un experimento: que harnas, que predices que pasara, y como lo evaluars despues.",
      },
    ],
    sessions: "12-16",
  },
  {
    key: "ipt-depresion",
    name: "Terapia Interpersonal para Depresion",
    cie11Codes: ["6A70", "6A71"],
    evidenceLevel: "fuerte",
    source: "Klerman & Weissman; NICE NG222",
    description:
      "Indicada si el episodio depresivo se liga a transicion de rol, duelo o disputa interpersonal. Estructura IPT: fase inicial (mapa de relaciones) -> fase media (trabajo sobre el problema interpersonal focal) -> fase final (consolidacion de ganancias y revision de recurrencia).",
    techniques: ["Terapia Interpersonal (IPT)"],
    betweenSessionTasks: [
      {
        id: "mapa-relacional",
        label: "Mapa de relaciones sociales",
        description: "Elaborar con el terapeuta un mapa de tus relaciones actuales: personas importantes, tipo de vinculo, conflictos.",
        instructions:
          "Piensa en las personas mas importantes de tu vida ahora. Para cada una, anota: como se llama, que relacion tienes (amigo/familiar/pareja/colega), si hay algun conflicto o tema pendiente, y cuanto tiempo/energia le dedicas.",
      },
    ],
    sessions: "12-16",
  },
  {
    key: "tcc-insomnio",
    name: "Terapia Cognitivo-Conductual para el Insomnio (TCC-I)",
    cie11Codes: ["7A00"],
    evidenceLevel: "fuerte",
    source: "Morin; Div.12: fuerte (recomendacion estandar por delante del farmaco)",
    description:
      "4-8 sesiones. Componentes por orden de potencia: control de estimulos (cama solo para dormir) + restriccion de tiempo en cama (ajustar ventana a eficiencia >=85-90%) -> higiene del sueno (necesaria, no suficiente) -> reestructuracion de creencias sobre el sueno -> relajacion opcional.",
    techniques: [
      "Control de estimulos + restriccion de sueno (TCC-I)",
      "Mindfulness / Conciencia plena",
    ],
    betweenSessionTasks: [
      {
        id: "diario-sueno",
        label: "Diario de sueno (2 semanas basal)",
        description: "Registrar cada noche: hora de acostarse, tiempo para dormir, despertares, hora de levantarse, calidad percibida.",
        instructions:
          "Usa el diario de sueno facilitado. Aunque no duermas bien, no duermas siesta. Anota todo con honestidad - los datos falsos no te ayudan. Necesitamos 2 semanas de datos basales antes de iniciar la restriccion.",
      },
      {
        id: "higiene-sueno",
        label: "Plan de higiene del sueno",
        description: "Revisar y aplicar las normas de higiene del sueno: horario regular, luz natural, evitar pantallas, cafeina, ejercicio tarde.",
        instructions:
          "Elige 2-3 normas de higiene del sueno de la lista acordada con el terapeuta para implementar esta semana. Registra cada noche que cumpliste y que no. No intentes cambiar todo a la vez.",
      },
    ],
    sessions: "4-8",
  },
  {
    key: "protocolo-unificado",
    name: "Protocolo Unificado para Emociones (Barlow) - Transdiagnostico",
    cie11Codes: ["6A70", "6A71", "6B00", "6A41"],
    evidenceLevel: "fuerte",
    source: "Barlow et al., 2011; Div.12; ensayo Barlow et al., 2017",
    description:
      "Indicado para comorbilidad emocional (ansiedad + depresion), cuadros mixtos, o cuando la logica del Flujo 3 lo indique. Modulos: motivacion -> psicoeducacion emocional -> conciencia emocional (mindfulness) -> flexibilidad cognitiva -> contrarrestar evitacion emocional y conductas impulsadas por la emocion -> exposicion interoceptiva -> exposiciones emocionales situacionales -> prevencion de recaidas.",
    techniques: [
      "Protocolo Unificado transdiagnostico (B Barlow)",
      "Mindfulness / Conciencia plena",
      "Exposicion interoceptiva",
      "ACT (Acceptance and Commitment Therapy)",
    ],
    betweenSessionTasks: [
      {
        id: "diario-emocional",
        label: "Diario emocional (emociones, acciones, sensaciones)",
        description: "Registrar emociones intensas: que las disparo, que senti en el cuerpo, que hice (o no hice) y consecuencias.",
        instructions:
          "Cada vez que notes una emocion intensa (ansiedad, tristeza, ira), completa: que estaba pasando, que emocion(es) sentiste, que sensaciones fisicas notaste, que hiciste en ese momento (o que no hiciste), y que paso despues.",
      },
      {
        id: "practica-mindfulness",
        label: "Practica diaria de mindfulness (10 min)",
        description: "Usar la grabacion o app acordada para practicar atencion plena diariamente.",
        instructions:
          "Elige un momento fijo del dia (ej. al despertar o antes de dormir). Sientate o echate, cierra los ojos, y sigue la practica de atencion guiada de 10 min. Si tu mente se desvia, vuelve al objeto de atencion sin juzgarte. Registra cada dia si pratica y cuanto.",
      },
    ],
    sessions: "12-18",
  },

  // -- INFANTOJUVENIL ------------------------------------------------------------
  {
    key: "tcc-ansiedad-infantil",
    name: "TCC con Exposicion para Ansiedad Infantil (Coping Cat / FRIENDS)",
    cie11Codes: ["6B00", "6B01", "6B02", "6B03"],
    evidenceLevel: "fuerte",
    source: "Kendall (Coping Cat); Div.12: fuerte; NICE",
    description:
      "12-16 sesiones + sesiones de padres. Componentes: psicoeducacion adaptada; identificacion de senales de ansiedad; afrontamiento (autoinstrucciones); exposicion graduada (nucleo); refuerzo del afrontamiento por los padres; reduccion de acomodacion. Para ninos pequenos o que rechazan terapia: SPACE [Lebowitz] - se trabaja SOLO con los padres.",
    techniques: [
      "Exposicion graduada en vivo",
      "Entrenamiento en inoculacion de estres",
    ],
    betweenSessionTasks: [
      {
        id: "pausas-de-ansiedad-infantil",
        label: "Practica de senales de ansiedad + autoinstrucciones",
        description: "El nino practica identificar sus senales corporales de ansiedad y usar las autoinstrucciones acordadas.",
        instructions:
          "En casa, cuando el nino note que esta nervioso, ayudale a decir su frase de afrontamiento (ej. 'Puedo con esto') y a hacer la respiracion acordada. No le quites la situacion temida; anota que paso.",
      },
      {
        id: "exposicion-infantil",
        label: "Tarea de exposicion acordada con el nino",
        description: "Practicar entre sesiones la situacion de la jerarquia acordada con el terapeuta.",
        instructions:
          "Practicar en casa la situacion acordada. Ambos padres (no solo el que suele estar mas implicado) deben estar disponibles para reforzar el afrontamiento. Registrar: que situacion, cuanto miedo antes (0-10), que paso, cuanto miedo despues.",
      },
    ],
    sessions: "12-16 (+ sesiones padres)",
  },
  {
    key: "entrenamiento-padres-conducta",
    name: "Entrenamiento de Padres en Manejo de Contingencias (Problemas de Conducta)",
    cie11Codes: ["6A90", "6A91"],
    evidenceLevel: "fuerte",
    source: "Div.12: fuerte (Incredible Years, Triple P, PCIT, programa de Barkley)",
    description:
      "El trabajo individual con el nino sin cambiar contingencias parentales tiene apoyo debil. Componentes: atencion diferencial (tiempo especial de juego + ignorar conducta menor), instrucciones efficaces, refuerzo sistematico (economia de fichas), consecuencias calmadas y consistentes (coste de respuesta, tiempo fuera bien aplicado), colaboracion con escuela.",
    techniques: [
      "Entrenamiento de padres en manejo de contingencias",
      "Resolucion de problemas (PST)",
    ],
    betweenSessionTasks: [
      {
        id: "tiempo-especial-juego",
        label: "Tiempo especial de juego (5-10 min/dia)",
        description: "Padre/madre dedica 5-10 min diarios a jugar con el nino SIN interrupciones, elogiando lo que hace bien.",
        instructions:
          "Elige un momento tranquilo cada dia. Durante ese tiempo, tu unico trabajo es jugar con tu hijo SIN dar instrucciones, corregir, o criticar. Si hace algo adecuado, nombralo con un cumplido breve ('muy bien!'). No vale telefono ni TV. Registrar duracion y observacion.",
      },
      {
        id: "registro-contingencias",
        label: "Registro de contingencias en casa",
        description: "Anotar las interacciones clave: conductas problema, consecuencias aplicadas, resultados.",
        instructions:
          "Usa la plantilla facilitada. Anota las situaciones conflictivas mas importantes de la semana: que paso, que hiciste tu, que paso con la conducta del nino. Al revisar con el terapeuta, veremos si las consecuencias estan funcionando.",
      },
    ],
    sessions: "8-16",
  },
  {
    key: "cbist-tics",
    name: "CBIT / Reversion de Habito para Tics",
    cie11Codes: ["8A05.0"],
    evidenceLevel: "fuerte",
    source: "Piacentini et al., 2010; Div.12: fuerte",
    description:
      "Terapia conductual de primera linea para tics (preferible a la medicacion en tics leves-moderados). Componentes: conciencia del tic (movimiento premonitorio), entrenamiento en respuesta incompatible (movimiento competitivo), exposicion con conciencia de la urgencia, evaluacion funcional.",
    techniques: ["CBIT / Reversion de habito (tics)"],
    betweenSessionTasks: [
      {
        id: "autoobservacion-tics",
        label: "Autoobservacion de tics",
        description: "Registrar cada tic: momento del dia, situacion, frecuencia, intensidad (1-10), urgencia previa.",
        instructions:
          "Usa el contador de tics. Cada vez que notes un tic, marca la hora en el contador y anota brevemente la situacion (estaba sentado, hablando con alguien, aburrido...). Si notas una urgencia antes del tic, tambien anotalo.",
      },
    ],
    sessions: "8-12",
  },

  // -- PAREJA -------------------------------------------------------------------
  {
    key: "ibct-pareja",
    name: "Terapia Integradora de Pareja (IBCT)",
    cie11Codes: ["6B20"],
    evidenceLevel: "fuerte",
    source: "Jacobson & Christensen; Div.12: fuerte; Christensen et al., 2004",
    description:
      "Terapia de pareja con mayor eficacia en ensayos controlados. Fase 1 - aceptacion: union empatica (reformular el conflicto en emociones blandas), separacion unificada (el patron como enemigo comun), tolerancia. Fase 2 - cambio deliberado: intercambio conductual, entrenamiento en comunicacion y resolucion de problemas.",
    techniques: [
      "Terapia Integradora de Pareja (IBCT)",
      "TCC de pareja conductual",
    ],
    betweenSessionTasks: [
      {
        id: "escucha-activa-pareja",
        label: "Practica de escucha activa en pareja",
        description: "Acordar una conversacion de 10 min donde uno habla y el otro solo escucha y refleja.",
        instructions:
          "El terapeuta os assignara un turno. La persona que habla comparte sobre un tema (NO el conflicto). La otra persona solo puede preguntar para entender mejor y reflejar lo que ha oido, sin Advice, criticas ni soluciones. Despues, cambian los roles.",
      },
    ],
    sessions: "20-26",
  },

  // -- DUELO --------------------------------------------------------------------
  {
    key: "tgc-duelo-complicado",
    name: "Terapia de Duelo Complicado (CGT)",
    cie11Codes: ["6B60"],
    evidenceLevel: "fuerte",
    source: "Shear et al., 2005; Div.12 (superior a IPT en duelo complicado)",
    description:
      "Para duelo prolongado/complicado (ICG >=25, >6-12 meses, deterioro funcional). Componentes: exposicion al relato de la perdida (imaginar la muerte en detalle), restauracion de proyectos vitales y revinculacion con actividades significativas, procesamiento de culpa y alivio.",
    techniques: [
      "Terapia de Duelo Complicado (CGT)",
      "Resolucion de problemas (PST)",
    ],
    betweenSessionTasks: [
      {
        id: "carta-duelo",
        label: "Carta al ser querido fallecido",
        description: "Escribir una carta al familiar/pareja fallecido/a compartiendo lo que no se alcampo a decir.",
        instructions:
          "Escribe una carta dirigida a tu ser querido fallecido. Cuentale como ha sido este tiempo, que momentos has compartido desde que se fue, que estas haciendo ahora, y que le gustaria que supiera. No hay prisa por terminarla; puedes escribirla en varias sesiones.",
      },
    ],
    sessions: "16",
  },

  // -- ADAPTATIVO / ESTRES --------------------------------------------------------
  {
    key: "pst-estres-adaptativo",
    name: "Terapia de Solucion de Problemas (PST) para Trastornos Adaptativos",
    cie11Codes: ["6B43"],
    evidenceLevel: "fuerte",
    source: "D'Zurilla & Nezu; Div.12: fuerte",
    description:
      "Para problemas adaptativos y estres. Breve (6-10 sesiones) con criterio de alta claro. Estructura PST: identificacion del problema -> lluvia de ideas -> evaluacion de alternativas -> seleccion -> implementacion -> evaluacion.",
    techniques: [
      "Resolucion de problemas (PST)",
      "Entrenamiento en inoculacion de estres",
    ],
    betweenSessionTasks: [
      {
        id: "definir-problema",
        label: "Definir y analizar el problema principal",
        description: "Utilizando la plantilla PST, definir en que consiste el problema, que lo causa y que lo mantiene.",
        instructions:
          "Usa la plantilla PST de 5 preguntas: (1) Cual es el problema concreto? (2) Cuando ocurre y con que frecuencia? (3) Que lo causa? (4) Que hago actualmente para afrontarlo? (5) Que consecuencias tiene eso? Trae la plantilla cumplimentada a la proxima sesion.",
      },
    ],
    sessions: "6-10",
  },
];

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

/** Busca intervenciones recomendadas para un codigo CIE-11 especifico. */
export function getInterventionsForCIE11(cie11Code: string): Intervention[] {
  return INTERVENTIONS.filter(i => i.cie11Codes.includes(cie11Code));
}

/** Busca todas las intervenciones para una lista de codigos CIE-11. */
export function getInterventionsForCIE11List(cie11Codes: string[]): Intervention[] {
  const seen = new Set<string>();
  return cie11Codes.flatMap(code => getInterventionsForCIE11(code)).filter(i => {
    if (seen.has(i.key)) return false;
    seen.add(i.key);
    return true;
  });
}

/** Obtiene la tecnica con su informacion de evidencia. */
export function getTechnique(name: string): Technique | undefined {
  return TECHNIQUES.find(t => t.name === name);
}

/** Obtiene el mapeo de tecnicas para un proceso de mantenimiento dado. */
export function getTechniquesForProcess(process: string): MaintenanceProcessTechnique[] {
  return MAINTENANCE_PROCESS_TECHNIQUES.filter(m => m.process === process);
}

/** Obtiene todas las tareas entre sesiones disponibles para una intervencion. */
export function getTasksForIntervention(key: string): BetweenSessionTask[] {
  return INTERVENTIONS.find(i => i.key === key)?.betweenSessionTasks ?? [];
}
