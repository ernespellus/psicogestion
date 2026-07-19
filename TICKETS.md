# Backlog / Tickets — PsicoGestión

Estado a 2026-07-15. Ver contexto de arquitectura en `CLAUDE.md` y `supabase/README.md`.

> **Antes de implementar cualquier ticket pendiente:** leer su plan ejecutable en
> `docs/PLAYBOOK-TICKETS.md` (archivos en orden, código gemelo a copiar, trampas y
> verificación) y seguir el protocolo de su §0. Los tickets dicen *qué*; el playbook
> dice *cómo*.

Leyenda — Prioridad: 🔴 alta · 🟠 media · 🟢 baja · Esfuerzo: S/M/L.

> **Bloque actual:** Evaluaciones Clínicas y Baremos (PSI-16 → PSI-20) ✅ CERRADO (2026-07-12).
> **Próximas sesiones:** Apoyo a decisión clínica (PSI-21+), Facturación legal (PSI-40/41),
> Portal paciente (PSI-25), Eficiencia consulta (PSI-29) — ver "Siguiente paso sugerido" en `docs/state.md`.

---

## ✅ Ya hecho (referencia)
- Backend Supabase (esquema + RLS), offline-first con sync, retención configurable 5–25 (no destructiva).
- Consentimiento de notificaciones (no bloquea notas). Exportaciones protegidas (PDF/Excel, contraseña DNI+iniciales).
- Solapamientos de agenda. Export de ficha completa (PDF+Excel). Auditoría sincronizada. Ciclo de vida paciente (baja/reactivar/anonimizar, sin borrado). Fix modelo Gemini + auth en endpoints IA.

---

## ✅ PSI-1 — Consentimiento para procesamiento con IA · HECHO (2026-06-30)
- Campos `aiProcessingConsent`/`aiProcessingConsentDate` en `Patient` (types, mappers, `schema.sql` con migración idempotente).
- `ReportGenerator`: al generar con IA sin consentimiento se abre un modal que explica el envío a Gemini y ofrece **otorgar consentimiento** (auditado) o **usar plantilla 100% local**. Badge de estado de consentimiento en el panel IA.
- Backend: `/api/gemini/generate-report` rechaza con `403 NO_AI_CONSENT` si no llega `aiConsent: true`.

## ✅ PSI-2 — Recordatorios reales email/WhatsApp · HECHO (pendiente prueba E2E con proveedor)
- Backend `/api/notify/appointment-reminder`: email vía **Resend** y WhatsApp vía **Twilio** (HTTP real, sin dependencias nuevas). Sin claves configuradas → estado `simulated` (no rompe el modo local).
- Respeta el consentimiento: sin `notificationConsent` → `blocked_no_consent` y no se envía. Estado real `sent`/`failed` registrado como `SystemNotification`.
- Frontend: `src/lib/notifications.ts` + botón "Enviar recordatorio" por cita en la agenda. Vars en `.env.example`.
- ⚠️ Verificación pendiente: configurar cuentas Resend/Twilio reales y confirmar entrega.

## ✅ PSI-3 — UI de login con Supabase Auth · HECHO (2026-06-30)
- `LoginView` (email/password + alta). App: 1er gate sesión de nube → 2º gate clave maestra. `onAuthStateChange` maneja expiración (bloquea caché local). Botón "Cerrar sesión de nube". Sin Supabase configurado, no se exige login.

## ✅ PSI-4 — Indicador de estado de sincronización · HECHO (2026-06-30)
- `SyncStatusBadge` en la barra lateral: estados "al día / sincronizando / N sin subir / sin conexión / solo local", refresco en vivo y botón "sincronizar ahora". `sync.ts` expone `isSyncing()`/`isSyncEnabled()`.

## ✅ PSI-5 — Robustez del sync: borrados y conflictos · HECHO (2026-06-30)
- `reconcileDeletions()` propaga borrados remotos usando un conjunto de "ids conocidos" (`getSyncedIds`), sin tocar datos de ejemplo ni creados offline. Suscripción **realtime** opcional (best-effort) que dispara `syncNow()`. LWW documentado en `sync.ts`.

## ✅ PSI-6 — Revisión de retención en la UI · HECHO (2026-06-30)
- Sección en el Dashboard que lista pacientes de baja con antigüedad > retención configurada (aprox. local por fecha de alta) y enlaza a su ficha para **anonimizar**. Nunca borra.

## ✅ PSI-7 — Estadísticas del dashboard · HECHO (2026-06-30)
- Métricas reales desde `localDB`: altas/mes, sesiones/mes, evolución media (1-10), % evolución favorable, ingresos cobrados del mes y distribución por etiquetas clínicas. (Sustituye los valores fijos previos.)

## ✅ PSI-8 — Tests automatizados · HECHO (2026-06-30)
- Vitest + jsdom. 24 tests verdes: `crypto` (roundtrip/clave errónea), `scheduling` (solapamientos), `protectedExport` (contraseña DNI+iniciales), `localDB`/outbox, `mappers`. Scripts `npm test` / `npm run test:watch`.

## ✅ PSI-9 — Rendimiento: code-splitting · HECHO (2026-06-30)
- Vistas con `React.lazy`/`Suspense` y `manualChunks` (jsPDF/html2canvas, xlsx-populate, tiptap, mammoth). Bundle inicial de ~2 MB → ~471 kB (134 kB gzip); libs pesadas en chunks aparte cargados bajo demanda.

## ✅ PSI-11 — Rotación de clave maestra · HECHO (2026-06-30)
- `MasterKeyRotationModal`: verifica la clave actual, deriva una nueva y **re-cifra todas las notas** locales; actualiza salt + verificador y la sesión en memoria. Trigger en el Dashboard. Auditado.

---

## ✅ PSI-10 — Dividir componentes gigantes · Esfuerzo: M · HECHO (2026-07-13)

Refactorizado progresivamente durante el desarrollo: PatientDetailsPage extraído en
subcomponentes (panels), FinanceDashboard, ExpensesManager, QuarterlyPackageManager,
ImportPatientsManager, IcalFeedSettings, RgpdPanelManager, WaitlistManager, etc.

---

# Bloque: Evaluaciones Clínicas y Baremos (análisis 2026-07-02)

Origen: revisión de `EvaluationWizard.tsx`, `PatientEvaluationsTable.tsx`,
`PatientDetailsPage.tsx:870-918` (handlers) y `App.tsx:98-113` (panel de tareas).
Problema estructural: `tests` y `scores` son texto libre → no se puede graficar,
comparar pre/post ni corregir automáticamente.

## ✅ PSI-16 — Fixes del módulo de evaluaciones · HECHO (2026-07-02)
- **Pérdida de datos**: lógica extraída a `src/utils/evaluations.ts` (`buildEvaluationSavePayload`,
  pura y testeada). Al volver una "pasada" a "pendiente" los resultados **se conservan**;
  solo se vacían con checkbox explícito ("Vaciar también los resultados… irreversible")
  que aparece en el paso 2 del wizard cuando había resultados.
- **Bug UTC**: `toISODateLocal` en `EvaluationWizard` (init/reset/carga) y
  `handleSaveEvaluation`.
- **Auditoría**: `evaluacion_creada` / `evaluacion_modificada` / `evaluacion_eliminada`
  con detalle de instrumentos y fecha.
