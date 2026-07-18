# PSI-30 — Notas asistidas: dictado → SOAP con IA

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-30: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Formaliza el ítem del roadmap. Requiere `aiProcessingConsent`; patrón PSI-22.**
- Dictado con Web Speech API (local) en `InteractiveNoteWriter`; el borrador de texto
  se estructura a SOAP vía `/api/gemini/structure-note` (consentimiento en servidor).
- El resultado SIEMPRE es borrador editable — nunca se guarda sin revisión del clínico.
- Alternativa sin IA: plantilla SOAP local con las secciones vacías (la app no depende
  de Gemini). El audio nunca se sube: solo el texto ya transcrito localmente.

**Aceptación:** dictar 2 min produce un borrador SOAP editable; sin consentimiento se
ofrece la plantilla local; nada se persiste sin confirmación.
