# PSI-47 — Supervisor formativo: el profesional también aprende

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-47: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**Depende de: PSI-22 (fase A) y PSI-46. Convierte el supervisor en herramienta de
desarrollo profesional (práctica deliberada), no solo de apoyo puntual. 100% datos ya
existentes + `suggestion_feedback`; sin datos nuevos de pacientes.**
- **Modo socrático opcional** (toggle en el panel Supervisor, recordado en ajustes):
  antes de dar su análisis, el agente hace 1-2 preguntas de razonamiento clínico ("¿qué
  función cumple la evitación aquí?", "¿qué dato descartaría tu hipótesis?"); el
  profesional responde o pide la respuesta directa. La respuesta del profesional se
  contrasta ("coincidimos en X; no viste Y, y importa porque Z"). Es el modo con mayor
  valor formativo documentado en supervisión (modelar razonamiento, no dar soluciones).
- **Píldoras de aprendizaje:** cada corrección del supervisor aceptada por el profesional
  (o discrepancia resuelta a favor del agente) genera una píldora: concepto + por qué +
  cita (solo de `knowledge/`). Cola de repaso ligera en el Dashboard ("píldora de la
  semana"), con repaso espaciado simple (re-mostrar a 1/4/12 semanas, marcar "la tengo").
- **Perfil de desarrollo profesional** (privado, del usuario — no es dato de paciente):
  agregados sobre `suggestion_feedback` + rúbricas de fase C si existe + analítica de
  PSI-35: patrones recurrentes ("descartas sugerencias de exposición interoceptiva",
  "tus casos con diagnóstico X mejoran menos que tu media", "dimensión 'tarea entre
  sesiones' puntúa bajo de forma sostenida"). Presentado como observaciones con datos,
  nunca como juicio; mínimo N (p. ej. ≥5 casos) antes de mostrar un patrón.
- **Registro de discrepancias como aprendizaje bidireccional:** cuando el profesional
  descarta con motivo, el agente responde una sola vez con su mejor contraargumento
  citado (o cede: "tu motivo es razonable, mi base no cubre ese matiz" → candidato a
  `knowledge/` vía PSI-46). Sin bucles de debate; queda auditado quién "tenía razón"
  cuando el resultado del caso (evolutionScore/psicométricas post) lo permita valorar.

**Aceptación:** con el modo socrático activo, el panel pregunta antes de analizar y
contrasta la respuesta; una corrección aceptada aparece como píldora y reaparece a la
semana; con 5+ casos de prueba, el perfil muestra al menos un patrón con sus datos;
todo funciona sin añadir campos nuevos a `Patient`/`SessionNote`.
