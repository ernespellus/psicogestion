# PSI-46 — Bucle de aprendizaje del sistema (feedback → curación → knowledge)

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-46: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Depende de: PSI-22. El sistema "aprende" editando `knowledge/` con revisión humana y
tests de regresión — nunca reentrenando el modelo ni editando salidas compiladas.**
- Carpeta `knowledge/` en el repo (fuente única, ver nota del bloque) + script
  `scripts/compile-knowledge.ts` (markdown → JSON de flujos, catálogo y system prompt).
- Nueva entidad `SuggestionFeedback` (tabla `suggestion_feedback`, patrón sync/RLS
  habitual): sugerencia mostrada, contexto minimizado (flujo, hash del prompt, versión de
  `knowledge/`), veredicto (👍/👎/aceptada/descartada), **motivo**, **corrección editada**
  (qué debería haber dicho) y **apunte libre** (experiencia propia, referencia nueva —
  marcado "pendiente de verificar evidencia" hasta curarlo). Estado de curación:
  `pending | accepted | rejected | needs_evidence`.
- **Vista de curación** (sección en Dashboard o vista propia): feedback pendiente
  agrupado por archivo de `knowledge/` afectado, con acciones marcar
  aceptado/rechazado/pendiente. La edición del markdown se hace en el repo (commit),
  no desde la UI; la vista enlaza archivo y muestra el diff sugerido por la corrección.
- **Regla de oro:** cada corrección aceptada genera ANTES del commit una **viñeta de
  test** en `src/utils/__tests__/knowledge-vignettes/` (entrada estructurada → aserción
  sobre la salida: regla de PSI-21 o contenido exigido/prohibido en el prompt/respaldo de
  PSI-22). El sistema no puede repetir un error ya corregido. `npm test` las ejecuta.
- Versionado visible: cada sugerencia registra con qué versión de `knowledge/` se generó
  (hash corto), para poder auditar "por qué dijo esto entonces".

**Aceptación:** descartar una sugerencia con corrección la deja en la cola; tras curarla,
existe su viñeta y pasa en `npm test`; la sugerencia registra la versión de `knowledge/`.
