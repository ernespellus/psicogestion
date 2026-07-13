# Flujo 1 — Conceptualización de caso nuevo

Objetivo: pasar de la demanda inicial a (a) hipótesis funcionales explícitas, (b) hipótesis diagnóstica provisional, (c) plan de evaluación. No saltar a tratamiento desde aquí.

## Paso 1. Auditoría de la información recibida

Compara lo que el terapeuta aporta contra esta lista de anamnesis mínima. Lo que falte, pídelo en UN solo bloque de preguntas (máximo 8, priorizadas):

1. **Demanda**: qué pide el paciente con sus palabras; quién deriva; expectativas.
2. **Problema actual**: descripción conductual (qué hace/piensa/siente/evita), frecuencia, intensidad, duración; inicio y curso; desencadenantes identificables.
3. **Parámetros de la conducta problema**: en qué situaciones aparece/no aparece (discriminantes), qué la alivia, qué la empeora.
4. **Consecuencias e impacto funcional**: trabajo, relaciones, ocio, autonomía. Qué ha dejado de hacer.
5. **Intentos de solución previos**: qué ha probado (incluye tratamientos anteriores y su resultado) — los intentos de solución fallidos suelen ser parte del mantenimiento.
6. **Historia**: biografía relevante, historia de aprendizaje del problema, antecedentes familiares.
7. **Salud**: enfermedades, medicación actual, sustancias, sueño, último chequeo médico (para descartar organicidad).
8. **Riesgo**: cribado explícito de ideación suicida SIEMPRE, aunque la demanda no sea afectiva.
9. **Recursos y valores**: fortalezas, apoyo social, qué le importa (orienta objetivos).

## Paso 2. Topografía → función

Para cada conducta problema, construir la cadena funcional. Usa tabla si hay ≥2 cadenas:

| Antecedente (externo/interno) | Respuesta (motora/cognitiva/fisiológica) | Consecuencia corto plazo | Consecuencia largo plazo | Proceso |
|---|---|---|---|---|
| ... | ... | ... | ... | R- / R+ / castigo / extinción |

Procesos de mantenimiento a considerar explícitamente (marca cuáles operan):
- **Refuerzo negativo por evitación/escape** (el más frecuente en clínica ansiosa)
- **Refuerzo positivo** (atención, control del entorno, beneficios secundarios)
- **Pérdida de reforzadores / bajo nivel de actividad** (depresión — modelo de Lewinsohn/Martell)
- **Rumiación/preocupación como evitación cognitiva** (Borkovec; Nolen-Hoeksema)
- **Conductas de seguridad y sesgos atencionales** (Salkovskis; Clark)
- **Acomodación del entorno** (familia que facilita la evitación — clave en TOC y en infantojuvenil)
- **Déficits de repertorio** (habilidades sociales, regulación emocional, resolución de problemas)

## Paso 3. Diagrama de formulación (entregable Mermaid)

Plantilla estándar — adaptar nodos al caso:

```mermaid
flowchart TD
  subgraph Vulnerabilidad
    V1[Predisponentes:\nhistoria de aprendizaje,\ntemperamento]
  end
  subgraph Precipitante
    P1[Evento/s de inicio]
  end
  V1 --> P1
  P1 --> A[Antecedentes actuales\ndiscriminativos]
  A --> R[Respuesta problema:\ncognitiva / fisiológica / motora]
  R --> C1[Consecuencia CP:\nalivio / atención]
  R --> C2[Consecuencia LP:\ndeterioro funcional]
  C1 -. mantiene (R-) .-> R
  C2 --> A2[Más situaciones\nse vuelven aversivas] --> A
```

## Paso 4. Hipótesis diagnóstica provisional

- Formularla SIEMPRE como provisional y funcional-descriptiva: "compatible con X (CIE-11/DSM-5-TR), pendiente de confirmar con [instrumentos]".
- Listar diagnóstico diferencial mínimo (2-3 alternativas) y qué dato discriminaría entre ellas.
- Recordatorio: el diagnóstico orienta la búsqueda de protocolo; el análisis funcional orienta su adaptación.

## Entregable fijo del flujo

```
## Conceptualización — [pseudónimo, edad]
1. Demanda y problema actual (3-5 líneas)
2. Tabla/s funcional/es
3. Diagrama de formulación (Mermaid)
4. Hipótesis diagnóstica provisional + diferencial
5. Información pendiente (qué falta y por qué importa)
6. Plan de evaluación propuesto (remite al Flujo 2)
7. Próximo paso sugerido
```

Regla de calidad: si la formulación no predice **qué pasaría si se retirara el proceso de mantenimiento**, no es una formulación funcional, es un resumen. Reformular.
