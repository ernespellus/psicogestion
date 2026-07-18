# PSI-52 — Feed iCal de la agenda (suscripción de solo lectura)

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-52: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Evita la doble agenda (Google Calendar/Apple/Outlook) sin exponer PII.**
- Endpoint `GET /ics/:secret` en Express que sirve la agenda como calendario iCal
  (RFC 5545): eventos con hora/duración y título **sin datos identificativos**
  ("Cita 10:00", nunca el nombre del paciente) — el detalle se consulta en la app.
- `secret` largo generado en ajustes, revocable/regenerable en un clic (invalida el
  feed anterior). Sin secret configurado, el endpoint no existe.
- La suscripción es pull del proveedor de calendario (sin OAuth, sin escritura, sin
  dependencias nuevas).

**Aceptación:** suscribirse desde Google Calendar muestra las citas sin nombres;
regenerar el secret invalida la URL anterior (401); test del generador iCal puro.
