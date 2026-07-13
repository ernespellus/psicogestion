# Playbook de implementación de tickets — PsicoGestión

> **Para quién:** cualquier modelo de IA (Opus, Sonnet…) o desarrollador que vaya a
> implementar un ticket de `TICKETS.md` sin el contexto profundo del proyecto.
> Los tickets dicen *qué* y *por qué*; este documento dice ***exactamente cómo***:
> archivos en orden, código de referencia a imitar (`archivo:línea`), trampas conocidas
> y cómo verificar. Si un plan de aquí contradice el código real, manda el código —
> y se actualiza este documento.

---

## 0. Protocolo de ejecución (OBLIGATORIO para cada ticket)

> Diseñado para que cualquier modelo ejecutor (Sonnet incluido) produzca el mismo
> resultado que uno más capaz. La idea: las decisiones de diseño ya están tomadas
> (`docs/DECISIONES.md` — los tickets NO contienen decisiones abiertas; si encuentras
> una, es un bug del playbook), los tests se escriben antes que el código, cada capa
> se verifica antes de abrir la siguiente y nada se da por hecho sin evidencia pegada.

### Regla previa: una conversación = un ticket (o sub-entrega)

Contexto limpio por ticket. No encadenar PSI-17+18+19 en la misma sesión: la calidad
cae con el contexto largo. Los tickets de esfuerzo **L nunca se hacen en una pasada**:
su plan define sub-entregas (a, b, c…) y cada una recorre las fases 2–4 completas.

### Prompt recomendado para lanzar un ticket con una IA

```text
Implementa el ticket PSI-NN de TICKETS.md siguiendo AL PIE DE LA LETRA el protocolo
§0 de docs/PLAYBOOK-TICKETS.md (4 fases, en orden, sin saltarte checkpoints).
Empieza por la FASE 1 en modo plan y espera mi aprobación antes de tocar código.
```

### FASE 1 — Plan (prohibido tocar código)

1. Leer, en este orden: `CLAUDE.md` completo · `docs/ARQUITECTURA.md` §6 (memorizar
   los invariantes) · `docs/DECISIONES.md` (los ADR condicionan el diseño; hay una
   sección de decisiones pendientes del usuario — si el ticket depende de una, parar) ·
   el plan del PSI-NN aquí · el ticket en `TICKETS.md` (criterios de aceptación =
   definición de hecho).
2. **Abrir y leer COMPLETO cada archivo gemelo** que señala el plan. Citar la línea no
   basta: hay que ver la estructura real que se va a imitar.
3. Verificar cada referencia `archivo:línea` del plan contra el código real. Si alguna
   no coincide → **parar y reportarlo**; no improvisar un equivalente.
4. Si el ticket implica una decisión de diseño no resuelta en `DECISIONES.md` ni en su
   plan → **parar y preguntar**. Prohibido decidir en caliente.
5. Escribir el plan propio: archivos a tocar en orden, firmas de las funciones nuevas,
   tests de aceptación que se escribirán primero (FASE 2), sub-entregas si es L.
   **Presentarlo y esperar aprobación antes de continuar.**

### FASE 2 — Tests de aceptación primero

1. Traducir cada criterio de aceptación con lógica testeable a tests Vitest ANTES de
   implementar nada. Ejecutarlos y **confirmar que fallan** (si pasan sin implementar,
   no prueban nada).
2. Los criterios puramente de UI (no testeables en unitario) se anotan como checklist
   de verificación manual para la FASE 4 — no se pierden, se difieren.

### FASE 3 — Implementación por capas con checkpoint

1. **Orden fijo:** `types.ts` → `supabase/schema.sql` → `mappers.ts` → `localDB.ts` →
   `sync.ts` → `src/utils/` → UI. Nunca empezar por la UI.
2. **Checkpoint por capa:** al cerrar cada una, `npm run lint` limpio antes de abrir
   la siguiente. No acumular errores "para el final".
3. **Copiar, no crear.** Cada pieza nueva tiene un gemelo en el código; el plan del
   ticket dice cuál. Imitar su estructura, nombres y estilo exactos.
4. **Lógica de negocio = función pura en `src/utils/` + test Vitest en el mismo
   directorio** (`nombre.test.ts`). El componente React solo llama y pinta.
5. **Prohibido:** borrar datos de paciente; loguear contenido de notas o PII;
   `fetch` directo a Supabase desde componentes; claves con prefijo `VITE_` que no
   sean URL/anon key; IDs autogenerados por la BD; editar una factura emitida;
   tocar archivos fuera del plan aprobado sin justificarlo ANTES de tocarlos.

### FASE 4 — Evidencia (definición de hecho)

1. `npm run lint` limpio + `npx vitest run` verde — **pegar la salida real**, no
   resumirla.
2. Por cada criterio de aceptación del ticket: su evidencia concreta al lado (nombre
   del test que lo cubre y su resultado, o pasos manuales ejecutados y lo observado).
   **Prohibido marcar un criterio como cumplido sin evidencia pegada.**
3. Probar en modo local puro (sin Supabase configurado): la app funciona igual.
4. Listar archivos tocados. Si algo quedó fuera del plan o a medias, decirlo
   explícitamente — un "hecho al 90 %" reportado vale más que un "✅ todo listo" falso.

### Cierre (tras la FASE 4, por el revisor)

- Pasada de `/code-review` (o revisión con un modelo más capaz) sobre el diff, buscando
  el fallo típico: lógica duplicada que ya existía en `utils/`, o negocio dentro de un
  `.tsx`.
- Si el ticket cambió algo de lo que este playbook o `TICKETS.md` afirman, actualizarlos
  en el mismo cambio.

---

## 1. Patrones canónicos (el código a copiar, con dirección exacta)

