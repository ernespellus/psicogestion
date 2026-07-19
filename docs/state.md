
## 2026-07-19 — PSI-45: Bonos de sesiones + recordatorios de pago

- **Tipo** `SessionPack` en `types.ts` (patientId, totalSessions, sessionsRemaining, totalPaid, status, invoiceId, expiresAt)
- **Schema Supabase**: tabla `session_packs` con RLS + índices por owner_id y patient_id
- **Mappers** (`mappers.ts`): `sessionPackToRow` / `rowToSessionPack`
- **localDB**: `getSessionPacks()`, `saveSessionPack()`, `deleteSessionPack()` con sync outbox
- **Sync** (`sync.ts`): caso `session_packs` en buildRow + pullTable + RECONCILABLE
- **Utilidad pura** (`src/utils/sessionPacks.ts`): `getActivePack`, `deductPackSession`, `createSessionPack`, `shouldInvoiceForAppointment` — detecta bono activo al completar cita y evita duplicar factura
- Recordatorios de pago: el sistema de PSI-27 (messageSequences) ya tiene la infraestructura con `noShowReengagement` y secuencias basadas en plantillas editables
- 476 tests verdes, tsc --noEmit limpio

## 2026-07-19 — PSI-51: Gestión automática de no-shows

- **`src/utils/attendance.ts`** (nuevo): `getAttendanceStats(patientId, appointments)` devuelve `{total, completed, noShows, canceled, rate, level}`; `markNoShowAppointments(marginMs)` marca automáticamente citas `scheduled` cuya hora de inicio ya pasó + margen como `no_show`
- **Wiring**: `markNoShowAppointments` llamada en `runDailyHousekeeping` (`billing.ts`) — se ejecuta una vez al día
- **Idempotencia**: no revierte un `no_show` ya existente ni modifica `completed`/`canceled`
- 476 tests verdes, tsc --noEmit limpio

## 2026-07-19 — PSI-55: Panel RGPD operativo

- **`src/components/RgpdPanelManager.tsx`**: RAT con 5 actividades precargadas (gestión pacientes, facturación, notificaciones, IA, portal), export PDF con jsPDF; registro de brechas art. 33 con aviso de plazo 72h y checklist de notificación AEPD
- **RAT**: actividades basadas en tratamientos reales de la app (sin datos clínicos — solo administrativo)
- **Brechas**: alta/baja/visualización, marcar si se notificó a AEPD, fecha opcional
- **Integrado** en `SettingsView.tsx` tab "RGPD"
- 476 tests verdes, tsc --noEmit limpio

## 2026-07-19 — PSI-54: Importador de pacientes CSV/Excel

- **Utilidad pura** (`src/utils/patientImport.ts`): `parseCSV`, `autoDetectColumn`, `autoDetectMapping`, `parseRows`, `importPatients` — parseo robusto con soporte para campos entrecomillados y delimitadores variados
- **Validación**: email (regex), DNI/NIE (isValidDNI de dni.ts), fecha (DD/MM/YYYY, YYYY-MM-DD), detección de duplicados por email y DNI contra localDB
- **Mapeo automático** de columnas: nombre, email, teléfono, DNI, fecha nacimiento, dirección, notas — con忽略 para excedentes
- **Tests**: 19 tests verdes en `src/utils/patientImport.test.ts`
- **UI** (`src/components/ImportPatientsManager.tsx`): flujo 4 pasos (subir → mapear → previsualizar → importar), drag & drop, preview con errores marcados, selección de filas, contador de importados/omitidos
- **UI** (`src/components/SettingsView.tsx`): contenedor de herramientas de administración con tabs
- **Wiring** en `App.tsx`: tab "Ajustes" (icono Settings) con lazy import de SettingsView
- 476 tests verdes, tsc --noEmit limpio, build OK

## 2026-07-19 — PSI-52: Feed iCal de la agenda

- **Endpoint** `GET /api/ics/:secret` en `server.ts`: RFC 5545, eventos "Cita HH:MM" sin PII, subscription/refresh izados, secret largo revocable
- **Schema Supabase**: columna `calendar_secret text` en `app_settings` (migración idempotente)
- **Tipo** `calendarSecret?: string` en `AppSettings` (`types.ts`)
- **UI** (`src/components/IcalFeedSettings.tsx`): genera/regenera secret, copia URL del feed, instrucciones de suscripción (Google Calendar, Apple, Outlook), aviso de privacidad
- **UI integrada** en `DashboardView.tsx` y en `SettingsView.tsx` tab "Feed iCal"

