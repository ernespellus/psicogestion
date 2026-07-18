# PSI-49 — Lista de espera con auto-relleno de huecos

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-49: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Depende de: PSI-25 (portal_tokens), PSI-2 (envío). La automatización con más impacto
directo en ingresos: un hueco vacío es dinero perdido.**
- Nueva entidad `WaitlistEntry` (patrón sync/RLS habitual): patientId, preferencias de
  franja (días/horas), prioridad, fecha de alta en lista, estado
  (`waiting | offered | accepted | expired | removed`).
- Al cancelarse una cita (por el portal PSI-25 o por el profesional), el scheduler
  detecta el hueco y **ofrece automáticamente** el tramo al primer candidato compatible:
  mensaje email/WhatsApp (respeta `notificationConsent`, ADR-6) con token de un solo uso
  purpose `waitlist_offer` → el paciente acepta desde el móvil sin login → la cita se
  crea y el resto de la lista no se toca.
- Oferta con caducidad corta (p. ej. 4 h, configurable); si expira, pasa al siguiente
  candidato. Todo idempotente (patrón `runReminderSweep`) y auditado.
- UI: sección "Lista de espera" en la agenda (añadir paciente, ver estado de ofertas,
  quitar de la lista). El profesional puede forzar una oferta manual.

**Aceptación:** cancelar una cita con lista no vacía genera UNA oferta al candidato
compatible; aceptar desde el móvil crea la cita y refleja la agenda; la oferta expirada
pasa al siguiente; sin consentimiento → `blocked_no_consent` y se salta al siguiente.