### P1 — Entidad nueva sincronizada (usar `Invoice` como gemelo)
| Paso | Dónde | Qué copiar |
|---|---|---|
| 1. Tipo | `src/types.ts:184` (`Invoice`) | Interfaz camelCase, `id: string`, `patientId` si aplica |
| 2. Tabla | `supabase/schema.sql` (tabla `invoices`) | `id text primary key`, `owner_id uuid not null default auth.uid()`, `updated_at timestamptz`, política RLS calcada |
| 3. Mappers | `src/lib/mappers.ts:137` (`invoiceToRow`) y `:154` (`rowToInvoice`) | Par toRow/rowTo + caso en `mappers.test.ts` |
| 4. Caché | `src/utils/localDB.ts:634` (`getInvoices`) y `:638` (`saveInvoice`) | get + save con upsert por id, `updatedAt`, y `this.enqueue("tabla", "upsert", id)` (enqueue está en `localDB.ts:372`) |
| 5. Push | `src/lib/sync.ts:35` (`buildRow`) | Añadir `case "tabla"` al switch |
| 6. Pull | `src/lib/sync.ts:150` (`pullTable("patients", …)`) | Añadir línea `pullTable("tabla", rowToX, x => localDB.saveX(x))` |
| 7. Borrados | `src/lib/sync.ts:172` (lista de tablas con `del`) | Solo si la entidad admite delete (casi ninguna: ADR-5) |

**Prueba de fuego:** crear en modo avión → reconectar → aparece en Supabase; y al revés.

### P2 — Endpoint de backend (gemelo: `/api/gemini/generate-report`, `server.ts:63`)
`app.post("/api/...", requireAuth, handler)`. Errores `{ error, code }` con status
correcto. Si envía datos de paciente a un tercero → validar consentimiento EN el
servidor (buscar `NO_AI_CONSENT` en `server.ts` para ver el patrón). Sin claves
configuradas → responder estado `simulated`, nunca romper. Consumir desde el frontend
solo vía `src/lib/api.ts`.

### P3 — Vista/pestaña nueva (gemelo: cualquier `activeTab` en `App.tsx`)
Estado de navegación: `App.tsx:46` (`activeTab`). Import lazy: `App.tsx:33`
(`const DashboardView = lazy(...)`). Render condicional: `App.tsx:414`
(`{activeTab === "dashboard" && …}`). Añadir el ítem al array del menú lateral
(buscar dónde se definen los items con `item.id`).

### P4 — Trabajo programado en server (gemelo: `runReminderSweep` en `server.ts`)
Idempotente (marca en BD lo procesado, ej. `reminder_sent`), respeta consentimientos,
`setInterval` + ejecución al arrancar, estado SIEMPRE en BD (ADR-2).

### P5 — Notificación/alerta al profesional (gemelo: `checkClinicalDecline`, `localDB.ts:556`)
Función que evalúa una condición al guardar y crea `SystemNotification` vía
`localDB.saveNotification` (`localDB.ts:710`). La lógica de la condición: función pura
en `utils/` con test.

### P6 — Export protegido (gemelo: `src/utils/protectedExport.ts`)
Todo PDF/Excel con datos de paciente pasa por aquí (contraseña DNI+iniciales, ADR-7).
Excepción documentada: paquete de gestoría (PSI-44), que no lleva datos clínicos.

---

## 2. Planes ejecutables por ticket

> Formato: **Archivos** (en orden) · **Pasos** · **Trampas** · **Verificar**.
> Los tickets 🔴/🟠 cercanos llevan plan completo; los visionarios (PSI-32+) llevan
> plan de arranque y se re-planifican con el protocolo §0 al llegar a ellos.

### PSI-10 — Dividir componentes gigantes
- **Archivos:** `src/components/PatientDetailsPage.tsx` (2527 líneas), `ProfessionalAgenda.tsx` (1345), `ReportGenerator.tsx` (1255).
- **Pasos:** seguir el patrón ya empezado: subcarpetas `patient-details/` y `report-generator/` existen con extracciones previas — continuar extrayendo bloques JSX autocontenidos a componentes con props explícitas. Sin cambiar comportamiento: refactor puro.
- **Trampas:** no extraer lógica de negocio a los subcomponentes (va a `utils/`); mantener los nombres de props descriptivos; un componente extraído por commit.
- **Verificar:** `npm run lint` + la vista se comporta idéntica (recorrer manualmente ficha completa).

### PSI-17 — Catálogo de instrumentos + resultados estructurados · ✅ HECHO
> **Nota (2026-07-11, al ejecutar PSI-18):** este plan seguía marcado como pendiente
> aquí y en `TICKETS.md`, pero el código YA cumplía todos los criterios de aceptación
> (verificado archivo por archivo antes de tocar nada, según §0 FASE 1 paso 3). Estado
> corregido en ambos documentos. Si vuelve a pasar, es señal de que el cierre de un
> ticket no actualizó esta tabla — añadirlo al checklist de FASE 4.

- **Archivos (orden):** 1) `src/utils/instruments.ts` (nuevo) + `instruments.test.ts` · 2) `src/types.ts` (`PastEvaluation`, línea 6) · 3) `src/components/EvaluationWizard.tsx` · 4) `src/components/PatientDetailsPage.tsx` · 5) `src/utils/patientDossier.ts:66,212`.
- **Pasos:**
  1. Crear el catálogo: `export interface Instrument { acronym, name, maxScore, cutoffs: { min, max, severity }[] }` + `export function scoreToSeverity(instrument, rawScore)` (pura, con test). Incluir BDI-II, BAI, PHQ-9, GAD-7, STAI, SCL-90-R, LSAS, MBI con puntos de corte publicados.
  2. Eliminar los DOS `COMMON_TESTS` divergentes (`EvaluationWizard.tsx:12` y `PatientDetailsPage.tsx:174`) e importar del catálogo único.
  3. Extender `PastEvaluation` con `results?: { instrument: string; rawScore: number; maxScore?: number; severity?: string; percentile?: number }[]` — opcional para retrocompatibilidad; los campos texto `tests`/`scores` NO se eliminan.
  4. Wizard paso 3: filas instrumento+puntuación; al escribir la puntuación, mostrar severidad calculada con `scoreToSeverity`.
  5. Reescribir `getPatientPassedInstrumentDetails` (`PatientDetailsPage.tsx:152`): primero leer `results[].instrument`; fallback al parseo de texto antiguo para evaluaciones históricas.
