# PSI-23 — Recomendador de intervención basada en evidencia + tareas entre sesiones

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-23: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

- Nuevo `src/utils/interventions.ts`: catálogo local de tratamientos con apoyo empírico
  por diagnóstico CIE-11, **generado desde `knowledge/protocolos/*.md`** (adultos
  ansiedad/depresión, infanto-juvenil, pareja: 1ª línea, evidencia [Div.12/NICE/GPC-SNS],
  estructura, errores típicos), con nivel de evidencia y fuente. Editable vía `knowledge/`.
- Incluir la tabla "proceso de mantenimiento → técnica indicada" de
  `knowledge/03-seleccion-tratamiento.md`: al pedir técnicas, se justifican por el
  proceso que atacan, no como lista suelta.
- Banco de **tareas entre sesiones** asociado a cada intervención (registro de
  pensamientos, exposición gradual, higiene del sueño…) → al asignar una, se crea como
  objetivo/tarea en `TreatmentObjective` y queda disponible para el portal (PSI-26).
- En la ficha: al registrar un diagnóstico, chip "Ver intervenciones con evidencia".

**Aceptación:** un diagnóstico de trastorno de pánico muestra las intervenciones del
catálogo con su fuente; asignar una tarea la crea en el plan del paciente.
