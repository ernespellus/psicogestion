# PSI-41 — Cumplimiento Verifactu (RD 1007/2023)

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-41: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Depende de: PSI-40. Obligatorio para autónomos desde julio 2026 — confirmar calendario y alcance exacto antes de empezar.**
- Registro de facturación conforme: **hash encadenado** entre facturas (inalterabilidad
  verificable), huella + timestamp por registro, **QR tributario** en el PDF, log de
  eventos del sistema de facturación.
- ⛔ Decisión previa **pendiente del usuario** (registrada con recomendación en
  `docs/DECISIONES.md` § pendientes): modo "no Verifactu con requisitos" vs. Verifactu
  con **envío a AEAT** vs. servicio certificado de terceros (coste/beneficio para
  usuario único). Al resolverla, promoverla a ADR.
- La cadena de hashes convive con el offline-first: se genera en local al emitir y se
  sincroniza; una factura no puede emitirse dos veces con el mismo número (idempotencia
  ya resuelta por IDs cliente + numeración de PSI-40).

**Aceptación:** cada factura emitida lleva QR y hash encadenado con la anterior;
alterar un registro histórico rompe la verificación de cadena (test); ADR escrito.