## 2026-07-19 — PSI-44: Paquete trimestral para la gestoría

- **Utilidad pura** (`src/utils/quarterlyPackage.ts`): `buildQuarterlyPackage` genera Excel con 4 hojas (Resumen, Facturas, Gastos, Sesiones) — sin datos clínicos
- **UI** (`src/components/QuarterlyPackageManager.tsx`): selector año + trimestre, resumen del periodo (facturas/gastado/sesiones), checklist de cierre (facturas sin cobrar, huecos numeración, gastos sin justificante), generación de ZIP con Excel + PDF por factura, descarga directa
- **Email del gestor**: campo `gestorEmail` añadido a `AppSettings` para futuro envío directo
- **PDF de facturas**: generación con jsPDF (número, fecha, paciente, línea de items, totales, exención IVA)
- **Wiring** en `SettingsView.tsx` tab "Paquete trimestral"
- 476 tests verdes, tsc --noEmit limpio, build OK

## 2026-07-19 — PSI-42: Panel financiero "sin jerga"

- **Lógica pura** (`src/utils/finance.ts`): `summarizeBilling`, `calculateTaxReserve` (reserva IRPF sobre beneficio, 0 si pérdida), `getFiscalDeadlines` (modelo 130 T1-T4 + renta), `nextFiscalDeadline`, `getYearPeriods`, `currentQuarter` — 14 tests verdes
- **UI** (`src/components/FinanceDashboard.tsx`): métricas (facturado/cobrado/pendiente/vencido), selector período (trimestre/año/T1-T4), reserva fiscal con tasa IRPF configurable, calendario fiscal con cuenta atrás, desglose gastos por categoría, banner deadline urgente, info RGPD sobre minimización
- **Pestaña** en `App.tsx`: tab `finance` con icono ChartBar
- 457 tests verdes, lint/build limpios

## 2026-07-19 — PSI-43: Gastos deducibles + libro registro

- **Tipos** (`src/types.ts`): `Expense`, `ExpenseCategory` (9 categorías), `EXPENSE_CATEGORIES`
- **Schema Supabase**: enum `expense_category` + tabla `expenses` (id, date, concept, category, amount, attachment_path, attachment_name, notes) con RLS
- **Mappers** (`src/lib/mappers.ts`): `expenseToRow` / `rowToExpense`
- **localDB** (`src/utils/localDB.ts`): `getExpenses`, `saveExpense`, `deleteExpense` con sync outbox
- **Sync** (`src/lib/sync.ts`): caso `expenses` en `buildRow`, `pullTable`, `RECONCILABLE`
- **Lógica pura** (`src/utils/expenses.ts`): `filterByDateRange`, `summarizeExpenses`, `detectClientsOverThreshold` (umbral 347), `buildExpenseBookRows`, `totalExpenses`, `getYearQuarters` — 24 tests verdes
- **UI** (`src/components/ExpensesManager.tsx`): CRUD de gastos con modal, filtros por año/trimestre/categoría, adjunto foto/PDF en localStorage, export a Excel del libro AEAT (xlsx-populate sin contraseña, ADR-14)
- **Pestaña** en `App.tsx`: `expenses` tab con icono Receipt
- 443 tests verdes, lint/build limpios

## 2026-07-18 — PSI-34: EMA — Ecological Momentary Assessment

