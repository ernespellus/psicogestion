# PSI-39 — Psicoeducación personalizada por diagnóstico

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-39: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Depende de: PSI-25. Complemento natural de PSI-23.**
- Biblioteca local de materiales (markdown/PDF propios del profesional + catálogo
  inicial por diagnóstico CIE-11: qué es el pánico, higiene del sueño, defusión…).
- "Enviar material" desde la ficha → visible en el portal con marca de leído; los
  materiales pueden ir ligados a tareas (PSI-23) o dispararse desde flujos (PSI-21).

**Aceptación:** enviar un material a un paciente con TAG, que lo lee en el móvil y el
profesional ve el estado; los materiales del catálogo son editables.

---

# Bloque: Gestión financiera adaptada a España (PSI-40 → PSI-45)

> **Principio:** el psicólogo no es contable ni quiere serlo. La app debe hacer lo
> correcto fiscalmente **por defecto** (exención de IVA sanitaria, numeración legal,
> rectificativas) y explicarlo en lenguaje llano cuando haga falta — nunca exigir que
> el usuario sepa qué es un "modelo 130" para poder facturar bien.
> ⚠️ Verificar el calendario normativo vigente al implementar: las fechas de Verifactu
> han cambiado varias veces.