- **Trampas:** `past_evaluations` es jsonb → **no hay migración SQL ni cambio en mappers** (viaja dentro del jsonb). No romper evaluaciones antiguas sin `results`.
- **Verificar:** tests de `scoreToSeverity` con valores frontera de cada cutoff; una evaluación antigua (solo texto) se sigue mostrando; el dossier incluye los resultados.

### PSI-18 — Gráfica psicométrica + alerta de deterioro · ✅ HECHO (2026-07-11)
- **Archivos:** 1) `src/utils/evaluations.ts` (+test) · 2) `src/components/patient-details/PsychometricChart.tsx` · 3) `PatientDetailsPage.tsx` (`handleSaveEvaluation` + render de la gráfica).
- **Correcciones al plan original:**
  - No existía ninguna gráfica de `evolutionScore` que sirviera de gemelo (solo barras
    agregadas en `DashboardView.tsx`) — se construyó el SVG desde cero con la skill `dataviz`.
  - El gemelo de alerta `checkClinicalDecline` (`localDB.ts:565`) no encola el cambio
    (`this.set` directo, sin `enqueue`) — no sincroniza con Supabase. La alerta nueva
    usa `localDB.saveNotification()` en su lugar, que sí encola.
  - Las evaluaciones se guardan vía `handleSaveEvaluation` en `PatientDetailsPage.tsx`
    (no hay método dedicado en `localDB` como `saveSessionNote`) — el hook de detección
    vive ahí, no en `localDB.ts`.
  - **Bug bloqueante encontrado y corregido:** la rama "Add new" de `handleSaveEvaluation`
    no copiaba `evalData.results` al crear una evaluación — PSI-17 nunca persistía
    resultados en altas nuevas, solo en ediciones. Sin el fix, PSI-18 no podía tener datos.
- **Verificar:** hecho — `detectPsychometricDecline` cubre sube/baja/igual/frontera;
  91 tests verdes; `tsc --noEmit` limpio. **Pendiente:** paso manual en navegador (sin
  herramienta de automatización disponible en este entorno) — confirmar visualmente.

### PSI-19 — Vencidas, re-test y aplicación rápida · ✅ HECHO (2026-07-11)
- **Archivos:** 1) `src/utils/evaluations.ts` (+test) · 2) `src/components/patient-details/PatientEvaluationsTable.tsx` · 3) `App.tsx` (panel de tareas, ~línea 98) · 4) `EvaluationWizard.tsx` · 5) **`PatientDetailsPage.tsx`** (corrección al plan original: renderiza la tabla y el wizard, así que el cableado `onMarkApplied` → `initialStep` pasa por él; solo props, sin lógica).
- **Pasos (como se implementó):** `isEvaluationOverdue(ev, todayISO)` + `sortPendingEvaluations(evs, todayISO)` + `buildRetestEvaluation(source, weeks)` puras; badge rojo "Vencida" en tabla y panel, vencidas primero por fecha. Botón "Marcar como aplicada" (filas pendientes) → wizard con `initialStep=3`, que fija estado "pasado" y fecha de hoy (misma regla que el botón "Pasado" del paso 2). Al TRANSICIONAR a "pasado" (alta aplicada o pendiente→pasado; re-guardar una ya aplicada no re-pregunta — hallazgo del code-review: evitaba re-tests duplicados y con fecha base antigua ya vencida), el wizard muestra el diálogo "¿Programar re-test?" (4/8/12 semanas, con la fecha resultante) antes de cerrar; elegir semanas → segundo `onSave` sin `id` (rama "Add new" de `handleSaveEvaluation`).
- **Trampas:** "hoy" siempre como parámetro de la función pura (testeable); el re-test copia instrumentos, NO resultados; `buildRetestEvaluation` opera en UTC sobre el `YYYY-MM-DD` para no desviarse por zona horaria.
- **Verificar:** hecho — 11 tests nuevos (vencida ayer/hoy/futura/pasado, orden con mezcla, +4/8/12 semanas cruzando mes y año, sin copiar resultados ni id); 102 tests verdes, `tsc --noEmit` limpio, `npm run build` OK. **Pendiente:** recorrido visual en navegador (sin herramienta de automatización en este entorno).

### PSI-20 — Placeholder `{{evaluaciones}}` en informes · ✅ HECHO (2026-07-12)
- **Implementación:** `summarizeEvaluationsByInstrument(patient)` + 
  `renderEvaluationsPlaceholder(patient)` (texto) + `renderEvaluationsPlaceholderHtml(patient)` 
  (tabla HTML) en `src/utils/evaluations.ts` con 8 tests (110 total verdes, `tsc --noEmit` limpio).
- **Integración:** placeholder registrado en `ReportGenerator.tsx:PLACEHOLDERS` y 
  `TipTapReportEditor.tsx:VARIABLES`, idéntico al patrón de `{{adherencia}}`/`{{notas_sesiones}}`.
- **Resultado:** tabla instrumento/fecha/puntuación/severidad + delta 1ª-última aplicación; 
  sin `results` estructurados → "Sin evaluaciones registradas" (nunca rompe).
- **Verificación:** 3/3 criterios aceptación PASA (automática); pendiente recorrido visual en navegador.

