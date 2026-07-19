/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * PsychoeducationPanel — Psicoeducación personalizada por diagnóstico (PSI-39).
 *
 * Muestra contenido educativo para el paciente seleccionado basado en su diagnóstico
 * CIE-11. Incluye: qué es, cómo afecta, estrategias de auto-ayuda, y recursos.
 * Todo en español, sin enlaces externos para proteger privacidad.
 */

import { useState, useMemo } from "react";
import { BookOpen, ChevronDown, ChevronUp, CheckCircle2 } from "lucide-react";
import type { Patient } from "../types";

interface Props {
  patient: Patient;
}

// ---------------------------------------------------------------------------
// Content library — keyed by CIE-11 code prefix
// ---------------------------------------------------------------------------

interface EduContent {
  title: string;
  sections: { heading: string; body: string }[];
  selfHelp: string[];
  warnings: string[];
}

const EDU_LIBRARY: Record<string, EduContent> = {
  "6B40": {
    title: "Trastorno Depresivo Mayor",
    sections: [
      {
        heading: "¿Qué es?",
        body: "La depresión mayor es un trastorno del estado de ánimo que afecta cómo te sientes, piensas y actúas. Se caracteriza por una tristeza persistente y pérdida de interés en actividades que antes disfrutabas. No es una 'debilidad' ni algo que puedas resolver 'con voluntad' — es una condición médica con base biológica.",
      },
      {
        heading: "¿Cómo me afecta en el día a día?",
        body: "Las personas con depresión pueden experimentar: dificultad para levantarse por la mañana, fatiga even con poco esfuerzo, problemas para concentrarse, cambios en el apetito y el sueño, sentimientos de culpa o inutilidad, y pensamientos negativos recurrentes. Estos síntomas interfieren con el trabajo, las relaciones y el cuidado personal.",
      },
      {
        heading: "¿Qué ayuda?",
        body: "La terapia cognitivo-conductual (TCC) ha demostrado ser muy efectiva para la depresión. Trabaja sobre los patrones de pensamiento negativos y ayuda a desarrollar estrategias concretas para manejar las emociones difíciles. La medicación antidepresiva también puede ser útil en casos moderados a graves.",
      },
      {
        heading: "Sobre el tratamiento",
        body: "El tratamiento más efectivo suele combinar terapia psicológica con medicación (en casos moderados-severos). Es importante ser paciente: las primeras mejoras pueden tardar entre 4 y 8 semanas en aparecer. No abandones el tratamiento aunque te sientas mejor sin consultar antes con tu terapeuta o psiquiatra.",
      },
    ],
    selfHelp: [
      "Establece una rutina de sueño regular (acuéstate y levántate a la misma hora)",
      "Realiza alguna actividad física suave хотя бы 3 veces por semana",
      "Mantén contacto social, aunque sea una llamada breve",
      "Escribe cada día 3 cosas que fueron aceptables (aunque parezcan pequeñas)",
      "Evita el alcohol y las drogas, que empeoran la depresión",
    ],
    warnings: [
      "Si tienes pensamientos de hacerte daño, contacta inmediatamente con tu terapeuta o llama al 024",
    ],
  },

  "6B00": {
    title: "Trastorno de Ansiedad Generalizada",
    sections: [
      {
        heading: "¿Qué es?",
        body: "El trastorno de ansiedad generalizada (TAG) implica una preocupación excesiva y difícil de controlar sobre múltiples situaciones de la vida cotidiana (trabajo, salud, dinero, relaciones), acompañada de síntomas físicos como tensión muscular, fatiga, dificultad para concentrary problemas de sueño.",
      },
      {
        heading: "¿Cómo me afecta en el día a día?",
        body: "La preocupación constante consume energía mental y hace difícil tomar decisiones, relax o disfrutar del presente. Puede manifestarse como tensión física (dolores de cabeza, musculares), irritabilidad, dificultad para dormir y síntomas digestivos.",
      },
      {
        heading: "¿Qué ayuda?",
        body: "La TCC trabaja específicamente sobre los patrones de preocupación excesiva y enseña técnicas de relajación y resolución de problemas. El exposure gradual (enfrentamiento progresivo a las situaciones temidas) también es muy efectivo. La respiración diafragmática y mindfulness ayudan a activar el sistema de relajación.",
      },
      {
        heading: "Estrategias concretas",
        body: "Programa 'tiempos de preocupación' de 15 minutos al día (no antes de dormir). Escribe las preocupaciones y las acciones concretas que puedes tomar. Practica la respiración 4-7-8: inhala 4 segundos, mantén 7, exhala 8. Reduce la cafeína, que amplifica la ansiedad.",
      },
    ],
    selfHelp: [
      "PracticAR respiración diafragmática 5 min cada mañana",
      "Limitar la cafeína a menos de 2 cafés al día",
      "Establecer un 'tiempo de preocupación' limitado y fijo",
      "Ejercicio físico regular (reduce la ansiedad basal)",
      "Llevar un diario de preocupaciones ( Externalizarlas ayuda a reducir su intensidad)",
    ],
    warnings: [
      "Si los ataques de ansiedad son intensos o frecuentes, consulta con un profesional.",
    ],
  },

  "7B40": {
    title: "Trastorno de Estrés Postraumático (TEPT)",
    sections: [
      {
        heading: "¿Qué es?",
        body: "El TEPT puede desarrollarse después de vivir o presenciar un evento traumático (accidentes, violencia, pérdidas, abuso). El cerebro queda 'atrapado' en ese momento: las memorias intrusivas, las pesadillas y la hipervigilancia son formas en que el sistema nervioso sigue intentando procesar algo que no puede.",
      },
      {
        heading: "¿Cómo me afecta en el día a día?",
        body: "Las personas con TEPT experimentan: recuerdos traumáticos involuntarios (flashbacks), pesadillas, evitación de personas/lugares/situaciones relacionadas con el trauma, estado de alerta permanente (hipervigilancia), dificultad para dormir y concentrarse, y emociones 'aplanadas' o detachamiento.",
      },
      {
        heading: "¿Qué ayuda?",
        body: "La terapia más validada para TEPT es la EMDR (Desensibilización y Reprocesamiento por Movimientos Oculares). También la TCC focalizada en trauma. Es importante que un profesional cualificado trate el TEPT — no se recomienda intentar 'resolverlo' solo, ya que certain técnicas mal aplicadas pueden empeorar los síntomas.",
      },
      {
        heading: "Primeros auxilios psicológicos",
        body: "Si acabas de vivir un evento traumático: intenta mantener una rutina lo más normal posible los primeros días. Duerme suficiente. Evita el alcohol. Habla de lo que pasó con personas de confianza. Si los síntomas persisten más de 2 semanas, busca ayuda profesional.",
      },
    ],
    selfHelp: [
      "Mantener rutinas regulares de sueño y comida",
      "Evitar el aislamiento — buscar contacto con personas de confianza",
      "Técnicas de grounding cuando vengan recuerdos intrusivos (5-4-3-2-1: reconoce 5 cosas que ves, 4 que escuchas…)",
      "Ejercicio suave (caminar, nadar) ayuda a procesar el estrés",
    ],
    warnings: [
      "No intentes procesar el trauma sin ayuda profesional especializada.",
      "Si tienes pensamientos de hacerte daño, contacta con un profesional o llama al 024.",
    ],
  },

  "default": {
    title: "Información General de Salud Mental",
    sections: [
      {
        heading: "¿Por qué es importante cuidar la salud mental?",
        body: "La salud mental es tan importante como la salud física. Afecta cómo pensamos, sentimos y actuamos. También determina cómo manejamos el estrés, nos relacionamos con otros y tomamos decisiones. Cuidarla no es un lujo — es una necesidad.",
      },
      {
        heading: "Señales de que puedes necesitar ayuda profesional",
        body: "Considera buscar ayuda si llevas más de 2 semanas sintiéndote triste, ansioso o vacío; si tienes problemas para dormir, comer o concentrarte; si el consumo de alcohol o drogas ha aumentado; si sientes que la vida no tiene sentido; si tu trabajo o tus relaciones están afectando.",
      },
      {
        heading: "¿Qué puedo hacer yo mismo/a?",
        body: "Hay estrategias que ayudan: mantener una rutina diaria equilibrada, hacer ejercicio regularmente, dormir las horas adecuadas, comer de forma saludable, limitar el tiempo de pantallas, mantener conexiones sociales, y expresar las emociones (hablar, escribir, arte). Ninguna de estas替代es la ayuda profesional cuando se necesita.",
      },
    ],
    selfHelp: [
      "Duerme entre 7 y 9 horas cada noche",
      "Haz ejercicio al menos 30 minutos la mayoría de los días",
      "Mantén una alimentación equilibrada",
      "Limita el alcohol y evita las drogas",
      "Practica técnicas de relajación o respiración",
      "Mantén contacto regular con personas que te importan",
    ],
    warnings: [
      "Esta información es orientativa y no sustituye la valoración de un profesional de la salud mental.",
    ],
  },
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function getContent(diagnosisCode: string | undefined): EduContent {
  if (!diagnosisCode) return EDU_LIBRARY["default"];
  // Try exact match, then prefix
  if (EDU_LIBRARY[diagnosisCode]) return EDU_LIBRARY[diagnosisCode];
  const prefix = diagnosisCode.match(/^\d+/)?.[0] ?? "";
  for (const key of Object.keys(EDU_LIBRARY).sort((a, b) => b.length - a.length)) {
    if (prefix.startsWith(key)) return EDU_LIBRARY[key];
  }
  return EDU_LIBRARY["default"];
}

function Section({ heading, body }: { heading: string; body: string }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="border-b border-gray-100 dark:border-gray-800 last:border-0">
      <button
        onClick={() => setOpen(v => !v)}
        className="flex w-full items-center justify-between py-3 text-left"
      >
        <span className="text-sm font-semibold text-gray-700 dark:text-gray-200">{heading}</span>
        {open ? <ChevronUp className="h-4 w-4 text-gray-400 shrink-0" /> : <ChevronDown className="h-4 w-4 text-gray-400 shrink-0" />}
      </button>
      {open && (
        <p className="pb-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{body}</p>
      )}
    </div>
  );
}

