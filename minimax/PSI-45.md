# PSI-45 — Cobros sin fricción: bonos, anticipos y recordatorios de pago

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-45: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

- **Bonos de sesiones** (pack 5/10 con descuento, práctica habitual): se factura el bono
  al comprarlo y cada cita completada descuenta una sesión (contador visible en ficha y
  briefing PSI-29); la facturación automática (PSI-14) detecta bono activo y no duplica.
- **Recordatorio de impago amable y escalonado** (a los 7/21 días, plantilla editable,
  vía PSI-27 con su consentimiento) — cobrar sin incomodidad de perseguir.
- Registro de método de cobro (efectivo, Bizum, transferencia, tarjeta) con referencia;
  marcar pagado desde la propia agenda al completar la cita.
- (Opcional, fase 2) Link de pago en el recordatorio de cita vía proveedor externo —
  patrón Receta 6, degrada a `simulated` sin claves.

**Aceptación:** comprar un bono de 5 y completar 2 citas deja saldo 3 sin facturas
duplicadas (test de idempotencia con billing.ts); el recordatorio de impago se envía
una sola vez por escalón.

---

# Bloque: Automatización operativa y resiliencia (PSI-49 → PSI-56, añadido 2026-07-15)

> Origen: revisión de huecos de automatización no cubiertos por los bloques anteriores.
> Hilo conductor: reutilizar la infraestructura ya integrada (`portal_tokens` de PSI-25,
> scheduler `runReminderSweep`, triaje PSI-48) para eliminar trabajo manual restante y
> cubrir riesgos operativos (backup, migración, RGPD documental).