### PSI-21 — Motor de flujos de decisión clínica
- **Archivos:** 1) `src/utils/decisionFlows.ts` (tipos + motor + flujos iniciales, +test) · 2) componente asistente en `src/features/evaluaciones/` (estrena la estructura de ARQUITECTURA.md §7) · 3) entrada desde la ficha del paciente.
- **Pasos:**
  1. Tipos: `DecisionFlow { id, title, source, firstStep, steps: Record<string, Step> }`; `Step = { question?: string; instrument?: string; branches: { condition: Condition; next?: string; recommendation?: Recommendation }[] }`; `Condition` evaluable sin `eval` (objeto `{ scoreGte?, scoreLte?, answer? }`).
  2. Motor puro: `advance(flow, stepId, input) → nextStepId | recommendation` + `runFlow(flow, inputs[]) → recorrido completo` (determinista, con tests).
  3. Flujos iniciales como datos (depresión: PHQ-9→severidad→BDI-II/riesgo; ansiedad: GAD-7→LSAS/STAI; trauma). Cada uno con campo `source` citando la guía.
  4. UI asistente: paso a paso; si el paso pide un instrumento y el paciente tiene resultado reciente en `PastEvaluation.results` (PSI-17), ofrecer "usar resultado del DD/MM".
  5. Al terminar: guardar el resumen del recorrido como `PastEvaluation` "pasada" con campo opcional `flowRun` (id+versión del flujo, pasos+respuestas, recomendación+fuente) — decidido en **ADR-11**; si el recorrido usó instrumentos, sus puntuaciones van además en `results` (PSI-17).
  6. **Tracker de criterios + score (ampliación 2026-07-11, ADR-15):** cada `Step`/`branch` puede declarar `evidences: CriterionId[]`; los criterios por hipótesis se definen en `knowledge/` con fuente. Motor: `criteriaStatus(flowRun, hypothesis) → { met, missing }` y `hypothesisScore(criteriosCumplidos, severidadPsicométrica) → %` — ambas puras, con tests de reproducibilidad (mismos datos → mismo %). El % NUNCA viene de la IA.
  7. **Panel "Hipótesis activas" + gate de cierre:** componente en `src/features/evaluaciones/` que lista hipótesis (%, criterios ✓/○, banderas activas). Al registrar un diagnóstico con bandera roja activa o ≥2 hipótesis sobre umbral → modal de confirmación con checklist ("revisa X antes de cerrar") y registro en `localDB.addAuditLog` (avisos mostrados + confirmación). Gate reflexivo, no bloqueo por rol (usuario único).
- **Trampas:** el motor NO conoce React ni localDB (100% puro); las condiciones son datos, jamás código evaluable; toda recomendación lleva `source` visible; la fórmula del score es un contrato (cambiarla exige test de regresión y `flowRun` guarda la versión).
- **Verificar:** test: mismo flujo+inputs → mismo recorrido siempre; con PHQ-9=18 el flujo de depresión llega a la recomendación correcta de la guía citada; el panel muestra "3 de 5 criterios" y % estable; cerrar diagnóstico con bandera activa pasa por el gate y queda en audit_logs.

### PSI-22 — Agente IA de apoyo a la decisión
- **Prerrequisitos:** PSI-17 y PSI-21 hechos. Alcance de este plan: **fase A** (las fases B y C se re-planifican con §0; la C está además bloqueada por decisión del usuario — ver `DECISIONES.md` § pendientes).
- **Archivos:** 1) `server.ts` (endpoint P2, gemelo `generate-report` `server.ts:63` incluida la validación de consentimiento `NO_AI_CONSENT`) · 2) `src/lib/api.ts` (cliente) · 3) panel en la ficha.
- **Pasos:** construir el payload MINIMIZADO en una función pura testeable `buildClinicalSummaryPayload(patient)` → { edad, diagnósticos CIE-11, results psicométricos con fechas, evolutionScores } — **prohibido incluir texto de notas, nombre, DNI o contacto** (test que lo garantice). Prompt a Gemini pidiendo JSON estructurado { hipótesis[], instrumentosSugeridos[], señalesAlerta[] } cada uno con `justification`. Panel colapsado por defecto, disclaimer fijo, botones aceptar/descartar → `localDB.addAuditLog` (`localDB.ts:865`).
- **Trampas:** validar el consentimiento en el SERVIDOR (no solo UI); sin consentimiento el panel ofrece el flujo local de PSI-21; respuesta de Gemini malformada → error amable, nunca crash; **la IA nunca genera ni modifica porcentajes** — el % del panel de hipótesis es siempre el score determinista de PSI-21 (ADR-15), la IA solo aporta etiquetas cualitativas.
- **Verificar:** test de que el payload no contiene PII; 403 sin consentimiento; aceptar/descartar quedan en audit_logs; test de que la respuesta IA no contiene campos numéricos de probabilidad que la UI pinte como score.

### PSI-23 — Catálogo de intervenciones + tareas entre sesiones
- **Archivos:** 1) `src/utils/interventions.ts` (+test) · 2) ficha del paciente (chip junto a diagnósticos) · 3) integración con `TreatmentObjective` (`types.ts:68`).
- **Pasos:** catálogo `{ cie11Code | cie11Prefix, treatments: [{ name, evidenceLevel, source }], homeTasks: [{ title, description }] }` con función `getInterventionsForDiagnosis(code)` (matching por prefijo CIE-11, testear). Asignar tarea → crea `TreatmentObjective` en el paciente (ver cómo se crean hoy en la ficha).
- **Trampas:** el catálogo es datos editables, no lógica; niveles de evidencia con fuente citada.
- **Verificar:** diagnóstico de pánico muestra TCC+exposición con fuentes; asignar tarea la crea en el plan.

