---
id: PSI-21
titulo: Motor de flujos de decisión clínica (evaluación guiada)
modelo: opus
fase: 2
prioridad: alta
depende_de: [PSI-17]
estado: hecho
completado: 2026-07-13
---

# Contexto

Primer ticket del bloque "Apoyo a la decisión clínica basada en evidencia"
(PSI-21→23, 46→48). Especificación completa: `TICKETS.md` §PSI-21 (ampliado
2026-07-11) + nota del bloque (fuente única `knowledge/`, regla anti-alucinación).
Plan ejecutable: `docs/PLAYBOOK-TICKETS.md` §PSI-21 (7 pasos) y su §0.
Decisiones vinculantes: **ADR-11** (recorrido → `PastEvaluation.flowRun`),
**ADR-15** (score determinista, flujos en `knowledge/` compilado, nunca JSONB).
Principio rector (formalizar como ADR al implementar): **el sistema sugiere,
el clínico decide** — toda recomendación con fuente, auditada.

**Sin IA: determinista, 100% local.** Esfuerzo L → el diseño DEBE trocear en
sub-entregas (patrón §0 del playbook, como PSI-25a-d).

**Prerequisito material:** `knowledge/` no existe aún en el repo. Su fuente es
la skill `C:\Users\Usuario\.claude\skills\psico-supervisor\references\`
(00-reglas-nucleo.md, 02-evaluacion-pruebas.md, 05-seguimiento-alta.md,
protocolos/). El diseño decide qué se copia a `knowledge/` y cómo lo consume
el build (`scripts/compile-knowledge.ts` según nota del bloque).

## Tareas (resumen; el detalle en TICKETS.md §PSI-21)

- [ ] `knowledge/` inicial + compilador a JSON tipado de flujos.
- [ ] `src/utils/decisionFlows.ts`: tipos declarativos (`DecisionFlow`, `Step`,
      `Condition` como datos evaluables sin `eval`) + motor puro
      (`advance`, `runFlow`) con tests.
- [ ] Flujos iniciales: depresión (PHQ-9→severidad→BDI-II/riesgo), ansiedad
      (GAD-7→LSAS/STAI), trauma — generados desde knowledge, cada uno con `source`.
- [ ] Banderas rojas deterministas (PHQ-9 ítem 9 > 0 / BDI-II ítem 9 ≥ 2 → banner
      riesgo; EAT-26/SCOFF sobre corte → valoración médica; CTS-2 positivo →
      contraindicación pareja conjunta), cada una con fuente; funcionan sin IA
      y sin conexión.
- [ ] Tracker de criterios diagnósticos por hipótesis (`criteriaStatus`) +
      `hypothesisScore(criteriosCumplidos, severidadPsicométrica) → %` pura,
      fórmula fija versionada (ADR-15), tests de reproducibilidad.
- [ ] UI: asistente paso a paso en `src/features/evaluaciones/` (estrena la
      estructura de ARQUITECTURA.md §7), entrada desde la ficha; ofrece "usar
      resultado del DD/MM" si hay `PastEvaluation.results` reciente.
- [ ] Panel "Hipótesis activas" (%, criterios ✓/○, banderas) + gate reflexivo
      de cierre de diagnóstico con checklist y registro en `audit_logs`.
- [ ] Recorrido guardado como `PastEvaluation` con `flowRun` (ADR-11),
      disponible para `{{evaluaciones}}` (PSI-20).

## Criterios de aceptación (verificables)

- [ ] Test: mismo flujo + mismos inputs → mismo recorrido, siempre.
- [ ] Con PHQ-9=18 registrado, el flujo de depresión llega a la recomendación
      correcta de la guía citada (fuente visible).
- [ ] Con PHQ-9 ítem 9 = 2 y total bajo, el banner de riesgo aparece igualmente,
      sin consentimiento IA y sin conexión.
- [ ] El panel muestra "N de M criterios" y un % idéntico en cada ejecución con
      los mismos datos (test de reproducibilidad).
- [ ] Registrar un diagnóstico con bandera roja activa pasa por el gate de
      confirmación y queda en `audit_logs`.
- [ ] El recorrido queda guardado como `PastEvaluation` con `flowRun` y aparece
      en `{{evaluaciones}}`.
- [ ] `npm run lint`, `npm test`, `npm run build` en verde.

## Notas para el agente

- Leer `docs/state.md` y la Constitución de `CLAUDE.md` antes de empezar.
- Trampas (playbook): el motor NO conoce React ni localDB (100% puro); las
  condiciones son DATOS, jamás código evaluable; toda recomendación lleva
  `source` visible; la fórmula del score es un contrato (cambiarla exige test
  de regresión y el `flowRun` guarda la versión).
- El % NUNCA viene de la IA (ADR-15). Este ticket no toca Gemini en absoluto.
- `past_evaluations` es jsonb → `flowRun` no requiere migración SQL (ADR-11).

## Diseño aprobado

(Arquitecto, 2026-07-12. Hallazgo verificado: `EvaluationResult` solo guarda
totales — el ítem 9 se captura como paso-pregunta dedicado del flujo; y
EAT-26/SCOFF/CTS-2 no están en `INSTRUMENTS` — se dan de alta en 21b.)

### Troceo (esfuerzo L → 4 sub-entregas)

| Sub | Alcance | Verificable |
|---|---|---|
| **21a** | `knowledge/` (copia verbatim de la skill psico-supervisor + `flows/*.flow.md` y `red-flags.md` nuevos con frontmatter+bloque YAML) + `scripts/compile-knowledge.ts` (valida refs y falla el build) + salidas TS **versionadas** en `src/generated/` (`decisionFlows.ts`, `redFlags.ts`, `knowledgeVersion.ts` con hash) + script npm `compile:knowledge` encadenado a `build` | `npm run compile:knowledge` + `tsc --noEmit` |
| **21b** | `src/types.ts`: `FlowRun`/`FlowRunStep` + `PastEvaluation.flowRun?`. `src/utils/decisionFlows.ts`: tipos (`DecisionFlow`, `Step`, `Branch`, `Condition` = datos AND sin eval, `Criterion`, `Hypothesis`) + motor puro `matchesCondition`/`advance`/`runFlow`/`criteriaStatus`/`severityToNorm`. `hypothesisScore` v1 = `round(100*(0.6*fracCrit + 0.4*severityNorm))` (sin severidad: solo fracCrit), clamp [0,100], `HYPOTHESIS_SCORE_VERSION="v1"`. `src/utils/redFlags.ts`: `evaluateRedFlags(ctx)` sobre `RED_FLAG_RULES` generadas (suicidio vía `answers` de pasos-pregunta `phq9_item9`/`bdi2_item9`; EAT-26≥20/SCOFF≥2/CTS-2 vía `results[].rawScore`). Alta EAT-26/SCOFF/CTS-2 en `instruments.ts` con cortes y `source`. Tests: determinismo, PHQ-9=18→recomendación, ítem9=2→bandera, score reproducible + fronteras, anti-alucinación (todo con `source`) | `npx vitest run` |
| **21c** | `src/features/evaluaciones/`: `DecisionFlowAssistant.tsx` (props `patient`/`onSaveEvaluation`/`onClose`, botón "usar resultado del DD/MM" si hay `results` previos), `useDecisionFlow.ts`, `RedFlagBanner.tsx`, barrel. Al terminar: `PastEvaluation` `status:"pasado"` con `flowRun` completo (con `knowledgeVersion`+`scoreVersion`) **y** `results[]` poblado (imprescindible para `{{evaluaciones}}`), vía `handleSaveEvaluation` existente. Wiring: botón "Evaluación guiada" en `PatientDetailsPage.tsx` junto a `PatientEvaluationsTable` (~1854) | manual: recorrido → informe |
| **21d** | `HypothesisPanel.tsx` (% determinista + "N de M" ✓/○ + banderas) y `DiagnosisCloseGate.tsx` (modal si bandera activa o ≥2 hipótesis con score ≥ 50 —constante documentada—; al confirmar → `localDB.addAuditLog` `action:"diagnostico_confirmado_con_alertas"` con avisos mostrados) | manual + audit_logs |

### Riesgos clave
1. Ítem 9: NUNCA derivarlo del total; es paso-pregunta con valor en `flowRun`.
2. Poblar `results[]` además de `flowRun` al guardar (si no, falla `{{evaluaciones}}`).
3. `src/generated/` obsoleto si se edita knowledge sin recompilar → `compile:knowledge` en `build` (+ test de drift opcional).
4. Criterios diagnósticos se redactan en `knowledge/flows/` con `source` CIE-11/DSM-5-TR (no existen literalmente en la skill) — contenido curable por PSI-46.
5. Recomendado ADR-17 documentando la fórmula v1 del score.

### Fuera de alcance
IA/Gemini y etiquetas cualitativas (PSI-22), triaje (PSI-48 — `flowRun.triage?` queda reservado), curación (PSI-46), intervenciones (PSI-23). El compilador solo emite flujos+banderas+versión.
