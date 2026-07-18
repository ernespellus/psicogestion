# PSI-54 — Importador de pacientes desde CSV/Excel

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-54: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Coste único que elimina horas de picar datos al migrar desde hoja de cálculo u otro
software.**
- Vista "Importar pacientes" en ajustes: subir CSV/Excel (parseo con `xlsx-populate` ya
  presente), **mapeo de columnas asistido** (nombre, email, teléfono, DNI, fecha de
  nacimiento…) con autodetección por cabecera.
- **Previsualización + validación antes de escribir**: filas con error (DNI inválido,
  fecha mal formada, duplicado por DNI/email contra `localDB`) marcadas y excluibles;
  nada se guarda hasta confirmar. Import auditado (`pacientes_importados`, N filas).
- Todo local (el fichero nunca sale del navegador); los creados entran por `localDB` +
  outbox como cualquier alta (sync normal).

**Aceptación:** un CSV de 20 filas con 2 erróneas importa 18 y explica las 2; re-importar
el mismo fichero no duplica (detección por DNI/email); test del parser/validador puro.
