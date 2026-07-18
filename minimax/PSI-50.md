# PSI-50 — Onboarding digital del paciente nuevo (intake)

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-50: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Depende de: PSI-25. Complementa PSI-37 (consentimientos firmados) y alimenta el
triaje de PSI-48.**
- Al crear un paciente nuevo (o su primera cita), botón "Enviar formulario de admisión":
  token purpose `intake` → el paciente completa desde el móvil datos personales (teléfono,
  DNI, fecha de nacimiento), consentimiento de notificaciones y **motivo de consulta**
  en texto libre.
- El motivo de consulta se pasa por el motor de triaje local de PSI-48
  (`src/utils/triage.ts`) → el profesional llega a la primera sesión con los chips de
  síntomas y flujos sugeridos **ya precargados** en la ficha.
- Los datos entran como **propuesta de cambios** (diff visible) que el profesional
  revisa y acepta — nunca sobrescriben la ficha en silencio. Acción auditada.
- El portal solo pide lo mínimo (minimización RGPD); aviso de privacidad reutilizado
  de PSI-25.

**Aceptación:** ciclo completo crear paciente → enviar intake → responder desde móvil →
revisar diff → aceptar; el motivo de consulta produce chips de triaje en la ficha; un
token usado/caducado muestra error amable.
