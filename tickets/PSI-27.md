---
id: PSI-27
titulo: Secuencias de mensajes automatizadas al paciente
modelo: opus
fase: 5
prioridad: media
depende_de: []
estado: pendiente
---

# Contexto

Bloque "Automatización de comunicaciones" (PSI-27→28). Extiende PSI-2 (envío real
email/WhatsApp) y PSI-13 (scheduler `runReminderSweep`). Todo respeta
`notificationConsent` (ADR-6). Especificación completa: `TICKETS.md` §PSI-27.

## Tareas

- [ ] Motor de reglas en el scheduler del server (patrón `runReminderSweep`, idempotente):
  - **Post no-show**: cita `canceled`/no completada sin reprogramar en 48 h → mensaje
    de reenganche con link del portal (PSI-25).
  - **Seguimiento post-alta / reactivación**: paciente `inactive` a los N meses (opt-in
    por paciente) → mensaje de seguimiento.
  - **Preparación de primera cita**: al crear la primera cita → mensaje con indicaciones
    (ubicación, documentación) desde plantilla editable.
- [ ] Plantillas de mensaje editables en ajustes (variables `{{nombre}}`, `{{fecha}}`…).
- [ ] Cada envío = `SystemNotification` con estado real; pausable por paciente y
      globalmente.

## Criterios de aceptación (verificables)

- [ ] Un no-show genera el mensaje a las 48 h una sola vez (test de idempotencia).
- [ ] Sin consentimiento → `blocked_no_consent` (test).
- [ ] Las secuencias se pueden desactivar desde ajustes (global y por paciente).
- [ ] `npm run lint`, `npm test`, `npm run build` en verde.

## Notas para el agente

- Leer `docs/state.md` y la Constitución de `CLAUDE.md` antes de empezar.
- Reutilizar el patrón de `runReminderSweep` en `server.ts` (idempotente, respeta
  consentimiento, marca de enviado) y la infraestructura de envío de PSI-2
  (Resend/Twilio, degrada a `simulated` sin claves). Verificar leyendo el código real.
- Los tokens del portal (PSI-25, `purpose` extensible) para el link de reenganche.
- Cálculos de fechas (48 h, N meses) deterministas en `src/utils/`, con tests.
- Sin claves configuradas, todo debe degradar a `simulated` sin romper el modo local.
