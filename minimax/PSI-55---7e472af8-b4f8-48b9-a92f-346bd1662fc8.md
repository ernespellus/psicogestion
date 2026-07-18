# PSI-55 — Panel RGPD operativo: RAT + registro de brechas

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-55: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Cierra dos casillas pendientes del checklist RGPD de CLAUDE.md con generación de
documentos, sin datos nuevos de pacientes.**
- **Registro de Actividades de Tratamiento (art. 30 RGPD)**: plantilla precargada con
  los tratamientos reales de la app (gestión de pacientes, notas clínicas art. 9,
  facturación, notificaciones, IA con consentimiento, portal) — el usuario solo revisa
  y completa sus datos de responsable → export PDF/impresión. Versionado (fecha de
  última revisión visible, aviso anual de revisión como tarea del panel).
- **Registro de brechas de seguridad (art. 33)**: alta manual de incidente (fecha,
  descripción, datos afectados, medidas, notificada AEPD sí/no y por qué — recordatorio
  del plazo de 72 h) con export. Esperablemente vacío: su existencia es la obligación.
- Sección "RGPD" en ajustes agrupando esto + lo existente (retención, anonimización,
  export de ficha) — el estado de cumplimiento en una pantalla.

**Aceptación:** el RAT se genera con los tratamientos precargados y exporta a PDF; dar
de alta una brecha muestra el aviso del plazo de 72 h; la revisión anual vence y crea
tarea.
