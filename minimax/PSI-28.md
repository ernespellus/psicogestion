# PSI-28 — Comunicación con profesionales asociados (derivación y alertas)

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-28: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

- Profesionales asociados (psiquiatra, médico de cabecera, tutor…) por paciente:
  **extender `LinkedContact` existente** con `role`/`email`/`phone` (**ADR-13**, no crear
  entidad paralela).
- **Informe de derivación** desde plantilla (motivo, evaluaciones clave vía
  `{{evaluaciones}}` de PSI-20, tratamiento actual) → PDF protegido (ADR-7) + registro
  de a quién se envió. Requiere consentimiento específico del paciente para compartir
  con ese tercero (nuevo campo con fecha, patrón ADR-6).
- **Alertas que exigen contacto profesional**: deterioro psicométrico (PSI-18), ítem 9
  PHQ-9 (PSI-26) o alerta clínica → tarea prioritaria en el panel "Contactar con X"
  con teléfono/email del asociado a un clic; su resolución queda auditada.

**Aceptación:** derivación genera PDF protegido y queda registrada con consentimiento;
una alerta de riesgo crea la tarea de contacto encabezando el panel.

---

# Bloque: Eficiencia en consulta (PSI-29 → PSI-31)