### PSI-48 — Triaje híbrido de motivo de consulta (añadido 2026-07-11, ADR-16)
- **Prerrequisitos:** PSI-21 hecho (los flujos que se precargan) y `knowledge/` con compilador (nota del bloque en TICKETS.md).
- **Archivos:** 1) `knowledge/06-triaje-sintomas.md` (diccionario síntoma→sinónimos→flujos candidatos) + salida en `compile-knowledge.ts` · 2) `src/utils/triage.ts` (+test): `extractSymptomsLocal(texto) → Symptom[]` y `suggestFlows(symptoms) → FlowId[]`, puras · 3) `server.ts`: `/api/gemini/triage` (gemelo del endpoint de PSI-22: `requireAuth` + consentimiento + payload = SOLO el campo motivo de consulta) · 4) UI: chips editables en alta de paciente / inicio de evaluación.
- **Pasos:** matching local por normalización (minúsculas, sin tildes) + sinónimos del diccionario; la ruta IA devuelve JSON `{ symptoms: [{ id, frequency?, duration? }] }` donde `id` DEBE existir en el diccionario (descartar los que no — test anti-alucinación); chips confirmados por el clínico → precargan respuestas del árbol de PSI-21; triaje registrado en el `flowRun` (ADR-11).
- **Trampas:** el campo "motivo de consulta" es un campo dedicado, JAMÁS las notas de sesión (regla dura de PSI-22/ADR-16); sin consentimiento IA todo funciona igual con el matching local (patrón de fallback de toda la app); los chips se confirman manualmente antes de precargar nada.
- **Verificar:** "le cuesta levantarse y llora por las noches" → apatía+llanto+flujo de depresión en local sin conexión; 403 sin consentimiento; test de que la salida IA nunca introduce síntomas fuera del diccionario.

### PSI-24 — Sistema de diseño y mejoras UI
- **Archivos:** `src/index.css` (tokens `@theme` de Tailwind 4), `App.tsx` (dark mode ya parcial: hay clases `dark:` — auditar cobertura), componente nuevo `CommandPalette.tsx`.
- **Pasos:** 1) inventariar colores/espaciados repetidos → variables `@theme`; 2) recorrer las 6 vistas en dark mode y arreglar zonas sin `dark:`; 3) paleta Ctrl+K: listener global de teclado + modal con fuzzy search sobre pacientes (`localDB.getPatients()`) y acciones (nueva cita/nota/factura) que setean `activeTab` (P3) y abren el modal correspondiente; 4) accesibilidad: foco visible, `aria-modal`/`role="dialog"` en modales, navegación por teclado en agenda/tablas; 5) modo compacto: clase condicional por setting.
- **Trampas:** leer skill `frontend-design` antes de decisiones visuales; no introducir librería de UI nueva (todo Tailwind); Ctrl+K no debe capturar el atajo dentro de inputs de texto donde interfiera.
- **Verificar:** dark mode sin zonas rotas en las 6 vistas; Ctrl+K navega a un paciente; contraste AA (comprobar con las herramientas del navegador).

### PSI-25 — Portal del paciente (citas por token)
- **Esfuerzo L → 4 sub-entregas obligatorias (§0), cada una con sus fases 2–4:**
  - **25a — Entidad:** `PortalToken` completa vía P1 (types → schema → mappers → localDB → sync) + prueba de fuego P1.
  - **25b — Server:** rutas públicas `GET/POST /p/:token` en `server.ts` con validación de token, un-solo-uso, caducidad y rate-limit — con tests de la lógica de validación (pura).
  - **25c — Página del portal:** HTML mínimo servido por Express (confirmar/cancelar/pedir cambio) + aviso de privacidad.
  - **25d — Integración:** link en el mensaje de recordatorio (`src/lib/notifications.ts` y el sweep del server) + notificación al profesional del cambio.
- **Archivos (orden):** 1) `types.ts` (`PortalToken`) · 2) `schema.sql` (tabla `portal_tokens` + RLS especial, ver trampa) · 3) `mappers.ts` · 4) `localDB.ts` · 5) `sync.ts` (P1) · 6) `server.ts`: rutas públicas `GET/POST /p/:token` · 7) página HTML del portal · 8) integrar el link en el mensaje de recordatorio (`src/lib/notifications.ts` y el sweep del server).
- **Pasos:** `PortalToken { id, patientId, purpose: "appointment"|"assessment", appointmentId?, expiresAt, usedAt? }`. El server valida el token con `SUPABASE_SERVICE_KEY` (el paciente no tiene sesión → RLS no aplica para él; el service key salta RLS — por eso la validación vive SOLO en server). Acciones: confirmar/cancelar/pedir cambio → update de la cita vía service key + `SystemNotification` al profesional. Rate-limit simple en memoria por IP (esto sí puede ser memoria: es protección, no estado de negocio). Página del portal: HTML mínimo servido por Express, SIN el bundle de la app (no exponer nada del shell), mostrando solo fecha/hora de SU cita.
- **Trampas:** token de un solo uso (marcar `usedAt`) y caducidad corta (72 h); JAMÁS devolver notas/diagnósticos/nombre completo por esa ruta; el portal necesita conexión (es la excepción legítima al invariante offline: el modo local del profesional no se ve afectado). Aviso de privacidad visible. Auditar la acción del paciente.
- **Verificar:** ciclo real: recordatorio con link → confirmar sin login → la agenda cambia → notificación al profesional; token usado/caducado → error amable; el HTML del portal no contiene datos de otros pacientes (inspeccionar respuesta).

