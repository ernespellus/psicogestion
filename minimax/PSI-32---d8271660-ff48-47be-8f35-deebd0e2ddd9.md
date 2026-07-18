# PSI-32 — Trayectorias de respuesta esperada + alerta "not on track"

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-32: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Depende de: PSI-17, PSI-18, PSI-26. La joya del bloque (modelo Lambert/OQ-Analyst).**
- `src/utils/trajectories.ts`: curvas de recuperación esperada por instrumento y
  severidad inicial (percentiles por nº de sesión, a partir de datos publicados —
  parametrizable, sin ML opaco).
- En la gráfica de PSI-18: banda de trayectoria esperada superpuesta a la real del
  paciente. Si la puntuación real queda por encima del percentil de alarma ≥2 mediciones
  → alerta **"no en trayectoria"** con sugerencias accionables: revisar formulación
  (PSI-36), consultar flujo (PSI-21), valorar derivación (PSI-28).
- Es la respuesta basada en evidencia a la pregunta clínica más difícil: *"¿está
  funcionando este tratamiento?"* — detectada semanas antes que el juicio clínico solo.

**Aceptación:** un paciente con PHQ-9 estancado en sesión 8 dispara la alerta con el
razonamiento visible (esperado vs. real); lógica pura con tests.
