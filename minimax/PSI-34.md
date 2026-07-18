# PSI-34 — EMA: micro-registros diarios entre sesiones

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-34: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Depende de: PSI-25. *Ecological Momentary Assessment* — el estándar de la investigación, casi inexistente en clínica.**
- El profesional activa un "diario" por paciente: check-in diario de 30 segundos vía
  link del portal (ánimo 1-10, sueño, ansiedad, campo libre opcional, ítems configurables).
- Gráfica de la semana en la ficha y en el briefing (PSI-29): lo que pasó ENTRE sesiones,
  no solo el recuerdo sesgado del "¿qué tal la semana?".
- Cruce con eventos: marcar citas, cambios de medicación o tareas (PSI-23) sobre la
  serie temporal. Racha de días malos configurable → aviso al profesional.
- Consentimiento específico (patrón ADR-6) y posibilidad de pausa por el paciente.

**Aceptación:** paciente registra desde el móvil sin login; la ficha muestra la serie;
3 días consecutivos bajo umbral generan aviso.