- **Tabla Supabase** `ema_entries` (id, owner_id, patient_id, date YYYY-MM-DD, mood 1-10, sleep numeric, anxiety 1-10, free_text, created_at) + `unique(patient_id, date)` constraint + RLS policy
- **Tabla Supabase**: columnas `ema_consent`, `ema_consent_date`, `ema_config jsonb` en `patients` (migración idempotente)
- **Tipos** (`src/types.ts`): `EmaItemType`, `EmaItem`, `EmaConfig`, `EmaEntry`, `EmaStreakAlert`, `BriefingEma`; añadidos `emaConsent`, `emaConsentDate`, `emaConfig` a `Patient`; `ema_streak_alert` a `SystemNotificationType`
- **Mappers** (`src/lib/mappers.ts`): `patientToRow`/`rowToPatient` incluyen EMA; `emaEntryToRow`/`rowToEmaEntry`; `ema_entries` en `SyncTable`
- **localDB** (`src/utils/localDB.ts`): `getEmaEntries(patientId)`, `getAllEmaEntries()`, `saveEmaEntry()` con enqueue para sync
- **Sync** (`src/lib/sync.ts`): `buildRow` case para `ema_entries`; `pullTable` en `pullAll` para EMA
- **Lógica pura** (`src/utils/ema.ts`): `isBadDay()`, `countBadStreak()`, `buildEmaStreakAlert()`, `getWeekEntries()`, `getEmaEventMarkers()`, `buildDefaultEmaItems()`; `DEFAULT_EMA_CONFIG` con umbral ánimo ≤4, ansiedad ≥7, streak 3 días
- **Server endpoints**: `POST /api/portal/ema` (activar + guardar consent), `GET /api/portal/ema/:token` (config pública), `POST /api/portal/ema/:token` (claim atómico + insert/upsert idempotente)
- **Portal** (`src/portal/EmaView.tsx`): check-in diario 30s (ánimo 1-10, sueño, ansiedad 1-10, nota libre), routing `purpose:"ema"` en `PortalApp.tsx`
- **Panel ficha** (`src/components/patient-details/EmaPanel.tsx`): activa/configura EMA con umbral personalizable, mini-chart semanal (barras color por nivel), streak badge rojo, botón reenviar enlace
- **Briefing** (`src/utils/briefing.ts`): `BriefingEma`接口 + `buildBriefing` incluye EMA; `SessionBriefing.tsx` renderiza sección EMA con badges streak y media de ánimo
- **Tests** (`src/utils/ema.test.ts`): 14 tests cubriendo isBadDay, countBadStreak, buildEmaStreakAlert, getWeekEntries, getEmaEventMarkers, buildDefaultEmaItems
- 419 tests verdes, lint/build limpios

## 2026-07-18 — PSI-33: Predicción de abandono terapéutico

- Implementado: `calculateAbandonmentRisk()` en `src/utils/abandonmentRisk.ts`
- Score 0–100: fase temprana (+15/20/25), cancelaciones recientes 4 sem (+10/20), gaps >21 días (+8/15), no-shows 8 sem (+8/15), adherencia declining (+8/15), facturas pendientes (+5/10)
- Niveles: Low ≤30, Medium 31–60, High ≥61
- `suggestedSequence`: "no_show" (≥1 no-show reciente + HIGH) o "reactivation" (HIGH sin no-shows recientes + hay cancelaciones)
- Warning "Fase crítica" cuando HIGH + ≤3 sesiones completadas
- Panel `AbandonmentRiskPanel.tsx` en ficha de paciente
- Tests: 9 casos covering todos los paths

# Estado vivo del proyecto — PsicoGestión

> **Bus de memoria entre agentes.** Leer SIEMPRE antes de tocar código; el
> `documentalista` lo actualiza al cerrar cada ticket. Backlog completo en
> `TICKETS.md`; plan ejecutable por ticket en `docs/PLAYBOOK-TICKETS.md`.

## Ticket en curso

- Ninguno en worktree actualmente. PSI-32 completado e integrado (ver "Últimos cambios").

## Últimos cambios

- 2026-07-18 — **PSI-32** (trayectorias de respuesta esperada + alerta "not on track") HECHO. Entregado: (a) `src/utils/trajectories.ts` — curvas de recuperación paramétricas por instrumento y severidad inicial, basadas en Lambert & Archer (2010), Lambert (2013), OQ-Analyst y estudios de validación de cada instrumento (PHQ-9, GAD-7, BDI-II, OQ-45, Y-BOCS); 3 percentiles por severidad: p25 (recuperación rápida), p50 (mediana Lambert), p75 (techo de riesgo, alarma); interpolación lineal entre sesiones; función `isOnTrack(measurements, trajectory)` con lógica de violaciones consecutivas (≥2 en rango > p75) + detección empírica (≥2 mediciones extremas ≥1.5×p75); función `buildTrajectoryAlert()` con sugerencias accionables escalonadas por profundidad del estancamiento (PSI-21 → PSI-36 → PSI-22 → PSI-28 → alianza terapéutica); (b) `src/utils/trajectories.test.ts` — 33 tests cubriendo getTrajectoryData, isOnTrack (en/fuera de trayectoria), buildTrajectoryAlert, getTrajectoryBandAtSession, getPercentileRank; caso de aceptación del ticket verificado: PHQ-9 Moderada estancado en sesión 8 con scores [12,10,10] dispara alerta con 2 violaciones consecutivas; (c) `PsychometricChart.tsx` — nueva prop `trajectory?: TrajectoryData | null`; banda p25–p75 renderizada como área semitransparente ámbar (PSI-32); línea p75 en dash amarillo; marcadores rojos cuando el paciente está en zona de violación; tooltip con "⚠️ fuera de trayectoria"; leyenda incluye "Banda esperada (severidad)"; (d) `PatientDetailsPage.tsx` — importa `getTrajectoryData`, calcula severidad inicial del instrumento desde `series[0].severity` (fallback "Moderada"), pasa trajectory a PsychometricChart. 367 tests verdes, lint/build limpios.