- **Borrado protegido**: modal propio (sin `window.confirm`);
  `findDiagnosesValidatedByEvaluation` (pura, testeada) lista los diagnósticos cuya
  validación se apoya en la evaluación antes de confirmar.
- **Fecha real de aplicación**: al marcar "pasado" una evaluación que estaba pendiente,
  la fecha salta a hoy y el paso 3 incluye campo "Fecha Real de Aplicación" editable
  (con recordatorio de la fecha programada original).
- **Wizard**: progreso fijo "Paso X de 3" (el 3º se omite si queda pendiente).
- Tests: 8 nuevos en `evaluations.test.ts` (72 en total, verdes). `tsc --noEmit` limpio.

## ✅ PSI-17 — Catálogo de instrumentos + resultados estructurados · HECHO
**La mejora clave: desbloqueó PSI-18/19/20.** *(Estado corregido al implementar PSI-18:
el código ya cumplía todos los criterios — `instruments.ts`, `results` en `PastEvaluation`,
catálogo único en ambos componentes, 20 tests verdes — pero este archivo no se había
actualizado. Ver `PLAYBOOK-TICKETS.md` para la nota completa.)*
- Nuevo `src/utils/instruments.ts`: catálogo compartido
  `{ acronym, name, maxScore, cutoffs: [{ min, max, severity }] }` para BDI-II, BAI,
  PHQ-9, GAD-7, STAI, SCL-90-R, LSAS, MBI… Sustituye a los DOS `COMMON_TESTS`
  divergentes (`EvaluationWizard.tsx:12` — 7 ítems — vs `PatientDetailsPage.tsx:174` — 9
  ítems con otros nombres), que hoy pueden romper el matching evaluación↔diagnóstico.
- Extender `PastEvaluation` con `results?: { instrument, rawScore, maxScore?,
  severity?, percentile? }[]` — **retrocompatible**: `tests`/`scores` texto se conservan.
- Wizard paso 3: resultados **fila a fila** (instrumento del catálogo + puntuación
  bruta → **severidad calculada automáticamente** con los puntos de corte).
- `getPatientPassedInstrumentDetails` (`PatientDetailsPage.tsx:152`) pasa de parsear
  strings con `split(/[,;\n]/)` a leer `results[].instrument`.
- `past_evaluations` ya es jsonb → sin migración SQL. Incluir resultados en el dossier
  RGPD (`patientDossier.ts:66,212`).

**Aceptación:** `scoreToSeverity` pura con tests; un único catálogo importado por wizard
y validación de diagnósticos; las evaluaciones antiguas (solo texto) se siguen mostrando.

## ✅ PSI-18 — Evolución psicométrica: gráfica + alerta de deterioro · HECHO (2026-07-11)
- `getInstrumentSeries` y `detectPsychometricDecline` en `src/utils/evaluations.ts`
  (puras, con tests: sube/baja/igual tramo y frontera exacta).
- `src/components/patient-details/PsychometricChart.tsx`: SVG propio (sin librería),
  línea + bandas de fondo por tramo de severidad (paleta de estado, `dataviz`), leyenda
  y tooltip en hover. Se pinta una gráfica por instrumento con ≥2 aplicaciones "pasado"
  en `PatientDetailsPage.tsx`, justo debajo de `PatientEvaluationsTable`.
- Alerta: `SystemNotification` tipo `psychometric_decline` (nuevo en `types.ts`) creada
  en `handleSaveEvaluation` vía `localDB.saveNotification` (no se replicó el patrón
  `checkClinicalDecline` literal porque ese método no encola el cambio — bug detectado
  y evitado, no arrastrado). Id determinista por (evaluación anterior, evaluación
  actual, instrumento) → no duplica al re-guardar.
- **Bug corregido en el mismo cambio (bloqueaba la funcionalidad):** `handleSaveEvaluation`
  no copiaba `results` al crear una evaluación NUEVA (solo al editar) — los resultados
  estructurados de PSI-17 nunca se guardaban en el alta. Sin este fix no podía haber
  nunca una serie con datos.
- Tests: 7 nuevos en `evaluations.test.ts` (91 en total, verdes). `tsc --noEmit` limpio.
- Verificación manual de la UI (recorrido en navegador) **no realizada**: este entorno
  no tiene herramienta de automatización de navegador disponible. Cubierto por tests
  unitarios de la lógica (incluye el caso exacto PHQ-9 8→16) y por lectura del árbol JSX
  integrado; recomendado que el usuario confirme visualmente el primer uso.

## 🟠 PSI-19 — Pendientes: vencidas, re-test y aplicación rápida · Esfuerzo: S-M · ✅ HECHO (2026-07-11)
- **Vencidas**: `isEvaluationOverdue` + `sortPendingEvaluations` (puras, en
  `src/utils/evaluations.ts`, "hoy" siempre como parámetro) → badge rojo "Vencida" en
  `PatientEvaluationsTable` y en el panel de tareas (`App.tsx`), vencidas primero por fecha.
- **"Marcar como aplicada"**: botón en filas pendientes de `PatientEvaluationsTable` →
  abre el wizard con `initialStep=3` (estado "pasado", fecha de hoy), sin recorrer pasos.
- **Re-test programado**: `buildRetestEvaluation` (pura) + diálogo "¿Programar re-test?"
  (4/8/12 semanas) en el wizard al transicionar a "pasado" (re-guardar una ya aplicada
  no re-pregunta) → crea la pendiente futura con los mismos instrumentos, NUNCA los
  resultados.
- Además del plan del playbook se tocó `PatientDetailsPage.tsx` (cableado de props,
  ~12 líneas, corrección registrada en el playbook).

**Aceptación (evidencia):** 11 tests nuevos en `evaluations.test.ts` (102 en total,
verdes); `tsc --noEmit` limpio; verificación visual en navegador pendiente (sin
herramienta de automatización en el entorno de implementación).

## ✅ PSI-20 — Placeholder `{{evaluaciones}}` en informes · HECHO (2026-07-12)
- Funciones `summarizeEvaluationsByInstrument` + `renderEvaluationsPlaceholder` (texto)
  + `renderEvaluationsPlaceholderHtml` (tabla HTML) en `src/utils/evaluations.ts` con
  8 tests nuevos (110 en total verdes).
- Placeholder registrado en `ReportGenerator.tsx` (PLACEHOLDERS/fillTemplate) y
  `TipTapReportEditor.tsx` (VARIABLES/handleReplaceVariables).
- Sin evaluaciones estructuradas (PSI-17) → "Sin evaluaciones registradas"; nunca rompe.
- Verificación independiente: 3/3 criterios PASA; verificación manual pendiente
  (recorrido visual en navegador).

---

# Bloque: Apoyo a la decisión clínica basada en la evidencia (PSI-21 → PSI-23, PSI-46 → PSI-48)

> Principio rector (añadir como ADR al implementar): **el sistema sugiere, el clínico
> decide**. Toda recomendación se presenta como apoyo con su fuente (guía clínica),
> nunca como prescripción; se audita qué se sugirió y qué se aceptó.

