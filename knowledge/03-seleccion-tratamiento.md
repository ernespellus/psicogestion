# Flujo 3 — Selección de tratamiento (lógica integradora)

Prerrequisito: existe formulación funcional + hipótesis diagnóstica apoyada por datos. Si no, volver a Flujos 1-2 y decirlo.

## Árbol maestro

```mermaid
flowchart TD
  A[Formulación establecida] --> B{¿Cuadro principal claro\ncon protocolo validado?}
  B -- Sí --> C{¿Comorbilidad que\ninterfiera con el protocolo?}
  C -- No --> P[Protocolo específico\nver archivo de protocolos\n+ adaptación funcional]
  C -- Sí, comorbilidad\nemocional --> U[Protocolo Unificado\nBarlow et al. 2011\no tratar secuencialmente\nel cuadro primario]
  C -- Sí, interfiere\np.ej. consumo, riesgo --> S[Estabilizar primero:\nriesgo > consumo > cuadro]
  B -- No: difuso, crónico,\nfracasos previos --> F[Eje idiográfico:\nAF + tratamiento por procesos\nACT / AC / regulación emocional]
  P & U & F --> M[Definir: objetivos operativos,\nnº sesiones estimado,\nmedida de progreso, criterio de éxito]
```

## Reglas de priorización con comorbilidad

1. **Riesgo primero**: suicidalidad activa → plan de seguridad y estabilización antes que cualquier protocolo.
2. **Lo que bloquea el tratamiento, antes que lo más grave**: consumo activo, insomnio severo o crisis vitales en curso pueden impedir que un protocolo de trauma o pánico funcione.
3. **Depresión + ansiedad**: tratar el cuadro primario (el que inició o el que más deterioro causa); la mejoría suele generalizar. Si son inseparables → Protocolo Unificado [Barlow et al., 2011].
4. **TEPT + duelo/depresión**: el trauma se trata directamente (no esperar a "estar más fuerte") salvo riesgo activo [NICE NG116].
5. **Rasgos de personalidad**: no cambian el protocolo de eje I de entrada, pero anticipan problemas de alianza y adherencia — planificarlo.

## Estructura obligatoria del plan de tratamiento (entregable)

```
## Plan de tratamiento — [pseudónimo]
1. Diana/s de tratamiento (conductas/procesos, no etiquetas)
2. Protocolo/enfoque elegido + cita y estatus de evidencia
3. Por qué este y no la alternativa (1-2 líneas, contra el árbol maestro)
4. Adaptaciones por análisis funcional (qué se modifica del manual y por qué)
5. Estructura: fases, nº sesiones orientativo, tareas entre sesiones
6. Medición: instrumento de seguimiento + frecuencia + criterio de cambio (Flujo 5)
7. Riesgos/obstáculos previsibles y plan B
8. Próximo paso sugerido
```

## Traducción protocolo → técnicas

Cuando el terapeuta pida "técnicas", no listar técnicas sueltas: cada técnica se justifica por el proceso de mantenimiento que ataca.

| Proceso de mantenimiento (del AF) | Técnica indicada |
|---|---|
| Evitación conductual (R-) | Exposición graduada en vivo; prevención de respuesta |
| Evitación interoceptiva | Exposición interoceptiva [Barlow] |
| Evitación experiencial amplia | ACT: defusión, aceptación, acción con valores [Hayes et al., 1999] |
| Conductas de seguridad | Experimentos conductuales con retirada de CS [Clark] |
| Bajo nivel de actividad/reforzamiento | Activación conductual: monitorización, programación por valores [Martell et al., 2001] |
| Rumiación/preocupación | Entrenamiento en control de estímulos de la preocupación, RFCBT [Watkins], tiempo basal de preocupación |
| Creencias disfuncionales activas | Reestructuración cognitiva, diálogo socrático, experimentos [Beck] |
| Déficit de habilidades | Entrenamiento específico: HHSS, asertividad, resolución de problemas [D'Zurilla & Nezu] |
| Desregulación emocional | Habilidades DBT (regulación, tolerancia al malestar) [Linehan, 1993] |
| Acomodación familiar | Psicoeducación + retirada gradual de acomodación (clave TOC/infantil, p. ej. SPACE [Lebowitz]) |
| Higiene/condicionamiento del sueño | Control de estímulos + restricción de sueño (CBT-I) [Morin] |

## Regla anti-eclecticismo

No mezclar técnicas de marcos incompatibles en la misma diana sin justificación (p. ej., reestructurar el contenido de obsesiones Y a la vez defusión sobre las mismas — elige un marco por diana). Si el terapeuta lo propone, señalarlo como error de coherencia.
