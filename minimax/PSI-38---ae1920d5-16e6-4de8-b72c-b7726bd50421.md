# PSI-38 — Portabilidad, interoperabilidad y contingencia digital

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-38: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

- **Export estructurado completo** (JSON documentado + FHIR básico para diagnósticos y
  resultados): portabilidad RGPD real y salida sin fricción hacia otro software — la
  ausencia de *lock-in* como bandera.
- **Protocolo de contingencia profesional** ("testamento digital"): paquete cifrado de
  emergencia + instrucciones para que un colegiado designado acceda a las historias si
  el profesional fallece o queda incapacitado (obligación deontológica que ningún
  software resuelve hoy). Documentar el procedimiento en `docs/`.
- Import desde el export propio (restauración completa verificable).

**Aceptación:** export→borrar caché→import = estado idéntico (test de ida y vuelta);
el paquete de contingencia se genera y descifra con la clave del designado.