### PSI-26 — Escalas auto-administrables en el portal
- **Prerrequisitos:** PSI-17 y PSI-25.
- **Archivos:** 1) `instruments.ts`: añadir `items[]` (texto de cada ítem + opciones de respuesta) a PHQ-9 y GAD-7 · 2) `server.ts`: purpose `assessment` en el portal · 3) formulario móvil en la página del portal · 4) alta del resultado.
- **Pasos:** "Enviar escala" desde la ficha → token `assessment` + envío (PSI-2/27). El paciente responde → el server corrige con `scoreToSeverity` (importable en server: es TS puro) → inserta `PastEvaluation` con `results` vía service key → sync la baja al profesional. **Ítem 9 del PHQ-9 > 0 → `SystemNotification` urgente inmediata** (y visible en el panel encabezando).
- **Trampas:** los ítems de PHQ-9/GAD-7 son de dominio público, transcribir la versión validada en español; guardar respuestas ítem a ítem (no solo el total) para el ítem 9; el formulario debe funcionar bien en un móvil de gama baja (HTML simple).
- **Verificar:** ciclo completo móvil→ficha con severidad correcta (test de corrección con las tablas publicadas); ítem 9 positivo genera la alerta urgente.

### PSI-27 — Secuencias de mensajes automatizadas
- **Archivos:** 1) `server.ts` (extender el scheduler P4) · 2) `types.ts`/`schema.sql`: registro de envíos de secuencia (para idempotencia) · 3) plantillas en `app_settings` · 4) UI de ajustes.
- **Pasos:** cada regla = función que consulta estado y decide destinatarios HOY (pura, testeable): no-show sin reprogramar en 48 h; inactivo a N meses con opt-in; primera cita creada. Envío por el canal ya existente de PSI-2. Marca de "secuencia X enviada para evento Y" en BD → nunca duplicar. Plantillas con `{{nombre}}`/`{{fecha}}` editables en ajustes; kill-switch global y por paciente.
- **Trampas:** TODO respeta `notificationConsent` (sin él → `blocked_no_consent`); idempotencia por (regla, paciente, evento), no por día; zona horaria España para los cortes de 48 h.
- **Verificar:** simular no-show → mensaje único a las 48 h; reejecutar el sweep no duplica; sin consentimiento queda bloqueado y registrado.

### PSI-28 — Comunicación con profesionales asociados
- **Archivos:** 1) `types.ts`: **extender `LinkedContact`** (`types.ts:61`) con `role`/`email`/`phone` — decidido en **ADR-13**, no crear entidad paralela · 2) consentimiento de compartición **por tercero concreto** (ADR-13): campo con fecha ligado a ese contacto (patrón `aiProcessingConsent`: campo + fecha + migración idempotente en schema) · 3) plantilla de derivación en el generador de informes (usa `{{evaluaciones}}` de PSI-20) · 4) alertas → tarea de contacto en el panel (P5).
- **Pasos:** informe de derivación = plantilla + export PDF protegido (P6) + registro auditado de a quién y cuándo. Alertas (deterioro PSI-18, ítem 9 PSI-26) → `SystemNotification` tipo "contactar" con los datos del asociado a un clic, prioridad máxima en el panel; resolverla se audita.
- **Trampas:** SIN consentimiento de compartición para ESE tercero no se genera la derivación (bloqueo con explicación); la granularidad ya está decidida (ADR-13: por tercero), no re-decidirla.
- **Verificar:** derivación completa con consentimiento; bloqueo sin él; la alerta de riesgo encabeza el panel con la tarea de contacto.

### PSI-29 — Briefing pre-sesión · ✅ HECHO (2026-07-13)
- **Archivos:** 1) `src/utils/briefing.ts` (+test): `buildBriefing(patientId, localDB-data) → Briefing` pura · 2) componente `SessionBriefing.tsx` · 3) botón en cada cita de hoy en `ProfessionalAgenda.tsx`.
- **Pasos:** el briefing agrega: última nota (título+resumen — la nota está cifrada: leerla vía el flujo ya desbloqueado, igual que la ficha), evolutionScore reciente + tendencia (delta últimas 3), tareas/objetivos y estado, evaluaciones pendientes/vencidas (PSI-19), avisos (deterioro, factura impagada). Modal o panel lateral desde la agenda; se calcula al abrir, no se persiste.
- **Trampas:** NO persistir contenido descifrado; si no hay datos de una sección, mostrarla vacía con texto neutro (no ocultarla: el vacío también informa).
- **Verificar:** desde la agenda de hoy, un clic → briefing completo <1 s; test de `buildBriefing` con un paciente sintético completo y otro vacío. **Implementación completada:** 15 tests en `briefing.test.ts` verdes, `tsc --noEmit` limpio, `npm run build` OK. Pendiente: recorrido visual en navegador. Hallazgo MEDIA anotado en ticket: divergencia en criterio de deterioro (nota sin evolutionScore > 0).

### PSI-30 — Dictado → SOAP con IA
- **Archivos:** 1) `InteractiveNoteWriter.tsx` (dictado Web Speech API, `lang: "es-ES"`) · 2) `server.ts`: `/api/gemini/structure-note` (P2 + consentimiento como PSI-22) · 3) plantilla SOAP local de fallback.
- **Pasos:** botón micro → transcripción local en vivo al textarea. "Estructurar a SOAP" → envía SOLO el texto transcrito (nunca audio) → devuelve `{ subjective, objective, assessment, plan }` → se vuelca como **borrador editable**; guardar requiere acción explícita del usuario. Sin consentimiento IA → insertar plantilla SOAP vacía local.
- **Trampas:** Web Speech API requiere HTTPS o localhost y no funciona en todos los navegadores → detectar y degradar (ocultar el botón con tooltip); el borrador jamás se auto-guarda; texto de la nota fuera de cualquier log del server (invariante 2).
- **Verificar:** dictado en Chrome localhost produce texto; estructurar produce borrador editable; sin consentimiento → plantilla local; nada persiste sin confirmar.

