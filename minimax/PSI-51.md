# PSI-51 — Gestión automática de no-shows

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-51: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Complementa PSI-27 (que ya cubre el mensaje post no-show) con la detección y la
métrica. Señal de entrada para PSI-33 (predicción de abandono).**
- Scheduler: cita `scheduled` cuya hora ya pasó + margen configurable (p. ej. 2 h) sin
  completar/cancelar → nuevo estado `no_show` (enum de `Appointment`, migración
  idempotente en `schema.sql`) marcado automáticamente. Idempotente; reversible a mano
  desde la agenda ("en realidad vino").
- **Tasa de asistencia por paciente** (asistidas / totales, no-shows y cancelaciones
  tardías) calculada en `src/utils/` (pura, con tests) y visible en ficha y briefing
  (PSI-29).
- El no-show dispara la secuencia de reenganche de PSI-27 si está activa (una sola vez).

**Aceptación:** una cita pasada sin completar queda `no_show` tras el margen; la tasa
del paciente se actualiza; revertir a `completed` recalcula; test del cálculo puro.
