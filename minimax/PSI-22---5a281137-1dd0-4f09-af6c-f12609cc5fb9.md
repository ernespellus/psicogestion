# PSI-22 — Agente IA supervisor clínico senior (hipótesis, formulación y plan)

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-22: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Depende de: PSI-17, PSI-21. Requiere `aiProcessingConsent` (patrón PSI-1). Ampliado 2026-07-10.**
- Endpoint `/api/gemini/clinical-suggestions` (`requireAuth` + consentimiento en servidor):
  recibe datos **estructurados y minimizados** (edad, diagnósticos CIE-11, resultados
  psicométricos con fechas, evolutionScore) — nunca el texto libre de las notas.
- **System prompt compilado desde `knowledge/`** (SKILL.md + flujos + protocolos; ver
  nota del bloque). Personalidad: supervisor senior exigente y directo — no valida por
  cortesía, distingue "lo que los datos apoyan / hipótesis / falta por evaluar", cada
  recomendación con cita y estatus de evidencia, y cierra siempre con "próximo paso
  sugerido" (una sola acción).
- **Capacidades por fases** (cada una con su plantilla de salida fija de `knowledge/`):
  - *Fase A (este ticket):* hipótesis a explorar, instrumentos complementarios, señales
    de alerta (deterioro, comorbilidad frecuente) — cada una con justificación.
  - *Fase B:* formulación de caso (cadenas funcionales A-R-C + diagrama Mermaid
    renderizado en la ficha) y plan de tratamiento (protocolo elegido + por qué + adaptaciones).
  - *Fase C — supervisión de sesión ejecutada (rúbrica 7 dimensiones de
    `knowledge/04-supervision-sesion.md`):* ⚠️ **decisión de diseño pendiente** — requiere
    relato libre, y este ticket prohíbe enviar texto de notas. Opciones (a) campo aparte
    "relato para supervisión" anonimizado con validación de PII, o (b) fuera de la app
    (skill en Claude Code) — **pendiente del usuario**, registrada con recomendación en
    `docs/DECISIONES.md` § pendientes. No implementar C sin resolverla.
- UI: panel "Supervisor" en la ficha, colapsado por defecto, con disclaimer permanente
  y botones aceptar/descartar **+ motivo/corrección (alimenta PSI-46)**. Sin
  consentimiento → solo PSI-21 (local).
- **Integración con el panel de hipótesis de PSI-21 (añadido 2026-07-11, ADR-15):** la
  IA añade sobre cada hipótesis su etiqueta cualitativa ("apoyada por los datos / a
  explorar / falta evaluar") y puede proponer hipótesis nuevas o anomalías ("¿has
  considerado evaluar inatención?"), pero **nunca genera ni modifica el porcentaje** —
  el número es siempre del score determinista de PSI-21.
- Fallback sin IA: el motor de PSI-21 cubre el caso; la app nunca depende de Gemini.

**Aceptación:** con consentimiento, el panel muestra sugerencias justificadas con cita
presente en `knowledge/` (test: ninguna referencia fuera de la base); sin él, ofrece el
flujo local; aceptación/descarte/motivo quedan en `audit_logs` y `suggestion_feedback`.