### PSI-31 — Micro-herramientas de consulta
- **Pasos (4 independientes, commitear por separado):**
  1. **Snippets:** en `InteractiveNoteWriter`, detectar `/atajo` al escribir → expandir desde una lista en settings (gemelo del autocompletado existente: `localDB.getSuggestions`, `localDB.ts:772`).
  2. **Temporizador:** al pasar cita a `in_progress`, contador discreto en el header con aviso (visual, no sonoro por defecto) a 5 min del fin según `sessionDurationMin`.
  3. **Duplicar factura / cita recurrente:** botón que clona con id nuevo y fecha +7 días (usar el generador de ids existente; la recurrente solo crea la siguiente, no una serie infinita).
  4. **Ajuste `defaultSessionPrice`:** añadir el campo a la vista de ajustes existente, leyendo/escribiendo `app_settings` (`localDB.getSettings`/`saveSettings`, `localDB.ts:418,430`).
- **Verificar:** cada una funciona offline; el temporizador sobrevive a cambiar de pestaña interna (estado en App, no en la vista).

---

### Bloque visionario (PSI-32 → PSI-39) — planes de arranque

> Al llegar a cada uno: re-planificar con el protocolo §0 sobre el código que exista
> entonces. Aquí, lo que no debe perderse:

- **PSI-32 (trayectorias):** `src/utils/trajectories.ts` puro: `expectedPercentiles(instrument, initialSeverity, sessionNumber)` parametrizado con tablas de datos publicados (Lambert/OQ; documentar la fuente en el propio archivo). Alerta = real por encima del percentil de alarma en ≥2 mediciones consecutivas (función pura + P5). La banda se pinta sobre la gráfica de PSI-18. **No ML: tablas + interpolación.**
- **PSI-33 (abandono):** `src/utils/dropoutRisk.ts`: score = suma ponderada de factores explícitos (cancelaciones 30d, días desde última cita vs. cadencia previa, tendencia adherencia, no-shows, impagos, nºsesión≤3). Devuelve `{ score, factors: [{ label, weight }] }` — la UI SIEMPRE muestra los factores. Umbrales alto/medio/bajo como constantes documentadas. Todo local.
- **PSI-34 (EMA):** reutiliza el portal (PSI-25, purpose `ema`) con token de larga duración revocable (excepción documentada al un-solo-uso). Entidad `EmaEntry` (P1). Serie en la ficha y en el briefing (PSI-29). Consentimiento específico (patrón ADR-6).
- **PSI-35 (analítica):** `src/utils/practiceAnalytics.ts` puro: effect size (d de Cohen pre/post), **índice de cambio fiable Jacobson-Truax** (test con ejemplos numéricos de la literatura), tasas por diagnóstico. Vista nueva (P3) solo agregados ≥5 casos (si no, "datos insuficientes" — nunca casos identificables).
- **PSI-36 (formulación visual):** clonar la arquitectura de `GenogramWorkspace.tsx` (937 líneas: nodos+links SVG) con tipos de nodo clínicos; entidad `CaseFormulation` versionada (P1, jsonb como `genograms`).
- **PSI-37 (consentimientos firmados):** portal purpose `consent`; firma = canvas de trazo + SHA-256 del texto del documento + timestamp (guardar los tres). PDF con P6. Entidad `SignedConsent` (P1). La revocación crea un registro nuevo, nunca borra (ADR-5).
- **PSI-38 (portabilidad):** `exportFullBackup()` / `importFullBackup()` en `utils/` — JSON versionado con TODAS las claves de localDB; test de ida y vuelta = estado idéntico. FHIR solo para `Condition` (diagnósticos) y `Observation` (resultados) en v1. Contingencia: el paquete se cifra con `crypto.ts` (AES-GCM) con clave del designado; el PROCEDIMIENTO se documenta en `docs/CONTINGENCIA.md`.
- **PSI-39 (psicoeducación):** entidad `EducationMaterial` (P1, contenido markdown), catálogo semilla por CIE-11, envío vía portal con `readAt`.

### Bloque financiero (PSI-40 → PSI-45)

### PSI-40 — Facturación legal española
- **Archivos:** 1) `src/utils/invoicing.ts` (nuevo, +test — aquí vive TODA la lógica) · 2) `types.ts` (`Invoice`, línea 184: añadir `series?, rectifies?, rectifiedBy?, rectificationReason?, legalNote?, withholdingRate?`) · 3) `schema.sql` (columnas nuevas, migración idempotente) · 4) `mappers.ts` · 5) `BillingManager.tsx` y el modal de factura de la ficha · 6) `src/utils/billing.ts` (facturación automática debe usar la numeración nueva).
- **Pasos:**
  1. `nextInvoiceNumber(invoices, series, year)` pura: formato `2026-001` correlativo sin huecos por serie+año; serie `R-` para rectificativas. La app asigna el número al EMITIR, no al crear borrador (introducir estado `draft` previo a la emisión si no existe).
  2. Default: `taxRate = 0` + `legalNote` con el texto de exención (art. 20.Uno.3º LIVA) impreso en el PDF. Activar IVA = acción explícita con aviso ("solo servicios no sanitarios").
  3. Emitida = inmutable: la UI bloquea edición/borrado; "Corregir" abre el flujo de rectificativa **por sustitución (ADR-12)**: serie R, importes correctos completos, `rectifies: idOriginal` + motivo obligatorio; la original se marca `rectifiedBy` y se excluye de los totales (PSI-42/44 deben respetarlo).
  4. Retención: al elegir receptor tipo empresa/profesional → preguntar y aplicar `withholdingRate` (15/7 %) con explicación de una frase; particulares nunca.