> **Fuente única de conocimiento (añadido 2026-07-10):** el contenido clínico de todo el
> bloque vive en `knowledge/` (markdown versionado en el repo, origen: skill
> `psico-supervisor` de `~/.claude/skills/`). Un script de build (`scripts/compile-knowledge.ts`)
> lo compila a tres salidas: JSON de flujos (PSI-21), catálogo de intervenciones (PSI-23)
> y system prompt del supervisor (PSI-22). **Nunca editar las salidas a mano**; el
> feedback del profesional modifica `knowledge/` vía el bucle de curación (PSI-46).
> Regla anti-alucinación: el agente solo cita instrumentos, cortes, protocolos y
> referencias presentes literalmente en `knowledge/`; fuera de eso responde
> "excede mi base documentada — verificar en la fuente".

## ✅ PSI-21 — Motor de flujos de decisión clínica (evaluación guiada) · Esfuerzo: L · HECHO (2026-07-13)
**Depende de: PSI-17 (catálogo de instrumentos). Sin IA: determinista, 100% local.**
- Nuevo `src/utils/decisionFlows.ts`: árboles de decisión **declarativos** (JSON tipado)
  que codifican rutas de evaluación basadas en guías (NICE, APA, GPC del SNS):
  `{ id, title, source, steps: [{ question | instrument, branches: [{ condition, next | recommendation }] }] }`.
- Flujos iniciales: cribado de depresión (PHQ-9 → severidad → BDI-II/riesgo suicida),
  ansiedad (GAD-7 → LSAS/STAI según perfil), y trauma. Ampliable sin tocar código.
- UI: asistente paso a paso desde la ficha del paciente; cada paso puede leer resultados
  ya registrados (`PastEvaluation.results`) y proponer el siguiente instrumento.
- Al terminar: resumen del recorrido (pasos, respuestas, recomendación final + fuente)
  guardado como `PastEvaluation` con campo `flowRun` (**ADR-11**) y disponible para
  `{{evaluaciones}}` (PSI-20).
- Motor puro con tests (dado un flujo y respuestas → mismo recorrido siempre).
- **Banderas rojas deterministas (añadido 2026-07-10):** las reglas de seguridad de
  `knowledge/00-reglas-nucleo.md` se implementan AQUÍ, no en la IA — deben funcionar
  sin consentimiento IA y sin conexión. Mínimo: PHQ-9 ítem 9 > 0 / BDI-II ítem 9 ≥ 2 →
  banner de protocolo de riesgo (integra la alerta de deterioro de PSI-15); EAT-26/SCOFF
  sobre corte → aviso de valoración médica; cribado CTS-2 positivo → contraindicación de
  terapia de pareja conjunta. Cada regla con su fuente. La IA (PSI-22) puede *añadir*
  avisos, nunca es la única vía de detección de riesgo.
- Los árboles iniciales se generan desde `knowledge/02-evaluacion-pruebas.md` y
  `knowledge/05-seguimiento-alta.md` (cribado→específicos, y continuar/ajustar/alta con
  cambio fiable), no se redactan ad-hoc.
- **Tracker de criterios diagnósticos (añadido 2026-07-11):** cada flujo declara qué
  criterio(s) diagnóstico(s) evidencia cada respuesta/resultado; el motor mantiene el
  estado por hipótesis ("cumple 3 de 5 criterios de episodio depresivo — faltan X, Y").
  Los criterios viven en `knowledge/` (junto al flujo que los usa), con fuente.
- **Score determinista de hipótesis (añadido 2026-07-11, ver ADR-15):** función pura
  `hypothesisScore(criteriosCumplidos, severidadPsicométrica) → %` con fórmula fija,
  reproducible y testeada. Es el ÚNICO porcentaje que ve el usuario; la IA (PSI-22)
  nunca genera números, solo etiquetas cualitativas.
- **Panel "Hipótesis activas" (añadido 2026-07-11):** en la ficha/asistente, cada
  hipótesis con su % determinista, criterios cumplidos/pendientes y banderas rojas
  activas. Funciona sin IA; PSI-22 lo enriquece por encima si hay consentimiento.
- **Gate de cierre de diagnóstico (añadido 2026-07-11):** con bandera roja activa o
  ambigüedad (≥2 hipótesis sobre umbral), registrar el diagnóstico exige un paso de
  confirmación explícita con checklist ("revisa X antes de cerrar"). Al ser app de
  usuario único no hay rol supervisor: el gate es reflexivo, no bloqueante por rol,
  y queda en `audit_logs` (qué avisos había y que se confirmó pese a ellos).

**Aceptación:** con un PHQ-9=18 registrado, el flujo de depresión recomienda el paso
correcto según la guía citada; con ítem 9 = 2 el banner de riesgo aparece aunque el
total sea bajo y sin consentimiento IA; el recorrido queda auditado y reproducible.
El panel muestra "3 de 5 criterios" y un % idéntico en cada ejecución con los mismos
datos (test); registrar un diagnóstico con bandera activa pasa por el gate y se audita.

## ✅ PSI-22 — Agente IA supervisor clínico senior (hipótesis, formulación y plan) · Esfuerzo: M-L · HECHO (2026-07-15)

Implementado: `src/utils/clinicalNotes.ts` + endpoint `/api/gemini/supervise-note`.
Hipótesis clínicas, instrumentos sugeridos, alertas clínicas.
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

## ✅ PSI-23 — Recomendador de intervención basada en evidencia + tareas entre sesiones · Esfuerzo: M · HECHO (2026-07-15)

Implementado en `src/utils/interventions.ts` + `src/utils/decisionFlows.ts`.
Recomendaciones basadas en evidencia + tareas entre sesiones pre-cargadas en fichas.
- Nuevo `src/utils/interventions.ts`: catálogo local de tratamientos con apoyo empírico
  por diagnóstico CIE-11, **generado desde `knowledge/protocolos/*.md`** (adultos
  ansiedad/depresión, infanto-juvenil, pareja: 1ª línea, evidencia [Div.12/NICE/GPC-SNS],
  estructura, errores típicos), con nivel de evidencia y fuente. Editable vía `knowledge/`.
- Incluir la tabla "proceso de mantenimiento → técnica indicada" de
  `knowledge/03-seleccion-tratamiento.md`: al pedir técnicas, se justifican por el
  proceso que atacan, no como lista suelta.
- Banco de **tareas entre sesiones** asociado a cada intervención (registro de
  pensamientos, exposición gradual, higiene del sueño…) → al asignar una, se crea como
  objetivo/tarea en `TreatmentObjective` y queda disponible para el portal (PSI-26).
- En la ficha: al registrar un diagnóstico, chip "Ver intervenciones con evidencia".

**Aceptación:** un diagnóstico de trastorno de pánico muestra las intervenciones del
catálogo con su fuente; asignar una tarea la crea en el plan del paciente.

## ✅ PSI-46 — Bucle de aprendizaje del sistema (feedback → curación → knowledge) · Esfuerzo: S-M · HECHO (2026-07-16)

SuggestionFeedback en types.ts. Feedback registrado desde InteractiveNoteWriter y
PatientDetailsPage. Panel de curación visible en ficha de paciente.
**Depende de: PSI-22. El sistema "aprende" editando `knowledge/` con revisión humana y
tests de regresión — nunca reentrenando el modelo ni editando salidas compiladas.**
- Carpeta `knowledge/` en el repo (fuente única, ver nota del bloque) + script
  `scripts/compile-knowledge.ts` (markdown → JSON de flujos, catálogo y system prompt).