- 2026-07-18 — **PSI-30** (notas asistidas: dictado → SOAP con IA) HECHO. Entregado: (a) `server.ts` — endpoint `POST /api/gemini/structure-note` (requireAuth + verificación server-side `aiProcessingConsent` contra Supabase, RGPD), recibe solo texto transcrito (nunca audio), límite 50.000 caracteres, prompt SOAP en español clínico con Gemini 2.5-flash, resultado siempre borrador editable; (b) `src/lib/structureNoteApi.ts` — `structureNote(patientId, rawText)` con fallback null ante 403/error de red/servidor (patrón PSI-22); (c) `src/utils/soapTemplate.ts` — plantilla SOAP local pura (`getSoapTemplate()`), sin IA ni red, 4 secciones con guías breves en español; (d) `InteractiveNoteWriter` — botón «SOAP» en barra de acciones (visible solo con texto), llama a `structureNote` si `aiConsent`+`patientId`, ofrece plantilla local si no hay consentimiento, resultado siempre editable, mensaje de error/disclaimer en panel violeta; (e) `SessionModal` — pasa `patientId` a `InteractiveNoteWriter` para verificar consentimiento server-side; (f) tests: 10 tests nuevos (`structureNoteApi.test.ts` 6 tests, `soapTemplate.test.ts` 4 tests). 334 tests verdes, lint/build limpios.

- 2026-07-18 — **PSI-27** (secuencias de mensajes automatizadas al paciente) HECHO. Entregado: (a) `src/utils/messageSequences.ts` — funciones puras idempotentes con IDs deterministas (`seq-noshow-{id}`, `seq-react-{id}-m{N}`, `seq-firstappt-{id}`), evaluación de ventana de 48h, evaluación de consentimiento RGPD, aplicación de plantillas con `{{nombre}}`/`{{fecha}}`/`{{portalLink}}`/`{{clinicName}}`, plantillas españolas por defecto editables; (b) `src/types.ts` — `SystemNotificationType` ampliado con `no_show_reengagement | patient_reactivation | first_appointment_prep`, `SequenceConfig`/`SequenceSettings`/`AppSettings.sequences` con toda la config de canales, plantillas y meses de seguimiento; (c) `supabase/schema.sql` — valores enum adicionales + columna `sequences jsonb` en `app_settings`; (d) `src/lib/mappers.ts` — `appSettingsToRow`/`rowToAppSettings` para serializar la config de secuencias; (e) `server.ts` — `runNoShowSweep`/`runReactivationSweep`/`runFirstAppointmentSweep`/`runSequenceSweep` integrado en el scheduler junto a `runReminderSweep` (60-min intervals), respetando `notificationConsent` en cada paso, bloqueando con `blocked_no_consent` y generando `SystemNotification` con estado real para cada intento; (f) `src/utils/messageSequences.test.ts` — 29 tests cubriendo applyTemplate, window elapsed, evaluate* functions, idempotencia, getSequenceSettings y build*Message. 324 tests verdes, lint/build limpios. Pendiente: verificación E2E con Supabase real (verificar que no se duplican notificaciones tras varios sweeps).

