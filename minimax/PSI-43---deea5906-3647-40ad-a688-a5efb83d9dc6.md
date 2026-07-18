# PSI-43 — Gastos deducibles + libro de ingresos y gastos

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-43: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

- Entidad `Expense` (Receta 1 del manual): fecha, concepto, categoría, importe, foto/PDF
  del justificante (adjunto local + sync).
- **Categorías precargadas del psicólogo autónomo**: alquiler de consulta, cuota de
  colegiación, seguro RC, formación/supervisión, cuota de autónomos, software, material —
  con nota sobre deducibilidad típica ("consúltalo con tu gestor" donde haya matices).
- **Libro registro de ingresos y gastos** exportable en el formato Excel orientativo de
  la AEAT — lo que el gestor pide cada trimestre.
- El beneficio (ingresos − gastos) alimenta la "reserva para impuestos" de PSI-42.

**Aceptación:** registrar un gasto con foto en <30 s; el libro exportado cuadra con
facturas y gastos del periodo (test de agregación).