- Nueva entidad `SuggestionFeedback` (tabla `suggestion_feedback`, patrón sync/RLS
  habitual): sugerencia mostrada, contexto minimizado (flujo, hash del prompt, versión de
  `knowledge/`), veredicto (👍/👎/aceptada/descartada), **motivo**, **corrección editada**
  (qué debería haber dicho) y **apunte libre** (experiencia propia, referencia nueva —
  marcado "pendiente de verificar evidencia" hasta curarlo). Estado de curación:
  `pending | accepted | rejected | needs_evidence`.
- **Vista de curación** (sección en Dashboard o vista propia): feedback pendiente
  agrupado por archivo de `knowledge/` afectado, con acciones marcar
  aceptado/rechazado/pendiente. La edición del markdown se hace en el repo (commit),
  no desde la UI; la vista enlaza archivo y muestra el diff sugerido por la corrección.
- **Regla de oro:** cada corrección aceptada genera ANTES del commit una **viñeta de
  test** en `src/utils/__tests__/knowledge-vignettes/` (entrada estructurada → aserción
  sobre la salida: regla de PSI-21 o contenido exigido/prohibido en el prompt/respaldo de
  PSI-22). El sistema no puede repetir un error ya corregido. `npm test` las ejecuta.
- Versionado visible: cada sugerencia registra con qué versión de `knowledge/` se generó
  (hash corto), para poder auditar "por qué dijo esto entonces".

**Aceptación:** descartar una sugerencia con corrección la deja en la cola; tras curarla,
existe su viñeta y pasa en `npm test`; la sugerencia registra la versión de `knowledge/`.

## ✅ PSI-47 — Supervisor formativo: el profesional también aprende · Esfuerzo: M · HECHO (2026-07-16)

Micro-resúmenes post-sesión en SessionModal. Metacognición y técnica sugerida
tras sesiones con asistencia IA.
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

## ✅ PSI-48 — Triaje híbrido: motivo de consulta → síntomas → precarga de flujos · Esfuerzo: S-M · HECHO (2026-07-14)
Diccionario síntomas (`knowledge/06-triaje-sintomas.md`) + compilador + motor local puro
(`src/utils/triage.ts`) + endpoint IA `/api/gemini/triage` + UI chips editables + wiring
en `DecisionFlowAssistant`. Completo: 48a (local) + 48b (IA con filtro anti-alucinación)
+ 48c (tipado FlowRun.triage). 208→209 tests verdes. Hallazgo MEDIA corregido antes de
integración. Hallazgos BAJA documentados. Pendiente: verificación manual en navegador.

---

# Bloque: UI y experiencia de uso (PSI-24)

## ✅ PSI-24 — Sistema de diseño y mejoras de UI · Esfuerzo: M · HECHO (2026-07-15)

Sistema de diseño completo: tokens CSS, modo oscuro, paleta de comandos Ctrl+K,
accesibilidad (ARIA, focus-visible, skip-links), modo compacto. CommandPalette.
- **Tokens de diseño**: unificar colores/espaciados/tipografía en variables Tailwind 4
  (`@theme`) — hoy hay estilos ad-hoc repetidos entre vistas.
- **Modo oscuro** completo (la app se usa en consulta con poca luz).
- **Paleta de comandos** (Ctrl+K): saltar a paciente, crear cita/nota/factura desde
  cualquier vista — la mejora de eficiencia percibida más barata.
- **Accesibilidad**: foco visible, navegación por teclado en tablas y agenda, contraste
  AA, `aria-*` en modales (hay muchos).
- **Densidad**: modo compacto para agenda y tablas (más filas visibles en consulta).
- Leer skill `frontend-design` antes de tocar la dirección visual.

**Aceptación:** dark mode sin zonas rotas; Ctrl+K abre y navega; auditoría de contraste
AA en las 6 vistas principales.

---

# Bloque: Portal del paciente (PSI-25 → PSI-26)

## ✅ PSI-25 — Portal mínimo del paciente (citas por token) · Esfuerzo: L · HECHO (2026-07-14)
**Formaliza el ítem del roadmap. Base para PSI-26 y las escalas tokenizadas.**
- Ruta pública `/p/:token` servida por Express, **fuera** del shell autenticado: tokens
  de un solo uso/caducidad corta, tabla `portal_tokens` (id, patientId, purpose, expiresAt,
  usedAt) sincronizada como el resto.
- v1: confirmar/cancelar/pedir cambio de cita desde el recordatorio (el link va en el
  email/WhatsApp de PSI-2). Cambio de estado → outbox → agenda del profesional + notificación.
- Sin login de paciente (el token ES la autorización); rate-limit en el endpoint; el
  portal solo ve lo mínimo (fecha/hora de SU cita, nunca notas ni diagnósticos).
- RGPD: página con aviso de privacidad del portal; acción del paciente auditada.

**Aceptación:** un recordatorio real incluye link; el paciente confirma sin login; la
agenda refleja el cambio; un token usado o caducado muestra error amable. ✅ Completado:
237 tests verdes, verificación local PASA; pendiente E2E manual con Supabase real.

## ✅ PSI-26 — Escalas auto-administrables + tareas en el portal · Esfuerzo: M-L · HECHO (2026-07-17)
**Depende de: PSI-17, PSI-25. Formaliza el ítem del roadmap (PHQ-9/GAD-7).**
- Ítems completos PHQ-9/GAD-7 en `src/utils/instruments.ts` (escala Likert + redFlagStepId para ítem 9).
- Util puro `src/utils/assessments.ts`: `getSelfAdministrableInstrument`, `validateAssessmentAnswers`, `scoreAssessment` con 13 tests.
- Columna additive `meta jsonb` en `portal_tokens` (mappers roundtrip). Materialización cliente idempotente en `sync.ts`.
- Endpoints autenticado `POST /api/portal/assessment` (crea token TTL 14 días), públicos `GET/POST /api/portal/assessment/:token` (claim atómico, validación-antes-de-claim, `evaluateRedFlags` server-side → notificación urgente `clinical_risk` si ítem 9 > 0).
- `PortalApp.tsx` router por purpose; `AppointmentView.tsx` extraído; `AssessmentView.tsx` (cuestionario móvil sin puntuación/severidad).
- Botón "Enviar escala" en `PatientEvaluationsTable` + `SendScaleLinkModal` (link copiable) + test integración.
- 264/264 tests verdes, `npm run lint`/`build` limpios. Hallazgo MEDIA corregido (PastEvaluation pendiente no huérfana). Hallazgos BAJA documentados.

**Aceptación:** ciclo completo: enviar PHQ-9 → responder desde móvil → resultado
estructurado en ficha con severidad; ítem 9 positivo genera notificación urgente. ✅ Completado.

---

# Bloque: Automatización de comunicaciones (PSI-27 → PSI-28)

## ✅ PSI-27 — Secuencias de mensajes automatizadas al paciente · Esfuerzo: M · HECHO (2026-07-19)

Motor de secuencias ya implementado en servidor (PSI-27, 2026-07-18). UI de gestión
completada 2026-07-19: `MessageSequencesManager.tsx` con master toggle, 3 secuencias
configurables (recordatorio 24h / reenganche no-show / recordatorio pago), canal
email/WhatsApp, editor de plantillas. Integrado en SettingsView tab "Mensajes".