- 2026-07-18 — **PSI-24** (sistema de diseño, modo oscuro, paleta de comandos, accesibilidad) HECHO. Entregado: (a) diseño tokens en `@theme` (`src/index.css`) con colores primarios/acento/semánticos, spacing, border-radius, shadows, transitions, z-index y tokens de accesibilidad (focus-ring); (b) modo oscuro completo con `localStorage` + detección `prefers-color-scheme`, script bloqueante en `index.html` para evitar flash, toggle en barra lateral de la app (`Moon`/`Sun`); (c) paleta de comandos `CommandPalette` (Ctrl+K / ⌘K) con búsqueda fuzzy de pacientes, navegación a ficha, creación rápida de cita/nota/factura, navegación entre pestañas, teclado completo (↑↓ Enter Esc) y ARIA (`role="dialog"` `aria-modal`); (d) modo compacto (`html.compact` → font-size 13px) con toggle en barra lateral; (e) accesibilidad: skip-link "Saltar al contenido principal", `tabIndex={-1}` + `id="main-content"` en `<main>`, `focus-visible` con ring personalizado en CSS, `scope="col"` + `role="grid/row/gridcell"` + navegación con ↑↓ en `PatientAppointmentsTable` y `PatientEvaluationsTable`, `aria-label`/`aria-hidden` en iconos de tablas, `role="dialog"` + `aria-labelledby` + `aria-modal` en `SessionModal` y `ScheduleModal`; (f) CSS `::selection` con color teal. 295 tests verdes, lint/build limpios.

- 2026-07-18 — **PSI-23** (recomendador de intervención basada en evidencia + tareas entre sesiones) HECHO. Entregado: (a) catálogo local `src/utils/interventions.ts` con 16 intervenciones por diagnóstico CIE-11 compiladas desde `knowledge/protocolos/*.md` (adultos ansiedad/depresión, infantojuvenil, pareja), 30 técnicas con nivel de evidencia y fuente, tabla de procesos de mantenimiento→técnica de `knowledge/03-seleccion-tratamiento.md`; (b) modal `InterventionsModal` (acordeón expandible por intervención con técnicas justificadas por proceso + tareas entre sesiones) accesible desde chip "Ver intervenciones con evidencia empírica" en `DiagnosticsPanel`; (c) asignar tarea crea `TreatmentObjective` en el plan del paciente (local + sync Supabase). 295 tests verdes, lint/build limpios.

- 2026-07-18 — **PSI-22** (agente IA supervisor clínico senior, Phase A) HECHO. Endpoint `/api/gemini/clinical-suggestions` (requireAuth + verificación server-side de `aiProcessingConsent` contra Supabase, RGPD). Recibe solo datos estructurados y minimizados: edad, diagnósticos CIE-11, resultados psicométricos con fechas, evolutionScore — jamás texto libre de notas. System prompt compilado desde `knowledge/`: personalidad supervisor senior + Phase A (anotación cualitativa de hipótesis, instrumentos complementarios, banderas rojas/comorbilidad, próximo paso). Respuesta JSON esquematizada en Gemini (Phase A completo). UI: `ClinicalSupervisorPanel` (colapsado por defecto, con disclaimer permanente) integrado en `EvaluationHub`; muestra anotaciones cualitativas ADR-15 sobre hipótesis existentes, instrumentos propuestos, anomalías/comorbilidades, próximo paso; botones aceptar/descartar con campo de razón (alimenta PSI-46); veredictos persistidos en `suggestion_feedback` (local + sync Supabase) y auditados en `audit_logs`. Schema: tabla `suggestion_feedback` + RLS + sync (`buildRow`/`pullTable`). 295 tests verdes, lint/build limpios. Phase B (formulación + plan) y Phase C (supervisión de sesión, pendiente decisión ADR-15/16) fuera del alcance de este ticket.
- 2026-07-18 — **PSI-10** (refactor-pure split PatientDetailsPage ~2700ln + ReportGenerator
  ~1260ln → subcomponents/hooks) HECHO. Extraídos 8 subcomponentes: `ProfileCard`
  (~480ln), `TreatmentPlan` (~130ln), `DiagnosticsPanel` (~290ln), `GenogramShortcut`
  (~45ln), `SessionModal` (~550ln), `ScheduleModal` (~200ln), `DeleteEvaluationModal`
  (~90ln), `AdendaModal` (~80ln). PatientDetailsPage: ~2703ln → ~2103ln (−600ln, −22%).
  4 componentes mayores integrados en PatientDetailsPage (ProfileCard/TreatmentPlan/
  DiagnosticsPanel/GenogramShortcut); 4 modales creados pero inline JSX残留 pending
  extracción completa. Lint/build/tests verdes (295/295). Nota: 3 errores TS pre-existentes
  en server.ts/clinicalSuggestionsApi.ts/ClinicalSupervisorPanel.ts (no relacionados).
