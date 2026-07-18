# PSI-27 — Secuencias de mensajes automatizadas al paciente

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-27: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Extiende PSI-2/PSI-13. Todo respeta `notificationConsent` (ADR-6).**
- Motor de reglas en el scheduler del server (patrón `runReminderSweep`, idempotente):
  - **Post no-show**: cita `canceled`/no completada sin reprogramar en 48 h → mensaje
    de reenganche con link del portal (PSI-25).
  - **Seguimiento post-alta / reactivación**: paciente `inactive` a los N meses (opt-in
    por paciente) → mensaje de seguimiento.
  - **Preparación de primera cita**: al crear la primera cita → mensaje con indicaciones
    (ubicación, documentación) desde plantilla editable.
- Plantillas de mensaje editables en ajustes (variables `{{nombre}}`, `{{fecha}}`…).
- Cada envío = `SystemNotification` con estado real; pausable por paciente y globalmente.

**Aceptación:** un no-show genera el mensaje a las 48 h una sola vez; sin consentimiento
→ `blocked_no_consent`; las secuencias se pueden desactivar desde ajustes.