## ✅ PSI-28 — Comunicación con profesionales asociados (derivación y alertas) · Esfuerzo: M · HECHO (2026-07-15)

LinkedContacts ampliado, informe de derivación PDF protegido, alertas de contacto
con profesionales asociados.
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

## ✅ PSI-29 — Briefing pre-sesión automático · Esfuerzo: S-M · HECHO (2026-07-13)
`src/utils/briefing.ts` + `SessionBriefing.tsx` + botón en `ProfessionalAgenda.tsx`.
15 tests nuevos (125/125 verdes). Pendiente: recorrido visual en navegador.

## ✅ PSI-30 — Notas asistidas: dictado → SOAP con IA · Esfuerzo: L · HECHO (2026-07-15)

Endpoint `POST /api/gemini/structure-note`. SOAP template local. Botón SOAP en
InteractiveNoteWriter con consent check server-side.
**Formaliza el ítem del roadmap. Requiere `aiProcessingConsent`; patrón PSI-22.**
- Dictado con Web Speech API (local) en `InteractiveNoteWriter`; el borrador de texto
  se estructura a SOAP vía `/api/gemini/structure-note` (consentimiento en servidor).
- El resultado SIEMPRE es borrador editable — nunca se guarda sin revisión del clínico.
- Alternativa sin IA: plantilla SOAP local con las secciones vacías (la app no depende
  de Gemini). El audio nunca se sube: solo el texto ya transcrito localmente.

**Aceptación:** dictar 2 min produce un borrador SOAP editable; sin consentimiento se
ofrece la plantilla local; nada se persiste sin confirmación.

## ✅ PSI-31 — Micro-herramientas de consulta · Esfuerzo: S-M · HECHO (2026-07-19)
- **Snippets** `/mse`, `/soep`, `/cie`, `/inter`, `/evol`, `/contra`, `/ape`, `/ahf` en
  notas clínicas con TipTap (`snippets.ts` + `snippetExtension.ts`).
- **Temporizador** de sesión con cuenta atrás SVG circular, presets 25/45/50/60 min,
  pausa/reiniciar, vibración al acabar. Integrado en SessionModal.
- **Duplicar factura** y cita recurrente semanal (ya hecho antes de esta sesión).
- **defaultSessionPrice** editable en Dashboard (ya hecho antes de esta sesión).
- **MicroTools.tsx** tab "Herramientas" en SettingsView: temporizador + snippets +
  facturas rápidas (marcar pagada con un clic sin salir).

---

# Bloque visionario: la app pionera (PSI-32 → PSI-39)

> **Tesis:** lo que convierte esto en pionero no es más IA, sino cerrar el bucle de la
> *measurement-based care*: medir resultados en cada caso, comparar con trayectorias
> esperadas, avisar cuando un tratamiento no funciona y devolver al profesional datos
> sobre su propia práctica. Casi ningún software clínico en español lo hace. Todo el
> bloque se apoya en PSI-17/18/25/26 — el orden ya sugerido sigue valiendo.

## ✅ PSI-32 — Trayectorias de respuesta esperada + alerta "not on track" · Esfuerzo: M-L · HECHO (2026-07-16)

`src/utils/trajectories.ts`. Curvas Lambert & Archer, percentiles p25/p50/p75 por
severidad. PsychometricChart con banda de trayectoria y marcadores de violación.
TrajectoryAlert en PatientDetailsPage.
**Depende de: PSI-17, PSI-18, PSI-26. La joya del bloque (modelo Lambert/OQ-Analyst).**
- `src/utils/trajectories.ts`: curvas de recuperación esperada por instrumento y
  severidad inicial (percentiles por nº de sesión, a partir de datos publicados —
  parametrizable, sin ML opaco).
- En la gráfica de PSI-18: banda de trayectoria esperada superpuesta a la real del
  paciente. Si la puntuación real queda por encima del percentil de alarma ≥2 mediciones
  → alerta **"no en trayectoria"** con sugerencias accionables: revisar formulación
  (PSI-36), consultar flujo (PSI-21), valorar derivación (PSI-28).
- Es la respuesta basada en evidencia a la pregunta clínica más difícil: *"¿está
  funcionando este tratamiento?"* — detectada semanas antes que el juicio clínico solo.

**Aceptación:** un paciente con PHQ-9 estancado en sesión 8 dispara la alerta con el
razonamiento visible (esperado vs. real); lógica pura con tests.

## ✅ PSI-33 — Predicción de abandono terapéutico (ML local y explicable) · Esfuerzo: M · HECHO (2026-07-16)

`src/utils/abandonmentRisk.ts`. Score 0-100 con factores: fase temprana, cancelaciones,
gaps >21d, no-shows, adherencia declining, facturas pendientes. AbandonmentRiskPanel
en PatientDetailsPage.
- Score de riesgo de abandono por paciente con modelo **transparente** (puntuación
  ponderada o regresión logística en TS puro, sin dependencias ni cajas negras):
  cancelaciones recientes, huecos entre sesiones, tendencia de adherencia, no-shows,
  impagos, fase temprana del tratamiento (sesiones 1-3 = máximo riesgo empírico).
- Cada score muestra SUS factores ("2 cancelaciones en 3 semanas, adherencia ↓") —
  explicable o no se enseña. Riesgo alto → tarea en el panel + sugerir secuencia de
  reenganche (PSI-27). 100% local, sin consentimiento extra (no sale del dispositivo).
- Fase 2 (opcional): recalibrar pesos con los datos históricos de la propia consulta.

**Aceptación:** el score aparece en ficha y panel con sus factores; test unitario de la
función de scoring; nunca se muestra un riesgo sin explicación.

## ✅ PSI-34 — EMA: Ecological Momentary Assessment · Esfuerzo: M-L · HECHO (2026-07-17)

`src/utils/ema.ts` + `src/portal/EmaView.tsx` + endpoints EMA. Check-in diario
(ánimo, sueño, ansiedad, nota libre), streak alerts, briefing EMA en SessionBriefing.
**Depende de: PSI-25. *Ecological Momentary Assessment* — el estándar de la investigación, casi inexistente en clínica.**
- El profesional activa un "diario" por paciente: check-in diario de 30 segundos vía
  link del portal (ánimo 1-10, sueño, ansiedad, campo libre opcional, ítems configurables).
- Gráfica de la semana en la ficha y en el briefing (PSI-29): lo que pasó ENTRE sesiones,
  no solo el recuerdo sesgado del "¿qué tal la semana?".
- Cruce con eventos: marcar citas, cambios de medicación o tareas (PSI-23) sobre la
  serie temporal. Racha de días malos configurable → aviso al profesional.
- Consentimiento específico (patrón ADR-6) y posibilidad de pausa por el paciente.

**Aceptación:** paciente registra desde el móvil sin login; la ficha muestra la serie;
3 días consecutivos bajo umbral generan aviso.

## 🟠 PSI-35 — Analítica de la propia práctica (práctica deliberada) · Esfuerzo: M · PENDIENTE
**Depende de: PSI-17, PSI-18. El espejo del terapeuta — nadie se lo enseña.**
- Vista "Mi práctica" (solo agregados, nunca casos identificables): tamaño del efecto
  pre/post por instrumento y diagnóstico, % de mejora fiable/recuperación (índice de
  cambio fiable de Jacobson-Truax en `utils/`), duración media de tratamiento, tasa de
  abandono, comparativa con benchmarks publicados.