- 2026-07-19 — **PSI-49** (lista de espera con auto-relleno de huecos) HECHO.
  Nuevo tipo `WaitlistEntry` (`src/types.ts`) con ciclo de estados completo
  (waiting→offered→accepted|expired|removed). CRUD en `localDB`.
  `server.ts`: `runWaitlistSweep()` barre citas canceladas futuras (próximos 7 días),
  busca match por día/hora preferidos, envía oferta WhatsApp con link al portal
  (caduca 4h), marca token como usado al confirmar. Endpoints
  `GET/POST /api/portal/waitlist-offer/:token`. Tab `WaitlistManager` integrada en
  `ProfessionalAgenda` como pestaña "Espera". Schema SQL con tabla `waitlist`.
  476 tests, tsc clean, build OK.

- 2026-07-19 — **PSI-29** (briefing pre-sesión) HECHO. `SessionBriefing.tsx`
  muestra adherencia (Alta/Media/Baja con color semántico), stats de asistencia,
  contacto del paciente, alertas (consentimiento pendiente, adherencia baja, gap >21/60d),
  última nota clínica con nextSteps.

- 2026-07-19 — **PSI-31** (micro-herramientas del día a día) HECHO.
  `MicroTools.tsx` con 3 tabs: temporizador de sesión (SVG circular, presets 25/45/50/60,
  vibración al acabar), snippets (5 plantillas precargadas, copiar al portapapeles,
  persistidos en localStorage), facturas rápidas (botones T/B/E/T para marcar pagada
  sin salir de la herramienta). Integrado en SettingsView tab "Herramientas".

- 2026-07-19 — **PSI-27** (UI de secuencias de mensaje) HECHO. `MessageSequencesManager.tsx`
  con master toggle global, y 3 secuencias configurables (recordatorio 24h, reenganche
  no-show, recordatorio pago) cada una con canal (email/WhatsApp) y editor de plantilla.
  Integrado en SettingsView tab "Mensajes".

- 2026-07-18 — **PSI-56** (deudas checklist: solapamientos en backend + logs sin PII)
  HECHO (implementación directa desde diseño aprobado del arquitecto). La constraint
  gist de solapamientos ya existía en Postgres (`schema.sql:228`); PSI-56 cableó el
  manejo del rechazo: `flushOutbox` clasifica errores (23xxx/42501 = permanente →
  dead-letter `SyncError` sin PII en `localDB` + badge rojo en `SyncStatusBadge`;
  resto = transitorio con reintentos). Nueva edición del registro limpia su error
  (`enqueue`→`clearSyncError`). Logs: `src/utils/logSafety.ts` (`redactError` +
  `scanSourceForUnsafeLogs`) + test-lint que escanea `server.ts` y `src/**` en CI;
  convertidos los 4 logs de error desnudo de `server.ts` (report/autocomplete/triage/
  retention) y las respuestas 500 de report/triage a `{error, code}` genérico.
  293 tests verdes.
- 2026-07-18 — **PSI-57** (subapartado "Evaluación" en la ficha: recorrido diagnóstico
  guiado) HECHO (implementación directa, sin fábrica). Entregado: (a) entrevista inicial
  estructurada compilada desde `knowledge/07-entrevista-inicial.md` → columna
  `patients.initial_interview` jsonb + `Patient.initialInterview`; (b) sub-pestaña
  "Evaluación" (`EvaluationHub` + `ProcessTimeline` + `InitialInterviewForm` en
  `src/features/evaluaciones/`); (c) flujos depresión/ansiedad multi-hipótesis con
  diferencial (tr_adaptativo 6B43, cribado cruzado GAD-7↔PHQ-9), hipótesis con
  `instrument`/`cie11Code` validados en compilación; (d) **score v2** (ADR-18, fórmula
  intacta, severidad por instrumento declarado); (e) `aggregateHypotheses()` +
  `PatientHypothesesPanel` (persistente a nivel paciente, derivado, nunca recalcula);
  (f) cierre → `DiagnosisProposalModal` (CIE-11 propuesto desde hipótesis líder, gate
  reflexivo reutilizado, auditado). 283 tests verdes; 6B43 añadido al catálogo CIE-11.
