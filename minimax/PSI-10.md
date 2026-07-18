# PSI-10 — Dividir componentes gigantes

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-10: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Alcance:** trocear `PatientDetailsPage` (~2.4k líneas) y `ReportGenerator` (~1.3k) en subcomponentes/hooks.
**Aceptación:** sin cambios de comportamiento; archivos más mantenibles.
**Nota:** refactor puro de alto riesgo (sin cambio funcional). Se deja como tarea independiente para abordarlo con calma y verificación dedicada, en vez de arriesgar regresiones en la ficha clínica.

---

# Bloque: Evaluaciones Clínicas y Baremos (análisis 2026-07-02)

Origen: revisión de `EvaluationWizard.tsx`, `PatientEvaluationsTable.tsx`,
`PatientDetailsPage.tsx:870-918` (handlers) y `App.tsx:98-113` (panel de tareas).
Problema estructural: `tests` y `scores` son texto libre → no se puede graficar,
comparar pre/post ni corregir automáticamente.