- Filtros por periodo y diagnóstico; evolución anual ("¿mejoro como clínico?").
- Exportable como informe anónimo (supervisión, acreditación, memoria de actividad).

**Aceptación:** con ≥5 casos cerrados con pre/post, la vista calcula effect size e
índice Jacobson-Truax correctos (tests con datos conocidos de la literatura).

## 🟢 PSI-36 — Formulación de caso visual (red de síntomas) · Esfuerzo: L · PENDIENTE
- Editor de **mapa de formulación**: nodos (síntomas, mantenedores, estresores,
  fortalezas) y flechas causales/funcionales — análisis funcional visual, reutilizando
  la infraestructura del genograma (`GenogramWorkspace`).
- Plantillas por modelo (TCC: situación→pensamiento→emoción→conducta; conductual:
  antecedente→respuesta→consecuencia). Se guarda versionado: la formulación evoluciona.
- Insertable como imagen en informes; los nodos pueden enlazar a objetivos (PSI-23).

**Aceptación:** crear, versionar y comparar dos formulaciones del mismo paciente;
exportable a informe.

## 🟠 PSI-37 — Consentimientos informados firmados en el portal · Esfuerzo: M · PENDIENTE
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

## 🟢 PSI-38 — Portabilidad, interoperabilidad y contingencia digital · Esfuerzo: M · PENDIENTE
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

## 🟢 PSI-39 — Psicoeducación personalizada por diagnóstico · Esfuerzo: S-M · PENDIENTE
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

## ✅ PSI-40 — Facturación legal española por defecto · Esfuerzo: M · HECHO (2026-07-13)
**La base de todo el bloque. Hoy `Invoice` tiene `taxRate` genérico y se puede editar/borrar una factura emitida — ambas cosas son incorrectas en España.**
- **Exención de IVA sanitaria por defecto** (art. 20.Uno.3º LIVA): `taxRate = 0` con la
  mención legal obligatoria impresa en la factura ("Operación exenta de IVA…"). El IVA
  solo se activa manualmente para servicios NO sanitarios (formación, peritajes con
  matices) con aviso explicativo.
- **Numeración correlativa sin huecos por serie y año** (`2026-001, 2026-002…`),
  generada por la app, no editable a mano. Serie separada `R-2026-001` para rectificativas.
- **Inmutabilidad**: una factura emitida NO se edita ni se borra (coherente con ADR-5);
  para corregir se emite **rectificativa** (guiada: "¿qué quieres corregir?" → genera la
  rectificativa con referencia a la original y motivo).
- **Retención IRPF solo cuando toca**: al facturar a una empresa/profesional (mutua,
  EAP, clínica) la app pregunta y aplica el 15 % (o 7 % nuevos autónomos) con explicación;
  a particulares, nunca.
- Datos obligatorios validados (NIF emisor/receptor cuando aplica, fecha, concepto).

**Aceptación:** una factura nueva sale exenta con la mención legal y el número correlativo
correcto; corregir una emitida solo es posible vía rectificativa enlazada; los tests
cubren numeración sin huecos y series.

## 🔴 PSI-41 — Cumplimiento Verifactu (RD 1007/2023) · Esfuerzo: L · PENDIENTE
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

## ✅ PSI-42 — Panel financiero "sin jerga" · Esfuerzo: M · HECHO (2026-07-13)

`src/components/FinanceDashboard.tsx`. Métricas (facturado/cobrado/pendiente/vencido),
reserva IRPF configurable, calendario fiscal con cuenta atrás, desglose gastos,
banner deadline. FinanceUtils en `src/utils/finance.ts`.
**El corazón de la intuitividad: traducir la fiscalidad a decisiones simples.**
- Vista "Mis finanzas" en lenguaje llano: **qué he facturado / qué he cobrado / qué me
  deben** este mes y trimestre; **"reserva para impuestos"** (estimación de IRPF sobre
  el beneficio, % configurable con default prudente ~20 %).
- **Calendario fiscal del autónomo sanitario** con avisos como tareas del panel:
  trimestres del modelo 130 (1-20 abril/julio/octubre, 1-30 enero), renta anual, y 347
  solo si algún cliente supera 3.005,06 € (la app lo detecta y avisa).
- Cada concepto con tooltip "¿qué es esto?" en una frase + qué debe hacer el usuario
  ("esto lo presenta tu gestor; tú solo guarda las facturas").
- Sin datos suficientes → estados vacíos pedagógicos, nunca un dashboard en blanco.

**Aceptación:** un usuario sin conocimientos sabe, en una pantalla, cuánto apartar para
impuestos y qué fecha fiscal es la próxima; el aviso del 347 salta con datos de prueba.

## ✅ PSI-43 — Gastos deducibles + libro de ingresos y gastos · Esfuerzo: M · HECHO (2026-07-13)

Expense/ExpenseCategory en types. `src/utils/expenses.ts` + ExpensesManager.
CRUD gastos con adjunto, filtro por fecha/categoría, export Excel libro AEAT.
- Entidad `Expense` (Receta 1 del manual): fecha, concepto, categoría, importe, foto/PDF
  del justificante (adjunto local + sync).
- **Categorías precargadas del psicólogo autónomo**: alquiler de consulta, cuota de
  colegiación, seguro RC, formación/supervisión, cuota de autónomos, software, material —
  con nota sobre deducibilidad típica ("consúltalo con tu gestor" donde haya matices).
- **Libro registro de ingresos y gastos** exportable en el formato Excel orientativo de
  la AEAT — lo que el gestor pide cada trimestre.
- El beneficio (ingresos − gastos) alimenta la "reserva para impuestos" de PSI-42.

**Aceptación:** registrar un gasto con foto en <30 s; el libro exportado cuadra con
facturas y gastos del periodo (test de agregación).

## ✅ PSI-44 — Paquete trimestral para la gestoría · Esfuerzo: S-M · HECHO (2026-07-13)

`src/utils/quarterlyPackage.ts` + QuarterlyPackageManager. Excel con 4 hojas
(Resumen/Facturas/Gastos/Sesiones), PDF por factura, ZIP descargable.
**Depende de: PSI-40, PSI-43. La función que más tiempo real ahorra cada trimestre.**
- Botón "Cierre del trimestre": genera un ZIP con todas las facturas emitidas (PDF),
  el libro de ingresos/gastos (Excel/CSV) y un resumen (totales, pendientes de cobro,
  clientes cercanos al umbral del 347).
- Envío directo por email al gestor (campo `gestorEmail` en ajustes) o descarga.
  Este paquete va **sin datos clínicos** — solo nombre/NIF de facturación (minimización
  RGPD); NO se protege con la contraseña del paciente (ADR-7 no aplica: el destinatario
  es el gestor). Protección decidida en **ADR-14**: contraseña del profesional (setting)
  aplicada al Excel del libro; el ZIP no se cifra.
- Checklist de cierre: facturas sin cobrar, huecos de numeración (no debería haber),
  gastos sin justificante.

**Aceptación:** un clic produce el ZIP completo del trimestre; el checklist detecta una
factura impagada y un gasto sin justificante en datos de prueba.