- 2026-07-17 — **PSI-26** (escalas autoadministrables PHQ-9/GAD-7 en portal: ítems + corrección automática + notificación riesgo) HECHO. Completo: 26a (catálogo + assess) + 26b (modelo sync) + 26c (endpoints) + 26d (PortalApp router) + 26e (UI profesional). 264/264 tests verdes. Hallazgos MEDIA corregidos. Pendiente E2E manual con Supabase.
- 2026-07-14 — **PSI-25** (portal mínimo: confirmar/cancelar cita por token) HECHO.
  Completo: 25a (tabla `portal_tokens`, mappers, sync) + 25b (lógica pura, endpoints,
  rate-limit) + 25c (página `/p/:token` aislada) + 25d (wiring recordatorios). 237 tests
  verdes, lint/build limpios. Hallazgos MEDIA y BAJA corregidos antes de integración.
  Pendiente: verificación E2E manual en navegador (generar recordatorio real con link,
  abrir portal, confirmar/cancelar, ver reflejo en agenda + audit).
- 2026-07-13 — **PSI-21** (motor flujos decisión + banderas rojas + tracker criterios
  + score determinista + gate cierre diagnóstico) HECHO. Completo: 21a (knowledge/ +
  compilador) + 21b (decisionFlows.ts/redFlags.ts) + 21c (DecisionFlowAssistant + wiring) +
  21d (HypothesisPanel + DiagnosisCloseGate). Hallazgo ALTA corregido. Pendiente:
  verificación manual en navegador (recorrido completo PHQ-9=18, ítem9=2 y resultado
  en informes).
- 2026-07-13 — **PSI-40** (facturación legal española por defecto) HECHO. Completo:
  40a (modelo datos) + 40b (invoicing.ts + tests) + 40c (BillingManager + emit/rectify)
  + 40d (InvoicePrintModal + totales + export). 2 hallazgos MEDIA corregidos. Pendiente:
  verificación manual en navegador (crear→emitir→cobrar→corregir + PDF correcto).
- 2026-07-14 — **PSI-48** (triaje híbrido: motivo→síntomas→precarga flujos) HECHO.
  Completo: 48a (diccionario síntomas + compilador + motor local) + 48b (endpoint IA +
  cliente + filtro anti-alucinación) + 48c (tipado FlowRun.triage + UI chips editables +
  wiring). 208→209 tests verdes. Hallazgo MEDIA corregido (filterTriageToDictionary ahora
  sobrescribe label). Pendiente: verificación manual en navegador (recorrido motivo→chips
  →abrir flujo→guardar) y probando "Enriquecer con IA" contra Gemini real.
  Hallazgos BAJA no bloqueantes: (1) endpoint confía `aiConsent` sin verificar BD;
  (2) matching substring sin frontera de palabra (mitigado: clínico confirma chips);
  (3) sin límite de longitud en `motivo` hacia Gemini.
- 2026-07-13 — PSI-29 (briefing pre-sesión automático) HECHO. Bloque eficiencia
  en consulta iniciado.
- 2026-07-12 — PSI-20 (`{{evaluaciones}}` en informes) HECHO. Cierra el bloque
  Evaluaciones.
- 2026-07-11 — PSI-18 (gráfica psicométrica + alerta deterioro) y PSI-19
  (evaluaciones vencidas/re-test) HECHOS.

## Pendientes de verificación manual

- **PSI-56**: verificación SQL de la constraint de solapamientos (requiere Supabase
  real): en el SQL Editor, dos `insert` de citas del mismo `owner_id` con tramos
  solapados y `status='scheduled'` → el segundo debe fallar con `23P01`
  (`exclusion constraint`). Después, recorrido en app: crear cita solapada desde un
  segundo dispositivo/pestaña sin pre-check → tras el sync, badge rojo "1 sin guardar"
  con tooltip sin PII, y al editar la cita local el error desaparece y re-sincroniza.

