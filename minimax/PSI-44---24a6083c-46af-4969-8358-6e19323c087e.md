# PSI-44 — Paquete trimestral para la gestoría

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-44: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Depende de: PSI-40, PSI-43. La función que más tiempo real ahorra cada trimestre.**
- Botón "Cierre del trimestre": genera un ZIP con todas las facturas emitidas (PDF),
  el libro de ingresos/gastos (Excel/CSV) y un resumen (totales, pendientes de cobro,
  clientes cercanos al umbral del 347).
- Envío directo por email al gestor (campo `gestorEmail` en ajustes) o descarga.
  Este paquete va **sin datos clínicos** — solo nombre/NIF de facturación (minimización
  RGPD); NO se protege con la contraseña del paciente (ADR-7 no aplica: el destinatario
  es el gestor). Protección decidida en **ADR-14**: contraseña del profesional (setting)
  aplicada al Excel del libro; el ZIP no se cifra.
- Checklist de cierre: facturas sin cobrar, huecos de numeración (no debería haber),
  gastos sin justificante.

**Aceptación:** un clic produce el ZIP completo del trimestre; el checklist detecta una
factura impagada y un gasto sin justificante en datos de prueba.
