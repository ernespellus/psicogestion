# PSI-53 — Backup local automático cifrado

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-53: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Cubre el riesgo real hoy (localStorage + Supabase, sin tercera copia) con mucho menos
coste que la parte de contingencia de PSI-38, a la que sirve de base.**
- "Copia de seguridad" en ajustes: exporta TODA la `localDB` (incluidas notas, que ya
  están cifradas) a un único fichero cifrado con AES-GCM (`src/utils/crypto.ts`) usando
  la clave maestra — nunca sale en claro (invariante RGPD).
- **Recordatorio automático**: si han pasado > N días (configurable, default 7) desde el
  último backup, tarea en el panel "Haz una copia de seguridad" (patrón del panel de
  tareas de `App.tsx`). Fecha del último backup persistida en settings.
- **Restauración verificable**: importar el fichero (pidiendo la clave con la que se
  cifró) restaura el estado completo; ida y vuelta testeada.

**Aceptación:** export→borrar caché→import = estado idéntico (test round-trip); el
fichero es ilegible sin clave; el recordatorio aparece a los N días y desaparece tras
el backup.