export default function PsychoeducationPanel({ patient }: Props) {
  const diagnosisCode = patient.customFields?.["Diagnóstico CIE-11"] ?? "";
  const content = useMemo(() => getContent(diagnosisCode || undefined), []);

  return (
    <div className="space-y-4 max-w-2xl">
      {/* Header */}
      <div className="flex items-center gap-2">
        <BookOpen className="h-4 w-4 text-teal-600" />
        <div>
          <h2 className="text-sm font-semibold text-gray-800 dark:text-white">
            {content.title}
          </h2>
          {diagnosisCode && (
            <p className="text-xs text-gray-400">Código CIE-11: {diagnosisCode}</p>
          )}
        </div>
      </div>

      {/* Sections */}
      <div className="rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900 px-4">
        {content.sections.map((s, i) => (
          <Section key={i} heading={s.heading} body={s.body} />
        ))}
      </div>

      {/* Self-help strategies */}
      {content.selfHelp.length > 0 && (
        <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 dark:border-green-900 dark:bg-green-950/20">
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-700 dark:text-green-300">
            ✅ Estrategias de auto-ayuda
          </h3>
          <ul className="space-y-1.5">
            {content.selfHelp.map((tip, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-green-800 dark:text-green-200">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-600" />
                {tip}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Warnings */}
      {content.warnings.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 dark:border-red-900 dark:bg-red-950/20">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-red-700 dark:text-red-300">
            ⚠️ Importante
          </h3>
          <ul className="space-y-1">
            {content.warnings.map((w, i) => (
              <li key={i} className="text-sm text-red-700 dark:text-red-300">{w}</li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-xs text-gray-400">
        Esta información es orientativa y no sustituye la valoración de un profesional.
        No guards esta información en lugares accesibles para terceros.
      </p>
    </div>
  );
}