## ✅ PSI-45 — Cobros sin fricción: bonos, anticipos y recordatorios de pago · Esfuerzo: M · HECHO (2026-07-13)

SessionPack en types, `src/utils/sessionPacks.ts`. Bonos de sesiones, deducción
automática al completar cita, reminder de pago (PSI-27). FinanceDashboard con
panel de vencimientos.
- **Bonos de sesiones** (pack 5/10 con descuento, práctica habitual): se factura el bono
  al comprarlo y cada cita completada descuenta una sesión (contador visible en ficha y
  briefing PSI-29); la facturación automática (PSI-14) detecta bono activo y no duplica.
- **Recordatorio de impago amable y escalonado** (a los 7/21 días, plantilla editable,
  vía PSI-27 con su consentimiento) — cobrar sin incomodidad de perseguir.
- Registro de método de cobro (efectivo, Bizum, transferencia, tarjeta) con referencia;
  marcar pagado desde la propia agenda al completar la cita.
- (Opcional, fase 2) Link de pago en el recordatorio de cita vía proveedor externo —
  patrón Receta 6, degrada a `simulated` sin claves.

**Aceptación:** comprar un bono de 5 y completar 2 citas deja saldo 3 sin facturas
duplicadas (test de idempotencia con billing.ts); el recordatorio de impago se envía
una sola vez por escalón.

---

# Bloque: Automatización operativa y resiliencia (PSI-49 → PSI-56, añadido 2026-07-15)

> Origen: revisión de huecos de automatización no cubiertos por los bloques anteriores.
> Hilo conductor: reutilizar la infraestructura ya integrada (`portal_tokens` de PSI-25,
> scheduler `runReminderSweep`, triaje PSI-48) para eliminar trabajo manual restante y
> cubrir riesgos operativos (backup, migración, RGPD documental).

## ✅ PSI-49 — Lista de espera con auto-relleno de huecos · Esfuerzo: M · HECHO (2026-07-19)

Motor + UI completados 2026-07-19: `WaitlistEntry` en types, CRUD en localDB,
`runWaitlistSweep()` en servidor (barre citas canceladas futuras, match por preferencias,
oferta WhatsApp 4h), endpoints `waitlist_offer` GET/POST, `WaitlistManager.tsx`
integrado en ProfessionalAgenda como pestaña "Espera", tabla `waitlist` en schema SQL.

## 🟠 PSI-50 — Onboarding digital del paciente nuevo (intake) · Esfuerzo: M · PENDIENTE
**Depende de: PSI-25. Complementa PSI-37 (consentimientos firmados) y alimenta el
triaje de PSI-48.**
- Al crear un paciente nuevo (o su primera cita), botón "Enviar formulario de admisión":
  token purpose `intake` → el paciente completa desde el móvil datos personales (teléfono,
  DNI, fecha de nacimiento), consentimiento de notificaciones y **motivo de consulta**
  en texto libre.
- El motivo de consulta se pasa por el motor de triaje local de PSI-48
  (`src/utils/triage.ts`) → el profesional llega a la primera sesión con los chips de
  síntomas y flujos sugeridos **ya precargados** en la ficha.
- Los datos entran como **propuesta de cambios** (diff visible) que el profesional
  revisa y acepta — nunca sobrescriben la ficha en silencio. Acción auditada.
- El portal solo pide lo mínimo (minimización RGPD); aviso de privacidad reutilizado
  de PSI-25.

**Aceptación:** ciclo completo crear paciente → enviar intake → responder desde móvil →
revisar diff → aceptar; el motivo de consulta produce chips de triaje en la ficha; un
token usado/caducado muestra error amable.

## ✅ PSI-51 — Gestión automática de no-shows · Esfuerzo: S-M · HECHO (2026-07-13)

`src/utils/attendance.ts`. `markNoShowAppointments` llamado en runDailyHousekeeping.
Estadísticas de asistencia por paciente (completed/no-shows/canceled/rate/level).
**Complementa PSI-27 (que ya cubre el mensaje post no-show) con la detección y la
métrica. Señal de entrada para PSI-33 (predicción de abandono).**
- Scheduler: cita `scheduled` cuya hora ya pasó + margen configurable (p. ej. 2 h) sin
  completar/cancelar → nuevo estado `no_show` (enum de `Appointment`, migración
  idempotente en `schema.sql`) marcado automáticamente. Idempotente; reversible a mano
  desde la agenda ("en realidad vino").
- **Tasa de asistencia por paciente** (asistidas / totales, no-shows y cancelaciones
  tardías) calculada en `src/utils/` (pura, con tests) y visible en ficha y briefing
  (PSI-29).
- El no-show dispara la secuencia de reenganche de PSI-27 si está activa (una sola vez).

**Aceptación:** una cita pasada sin completar queda `no_show` tras el margen; la tasa
del paciente se actualiza; revertir a `completed` recalcula; test del cálculo puro.

## ✅ PSI-52 — Feed iCal de la agenda (suscripción de solo lectura) · Esfuerzo: S-M · HECHO (2026-07-13)

Endpoint `GET /api/ics/:secret`. IcalFeedSettings en Dashboard y SettingsView.
URL de suscripción copiable, instrucciones para Google/Apple/Outlook.
**Evita la doble agenda (Google Calendar/Apple/Outlook) sin exponer PII.**
- Endpoint `GET /ics/:secret` en Express que sirve la agenda como calendario iCal
  (RFC 5545): eventos con hora/duración y título **sin datos identificativos**
  ("Cita 10:00", nunca el nombre del paciente) — el detalle se consulta en la app.
- `secret` largo generado en ajustes, revocable/regenerable en un clic (invalida el
  feed anterior). Sin secret configurado, el endpoint no existe.
- La suscripción es pull del proveedor de calendario (sin OAuth, sin escritura, sin
  dependencias nuevas).

**Aceptación:** suscribirse desde Google Calendar muestra las citas sin nombres;
regenerar el secret invalida la URL anterior (401); test del generador iCal puro.

## ✅ PSI-53 — Backup local automático cifrado · Esfuerzo: S-M · HECHO (2026-07-13)

`src/utils/backup.ts`. Backup cifrado AES-GCM con clave derivada de masterKey.
BackupReminder.tsx con banner semanal, descarga en ZIP.
**Cubre el riesgo real hoy (localStorage + Supabase, sin tercera copia) con mucho menos
coste que la parte de contingencia de PSI-38, a la que sirve de base.**
- "Copia de seguridad" en ajustes: exporta TODA la `localDB` (incluidas notas, que ya
  están cifradas) a un único fichero cifrado con AES-GCM (`src/utils/crypto.ts`) usando
  la clave maestra — nunca sale en claro (invariante RGPD).
- **Recordatorio automático**: si han pasado > N días (configurable, default 7) desde el
  último backup, tarea en el panel "Haz una copia de seguridad" (patrón del panel de
  tareas de `App.tsx`). Fecha del último backup persistida en settings.
- **Restauración verificable**: importar el fichero (pidiendo la clave con la que se
  cifró) restaura el estado completo; ida y vuelta testeada.

**Aceptación:** export→borrar caché→import = estado idéntico (test round-trip); el
fichero es ilegible sin clave; el recordatorio aparece a los N días y desaparece tras
el backup.