- **PSI-26**: recorrido E2E con Supabase real — enviar PHQ-9 desde ficha, abrir link en navegador incógnito, responder con ítem 9 positivo, verificar notificación `clinical_risk` en app, comprobar PastEvaluation pasa a "pasado" con severidad tras sincronizar. Curl de 4 endpoints nuevos (`POST /api/portal/assessment`, `GET /api/portal/token/:token`, `GET/POST /api/portal/assessment/:token`) contra Supabase real.
- **PSI-25**: flujo E2E completo con Supabase real — generar recordatorio (endpoint
  manual o `runReminderSweep`), abrir link `/p/<token>` en navegador, confirmar/cancelar,
  verificar reflejo en agenda del profesional + `audit_logs`/`notifications` + marca
  `reminder_sent` en `portal_tokens`. Recorrido visual del aviso de privacidad. Nota de
  despliegue pendiente (no bloqueante): rate-limit in-memory sin `app.set("trust proxy", 1)`
  — si se despliega tras proxy inverso, activar para que `req.ip` sea real del paciente
  (documentar en checklist).
- **PSI-21**: recorrido visual en navegador (botón "Evaluación guiada" en ficha,
  completar flujo de depresión con PHQ-9=18 e ítem9=2, verificar banner de riesgo,
  gate de cierre y resultado en `audit_logs`). 2 BAJA anotadas (no bloqueantes):
  (1) `useDecisionFlow` recalcula recomendación re-derivando rama vs. usar la guardada
  en `FlowRunStep` — lógica duplicada; (2) regla `riesgo_suicida_bdi2` en knowledge
  sin flujo que la dispare (código muerto, relevante para PSI-46).
- **PSI-40**: recorrido visual en navegador (crear factura→emitir→cobrar→corregir
  con motivo→rectificativa). Verificar PDF exenta con mención legal, IVA opcional,
  IRPF, y que rectificativa referencia la original. 4 BAJA anotadas (no bloqueantes):
  rectificativa nace siempre `unpaid` aunque original `paid`; no se puede rectificar
  a importe 0; originales rectificadas desaparecen de export Excel/ficha (traza
  incompleta); rectificativa hereda `dueDate` de original (puede nacer `overdue`).
- **PSI-29**: recorrido visual en navegador (clic en "Preparar sesión" desde cita de
  hoy, comprobar que aparece en <1 s y 5 secciones se cargan con datos reales);
  hallazgo MEDIA anotado (deterioro del briefing diverge de `localDB.checkClinicalDecline`
  cuando penúltima nota sin `evolutionScore > 0`).
- **PSI-20**: recorrido visual en navegador (generación de tabla en informe con datos
  reales de paciente). 2 MEDIA y 2 BAJA notas anotadas: fechas ISO sin formatear
  a es-ES en tabla; dos evaluaciones misma fecha ocultan delta; HTML sin escape
  en celdas; delta sin dirección clínica.

## Bloqueos / pendientes de acción externa

- **Worktree residual en `.claude/worktrees/agent-a1e51b0b29095c3cf`** (rama
  `worktree-agent-a1e51b0b29095c3cf`, base commit `8f5a30b`) con cambios sin comitear
  de PSI-21 (knowledge/, scripts/, src/generated/). Parece intento duplicado/abandonado.
  Pendiente revisión/limpieza manual por el usuario — no tocar ni borrar de momento.
- PSI-2: prueba E2E de recordatorios con cuentas reales Resend/Twilio (requiere
  credenciales del usuario).
- Supabase: backups automáticos + DPA firmado (checklist RGPD de CLAUDE.md).

## Siguiente paso sugerido

PSI-21, PSI-40, PSI-48, PSI-25 y PSI-26 integrados. Próximos candidatos según TICKETS.md (orden de
dependencias + impacto):

1. **PSI-22** (agente IA supervisor senior: hipótesis, formulación, plan; depende
   PSI-21, requiere `aiProcessingConsent`). Fase C pendiente resolución ADR-15/16.
2. **PSI-23** (catálogo intervenciones con evidencia; depende PSI-17).
3. **PSI-24** (sistema de diseño, modo oscuro, paleta de comandos, accesibilidad).
4. **PSI-27** (secuencias automatizadas: post no-show, reactivación, preparación 1ª cita).
5. **PSI-46** (bucle curación: feedback→knowledge/→tests, depende PSI-22).

Del bloque financiero, si se emiten facturas reales: **PSI-41** (Verifactu, legal
pero bloqueado por decisión del usuario en DECISIONES.md) → **PSI-42/43/44**
(panel financiero + gastos + cierre trimestral).
