# PSI-36 — Formulación de caso visual (red de síntomas)

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-36: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

- Editor de **mapa de formulación**: nodos (síntomas, mantenedores, estresores,
  fortalezas) y flechas causales/funcionales — análisis funcional visual, reutilizando
  la infraestructura del genograma (`GenogramWorkspace`).
- Plantillas por modelo (TCC: situación→pensamiento→emoción→conducta; conductual:
  antecedente→respuesta→consecuencia). Se guarda versionado: la formulación evoluciona.
- Insertable como imagen en informes; los nodos pueden enlazar a objetivos (PSI-23).

**Aceptación:** crear, versionar y comparar dos formulaciones del mismo paciente;
exportable a informe.
