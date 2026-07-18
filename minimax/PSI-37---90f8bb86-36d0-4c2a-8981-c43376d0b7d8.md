# PSI-37 — Consentimientos informados firmados en el portal

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-37: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Depende de: PSI-25. Cierra el círculo RGPD/deontológico con valor probatorio.**
- Plantillas versionadas de consentimiento (terapia, menores, telepsicología, IA,
  compartir con terceros de PSI-28); envío por token → el paciente lee y **firma en el
  móvil** (trazo + hash del documento + timestamp + IP como evidencia).
- PDF firmado protegido (ADR-7) archivado en la ficha; estado por paciente visible
  (pendiente/firmado/revocado — la revocación también se firma y queda auditada).
- Los campos de consentimiento existentes (`notificationConsent`, `aiProcessingConsent`)
  pasan a poder originarse de un documento firmado, no solo de un checkbox del profesional.

**Aceptación:** ciclo completo enviar→firmar→PDF archivado→campo actualizado; la
revocación deja rastro y desactiva el consentimiento correspondiente.