- **Trampas:** NO renumerar facturas existentes (las anteriores a este ticket conservan su número; la correlatividad empieza con la serie nueva — documentarlo); el número se genera en local (offline) → la unicidad la garantiza la serie por año + el flujo de emisión única (test).
- **Verificar:** tests de numeración (huecos, series, cambio de año); factura nueva sale exenta con mención legal; editar emitida es imposible en UI; rectificativa enlaza original y motivo.

### PSI-41 — Verifactu
- **⛔ Bloqueado por decisión del usuario:** la modalidad (requisitos-sin-envío vs. envío a AEAT vs. servicio certificado tercero) está en `docs/DECISIONES.md` § "Decisiones PENDIENTES del usuario", con recomendación provisional. No empezar el ticket hasta que se resuelva y se promueva a ADR; confirmar antes el calendario vigente en la web de AEAT. **Si se opta por envío a AEAT, evaluar seriamente delegar en un tercero certificado** — la certificación propia puede no compensar para usuario único.
- **Archivos (modalidad requisitos):** 1) `src/utils/verifactu.ts` (+test): registro de facturación `{ invoiceId, hash, previousHash, timestamp }` con SHA-256 encadenado (reusar Web Crypto de `crypto.ts`) · 2) entidad `BillingRecord` (P1, append-only) · 3) QR en el PDF de factura (contenido según especificación técnica del RD; generar QR sin dependencia nueva si es viable, si no, justificar la librería) · 4) log de eventos del sistema de facturación (alta/anulación/incidencia).
- **Trampas:** la cadena es append-only y NUNCA se recalcula; offline: el hash se genera al emitir en local y el registro se sincroniza como cualquier entidad; verificación de cadena como función pura con test que detecta un registro alterado.
- **Verificar:** cadena válida tras N facturas; alterar un registro histórico rompe la verificación (test); QR presente y legible en el PDF.

### PSI-42 — Panel financiero sin jerga
- **Archivos:** 1) `src/utils/finance.ts` (+test): agregaciones puras (facturado/cobrado/pendiente por mes/trimestre; estimación de reserva = beneficio × % configurable; detección umbral 347 por cliente-año: 3.005,06 €) · 2) vista "Mis finanzas" (P3) · 3) fechas fiscales como datos en el propio módulo (`FISCAL_DEADLINES`) → tareas en el panel de `App.tsx`.
- **Trampas:** los textos pedagógicos ("¿qué es esto?") revisados por el usuario/gestor antes de dar por bueno; la estimación de reserva SIEMPRE etiquetada como estimación orientativa; estados vacíos con explicación, nunca dashboard en blanco.
- **Verificar:** tests de agregación y del umbral 347 con datos sintéticos; la próxima fecha fiscal correcta aparece como tarea.

### PSI-43 — Gastos + libro registro
- **Archivos:** entidad `Expense` completa vía P1 (types → schema → mappers → localDB → sync) · categorías semilla en el propio módulo · export del libro reutilizando la infraestructura Excel de `protectedExport.ts` (`xlsx-populate`) pero SIN contraseña de paciente (no lleva datos clínicos).
- **Trampas:** el justificante (foto/PDF) en localStorage pesa → base64 comprimido y vigilar el umbral de IndexedDB (ARQUITECTURA.md §7); columnas del libro según el formato orientativo AEAT (contrastar con el gestor).
- **Verificar:** P1 prueba de fuego; el libro exportado cuadra con facturas+gastos del periodo (test de agregación).

### PSI-44 — Paquete trimestral para gestoría
- **Archivos:** `src/utils/quarterlyPackage.ts` (+test para el checklist) · botón en "Mis finanzas" (PSI-42) · ZIP en el navegador (evaluar `fflate` como única dependencia pequeña, o generar los archivos por separado si el ZIP complica).
- **Pasos:** reunir PDFs de facturas del trimestre + libro (PSI-43) + resumen; checklist previo: impagadas, huecos de numeración (no debería haber ninguno tras PSI-40 — si aparece, es bug), gastos sin justificante. Envío por email: endpoint P2 reutilizando el canal Resend de PSI-2 (degrada a `simulated`).
- **Trampas:** minimización RGPD — solo nombre/NIF de facturación, nada clínico (test/inspección del contenido); protección según **ADR-14**: contraseña del profesional (setting) aplicada al Excel del libro; el ZIP no se cifra.
- **Verificar:** un clic → ZIP correcto; el checklist detecta la impagada y el gasto sin justificante sembrados.

### PSI-45 — Bonos, anticipos y recordatorios de pago
- **Archivos:** 1) `types.ts`: `SessionPack { id, patientId, totalSessions, usedSessions, invoiceId, purchasedAt }` vía P1 · 2) `src/utils/billing.ts` (+test): al completar cita, ANTES de facturar comprobar bono activo → descontar sesión en vez de facturar (la idempotencia por `appointmentId` ya existe: extenderla) · 3) contador en ficha y briefing (PSI-29) · 4) recordatorios de impago como regla del motor de PSI-27 (escalones 7/21 días, marca por escalón).
- **Trampas:** el bono se factura al comprarlo (una factura, PSI-40) y las citas cubiertas NO generan factura (test explícito de no-duplicación); bono agotado a mitad → la siguiente cita factura normal; los recordatorios de impago también respetan `notificationConsent`.
- **Verificar:** bono de 5 + 2 citas completadas → saldo 3 y cero facturas nuevas (test); tercer escalón de impago no existe; cada escalón se envía una sola vez.

---

*Actualizado: 2026-07-11 (protocolo §0 endurecido en 4 fases; decisiones abiertas
resueltas como ADR-10…14 o marcadas pendientes del usuario en `DECISIONES.md`).
Mantenimiento: si un ticket cambia en `TICKETS.md`, su plan aquí cambia con él; si una
referencia `archivo:línea` deja de ser cierta tras un refactor, corregirla — al citar
código nuevo, preferir **nombre de función/símbolo** sobre número de línea (más estable).*
