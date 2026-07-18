# PSI-35 — Analítica de la propia práctica (práctica deliberada)

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-35: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Depende de: PSI-17, PSI-18. El espejo del terapeuta — nadie se lo enseña.**
- Vista "Mi práctica" (solo agregados, nunca casos identificables): tamaño del efecto
  pre/post por instrumento y diagnóstico, % de mejora fiable/recuperación (índice de
  cambio fiable de Jacobson-Truax en `utils/`), duración media de tratamiento, tasa de
  abandono, comparativa con benchmarks publicados.
- Filtros por periodo y diagnóstico; evolución anual ("¿mejoro como clínico?").
- Exportable como informe anónimo (supervisión, acreditación, memoria de actividad).

**Aceptación:** con ≥5 casos cerrados con pre/post, la vista calcula effect size e
índice Jacobson-Truax correctos (tests con datos conocidos de la literatura).