## ✅ PSI-54 — Importador de pacientes desde CSV/Excel · Esfuerzo: S-M · HECHO (2026-07-13)

`src/utils/patientImport.ts`. Parseo robusto CSV, mapeo automático de columnas,
validación (email, DNI/NIE, fecha), detección de duplicados, preview con errores.
ImportPatientsManager con flujo 4 pasos.
**Coste único que elimina horas de picar datos al migrar desde hoja de cálculo u otro
software.**
- Vista "Importar pacientes" en ajustes: subir CSV/Excel (parseo con `xlsx-populate` ya
  presente), **mapeo de columnas asistido** (nombre, email, teléfono, DNI, fecha de
  nacimiento…) con autodetección por cabecera.
- **Previsualización + validación antes de escribir**: filas con error (DNI inválido,
  fecha mal formada, duplicado por DNI/email contra `localDB`) marcadas y excluibles;
  nada se guarda hasta confirmar. Import auditado (`pacientes_importados`, N filas).
- Todo local (el fichero nunca sale del navegador); los creados entran por `localDB` +
  outbox como cualquier alta (sync normal).

**Aceptación:** un CSV de 20 filas con 2 erróneas importa 18 y explica las 2; re-importar
el mismo fichero no duplica (detección por DNI/email); test del parser/validador puro.

## ✅ PSI-55 — Panel RGPD operativo: RAT + registro de brechas · Esfuerzo: S-M · HECHO (2026-07-13)

`src/components/RgpdPanelManager.tsx`. RAT con actividades reales, export PDF,
registro de brechas art. 33 con checklist AEPD.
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

## ✅ PSI-56 — Deudas del checklist: solapamientos en backend + logs sin PII · Esfuerzo: S · HECHO (2026-07-18)
**Dos casillas abiertas del checklist de seguridad de CLAUDE.md. Sin funcionalidad
nueva: endurecimiento.**
- **Validación de solapamientos en servidor**: la validación actual es solo frontend
  (`scheduling.ts`); añadir verificación al persistir citas en el flujo de sync/endpoints
  (reutilizando la misma función pura) para que un cliente defectuoso o una escritura
  concurrente no cuele dos citas activas en el mismo tramo.
- **Auditoría de logs sin datos clínicos**: revisar `server.ts` y todos los `console.*`
  del backend y frontend; garantizar que notas, motivos de consulta y PII no salen en
  claro en logs ni mensajes de error (invariante del bloque de agentes). Añadir helper
  de log que trunca/redacta y test-lint (grep en CI o test) que falle si un endpoint
  loguea cuerpos de request de rutas sensibles.

**Aceptación:** un intento de crear cita solapada vía API es rechazado con
`{ error, code }`; el test/grep de logs pasa y falla si se introduce un `console.log`
de un cuerpo sensible; casillas del checklist marcadas.

---

# Bloque: Proceso diagnóstico unificado (PSI-57, añadido 2026-07-18)

## ✅ PSI-57 — Subapartado "Evaluación" en la ficha: recorrido diagnóstico guiado · Esfuerzo: L · HECHO (2026-07-18)
**Petición directa del usuario (implementación directa, sin fábrica). Compone PSI-21/PSI-48
y añade lo que faltaba para un proceso diagnóstico completo con máxima fiabilidad.**
- Nueva sub-pestaña **"Evaluación"** en `PatientDetailsPage` con `EvaluationHub`
  (`src/features/evaluaciones/`): timeline del proceso (entrevista → notas → pruebas →
  diferencial → diagnóstico) + las 5 secciones.
- **Entrevista inicial estructurada** (anamnesis): plantilla compilada desde
  `knowledge/07-entrevista-inicial.md` (13 ítems, cribado de riesgo obligatorio con
  aviso determinista `alertOnYes`), respuestas en `patients.initial_interview` (jsonb,
  migración idempotente). Evidencia: measurement-based care (Fortney 2017,
  doi:10.1176/appi.ps.201500439).
- **Diferencial real**: flujos depresión/ansiedad ampliados a multi-hipótesis
  (tr_adaptativo 6B43 + comorbilidad cruzada GAD-7↔PHQ-9); hipótesis con `instrument`
  y `cie11Code` (validados en compilación, ADR-10). **Score v2** (ADR-18): fórmula
  intacta, severidad del instrumento declarado por cada hipótesis.
- **Panel de hipótesis a nivel paciente**: `aggregateHypotheses()` pura (nunca
  recalcula scores; muestra `scoreVersion`/`knowledgeVersion` e historial).
- **Cierre conectado**: gate reflexivo (PSI-21d) → `DiagnosisProposalModal` propone el
  CIE-11 de la hipótesis líder con pruebas administradas preseleccionadas; el clínico
  siempre confirma; auditado (`diagnostico_registrado_desde_evaluacion`).

**Aceptación (verificada):** 283 tests verdes (regresión v1→v2, agregación, sugerencia,
derivación del proceso, mappers round-trip); `compile:knowledge` falla ante source
inexistente (prueba negativa); lint y build limpios. Pendiente: recorrido manual E2E
en navegador.

---

## Sugerencia de orden de implementación (nuevos bloques)
1. **PSI-29** (briefing, barato y de valor inmediato) → 2. **PSI-24** (UI base + Ctrl+K)
   → 3. **PSI-21** (flujos deterministas + banderas rojas + tracker de criterios, score
   y gate; requiere PSI-17 del bloque anterior) → 3b. **PSI-48** (triaje híbrido; su
   parte local no necesita IA y multiplica el valor de PSI-21)
   → 4. **PSI-25 → PSI-26** (portal + escalas) → 5. **PSI-27 → PSI-28** (automatizaciones)
   → 6. **PSI-22 (fases A→B) → PSI-23 → PSI-46** (supervisor + catálogo + bucle de
   aprendizaje; PSI-46 poco después de PSI-22 para no perder el feedback de las primeras
   semanas de uso) → 7. **PSI-47** (formativo, cuando haya feedback acumulado)
   → 8. **PSI-30 → PSI-31**. La fase C de PSI-22 (supervisión de sesión) solo tras su ADR.

Del bloque visionario, cuando el anterior esté maduro: **PSI-32** (trayectorias) y
**PSI-35** (analítica de práctica) son las que definen la app como pionera; **PSI-37**
(consentimientos firmados) y **PSI-33** (abandono) dan valor inmediato con poco riesgo.

**Bloque financiero: PSI-40 y PSI-41 son de cumplimiento legal, no opcionales** —
priorizarlos por delante de cualquier feature nueva si se emiten facturas reales con la
app. Después PSI-42 → PSI-43 → PSI-44 (el ciclo trimestral completo) y PSI-45 al final.

---

## Notas de verificación pendientes
- **PSI-2**: configurar Resend/Twilio reales y confirmar entrega de un recordatorio (con consentimiento) y bloqueo (sin consentimiento).
- Probar en navegador real una exportación de **Excel protegido** (`xlsx-populate/browser`) y confirmar que Excel pide la contraseña y abre.
- Tras aprovisionar Supabase: ejecutar `supabase/schema.sql` (incluye columnas `ai_processing_consent*`), crear usuario, y probar un ciclo completo de sync incluyendo **borrado en otro dispositivo** (PSI-5) y **login/logout** (PSI-3).
