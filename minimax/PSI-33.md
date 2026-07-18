# PSI-33 — Predicción de abandono terapéutico (ML local y explicable)

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-33: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

- Score de riesgo de abandono por paciente con modelo **transparente** (puntuación
  ponderada o regresión logística en TS puro, sin dependencias ni cajas negras):
  cancelaciones recientes, huecos entre sesiones, tendencia de adherencia, no-shows,
  impagos, fase temprana del tratamiento (sesiones 1-3 = máximo riesgo empírico).
- Cada score muestra SUS factores ("2 cancelaciones en 3 semanas, adherencia ↓") —
  explicable o no se enseña. Riesgo alto → tarea en el panel + sugerir secuencia de
  reenganche (PSI-27). 100% local, sin consentimiento extra (no sale del dispositivo).
- Fase 2 (opcional): recalibrar pesos con los datos históricos de la propia consulta.

**Aceptación:** el score aparece en ficha y panel con sus factores; test unitario de la
función de scoring; nunca se muestra un riesgo sin explicación.
