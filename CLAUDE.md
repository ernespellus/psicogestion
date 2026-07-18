# CLAUDE.md — Clínica Psicológica App (PsicoGestión)

> **Documentación viva del proyecto** (leer antes de tocar código):
> - `docs/ARQUITECTURA.md` — capas, flujo de datos, **invariantes** (§6) y plan de escalado.
> - `docs/DECISIONES.md` — registro ADR: el porqué de cada decisión; no "des-decidir" nada sin nueva entrada.
> - `docs/MANUAL-EXTENSION.md` — recetas paso a paso (nueva entidad, endpoint, vista, proveedor externo) + checklist de cierre.
> - `docs/PLAYBOOK-TICKETS.md` — **plan ejecutable de cada ticket pendiente** (archivos en orden, código gemelo a copiar con `archivo:línea`, trampas, verificación). Leerlo SIEMPRE antes de implementar un PSI-NN.
> - `TICKETS.md` — backlog y estado.

## Descripción del proyecto

Aplicación web de gestión de clínica a pequeña escala para un psicólogo general sanitario
en práctica individual. Gestiona pacientes, agenda de citas, notas clínicas, evaluaciones,
genogramas, informes (con IA) y facturación. Usuario único (el psicólogo).
Datos de salud — cumplimiento RGPD obligatorio.

**Arquitectura: offline-first.** La app funciona 100% en local (caché cifrada en el
navegador) y **sincroniza con Supabase** cuando hay sesión y conexión. Si Supabase no
está configurado, sigue funcionando solo en local.

---

## Stack técnico

| Capa | Tecnología |
|------|-----------|
| Frontend | React 19 + Vite 6 + Tailwind CSS 4 |
| Estado / datos | `localDB` (localStorage) como caché + capa de sync propia |
| Backend | Node.js + Express 4 (un único proceso, sirve API + Vite/estáticos) |
| Base de datos | PostgreSQL (Supabase) con **Row Level Security** |
| Auth | Supabase Auth (email/password, usuario único) |
| Sincronización | Motor propio offline-first (`src/lib/sync.ts`, outbox + pull-merge) |
| IA | Google Gemini (`@google/genai`, `gemini-2.5-flash`) vía backend |
| Email/WhatsApp | Notificaciones simuladas (pendiente integración real, p. ej. Resend) |
| PDF | jsPDF + html2canvas (cifrado nativo por contraseña) |
| Excel | `xlsx-populate` (build de navegador, protegido por contraseña) |
| Editor informes | TipTap |

> Nota: el modelo de seguridad elegido es **cifrado en reposo de Supabase + RLS**
> (no E2E). El gate de clave maestra (`EncryptedDataGate`) cifra además las notas en
> la caché local del navegador con AES-GCM (Web Crypto).

---

## Estructura de carpetas (real)

```
gestión-de-psicología-clínica/
├── server.ts                 # Express: proxy IA (Gemini) + retención + sirve Vite/dist
├── index.html
├── src/
│   ├── App.tsx               # Shell, navegación, panel de tareas; arranca el sync
│   ├── types.ts              # Tipos TypeScript (fuente de verdad del modelo)
│   ├── components/           # Vistas y componentes (Dashboard, Pacientes, Agenda,
│   │                         #   Facturas, Informes, Genograma, Evaluaciones…)
│   ├── lib/
│   │   ├── supabaseClient.ts # Cliente Supabase (anon key, frontend)
│   │   ├── mappers.ts        # camelCase (app) ↔ snake_case (BD)
│   │   ├── sync.ts           # Motor offline-first (outbox push + pull-merge)
│   │   └── api.ts            # fetch con token de Supabase para endpoints de IA
│   └── utils/
│       ├── localDB.ts        # Caché local (localStorage) + outbox + settings
│       ├── crypto.ts         # AES-GCM (Web Crypto) para la caché local
│       ├── protectedExport.ts# Contraseña de export (DNI+iniciales), PDF/Excel
│       └── cie11.ts          # Catálogo CIE-11
└── supabase/
    ├── schema.sql            # Tablas, enums, RLS, retención (ejecutar en Supabase)
    └── README.md             # Guía de aprovisionamiento
```

---

## Modelos de datos

Fuente de verdad de tipos: **`src/types.ts`**. Esquema de BD: **`supabase/schema.sql`**.
Cada tabla tiene `owner_id = auth.uid()` y RLS (cada usuario solo ve lo suyo).
Las PKs son `text` (los IDs se generan en el cliente para soportar offline-first).

### Patient (`patients`)
- id, name, email, phone, dateOfBirth, gender, dni, status (`active`|`inactive`)
- adherence, customFields (jsonb), pastEvaluations (jsonb), diagnoses (jsonb)
- **notificationConsent / notificationConsentDate** — consentimiento SOLO para envío
  de notificaciones (email/WhatsApp). No condiciona la creación de notas.

### SessionNote (`session_notes`)
- id, patientId (FK), date, durationMinutes, title, content, evolutionScore (1-10), tags
- Categoría especial (RGPD Art. 9). En la caché local se cifra con AES-GCM.

### Appointment (`appointments`)
- id, patientId (FK), patientName, date, time, durationMinutes
- status (`scheduled`|`in_progress`|`completed`|`canceled`)
- notify_email / notify_whatsapp, notificationSent, clinicalNoteId (FK)

### Invoice (`invoices`)
- id, patientId (FK), invoiceNumber, issueDate, dueDate, items (jsonb)
- subtotal, taxRate, total, status (`unpaid`|`paid`|`overdue`), paymentMethod, paymentDate

### Otros: `reports`, `templates`, `notifications`, `genograms`, `audit_logs`
### Ajustes: `app_settings` (uno por usuario) — **retentionYears (5-25)**, sessionDurationMin…

---

## Reglas de negocio clave

1. **Nunca borrar datos** — los pacientes se dan de baja (`status = 'inactive'`, reversible)
   o se **anonimizan** (PII eliminada, historial conservado). No hay borrado definitivo en la
   app. Historias clínicas conservadas un **mínimo de 5 años** (Ley 41/2002), configurable
   hasta **25** (p. ej. Región de Murcia) en `app_settings.retentionYears`. Superado el
   periodo, `find_expired_records()` solo **avisa** (no borra) para revisión/anonimización manual.
2. **Notas clínicas = categoría especial** (RGPD Art. 9). Protegidas por RLS; nunca en logs.
3. **Un solo usuario autenticado** — sesión válida de Supabase para sincronizar; sin roles.
4. **Agenda sin solapamientos** — (pendiente) validar que no haya dos citas activas en el
   mismo tramo.
5. **Duración de sesión configurable** — por defecto 50 min (`app_settings.sessionDurationMin`).
6. **Consentimiento de notificaciones** — `notificationConsent` solo regula el envío de
   recordatorios email/WhatsApp; sin él se marcan `blocked_no_consent` y no se envían.
   **No bloquea la creación de notas clínicas.**
7. **Exportaciones protegidas** — todo PDF/Excel con datos de paciente se protege con
   contraseña = **3 últimos dígitos del DNI + iniciales** en mayúsculas (ej. `019SMR`).

---

## Sincronización (offline-first)

- Lectura/escritura de la UI siempre contra `localDB` (instantáneo, sin conexión).
- Cada mutación encola una operación en el **outbox** (`localDB.enqueue`).
- `src/lib/sync.ts`: `flushOutbox()` empuja a Supabase y `pullAll()` descarga y mezcla
  (upsert, last-write-wins). Arranca en `App.tsx` tras desbloquear; reintenta cada 30 s,
  al volver `online` y al recuperar foco. Es **no-op** si no hay credenciales/sesión.

---

## Convenciones de código

- Lenguaje: **TypeScript**.
- Componentes React: `PascalCase`; variables/funciones: `camelCase`.
- Endpoints backend: `/api/...`. Errores HTTP con `{ error: string, code: string }`.
- Fechas: ISO 8601 en datos; formatear en frontend (`toLocaleDateString("es-ES")`).
- BD: columnas `snake_case`; conversión centralizada en `src/lib/mappers.ts`.

---

## Variables de entorno (`.env.local`, plantilla en `.env.example`)

```
# IA (solo servidor)
GEMINI_API_KEY=...

# Supabase — públicas (frontend, prefijo VITE_)
VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_ANON_KEY=...

# Supabase — privadas (solo backend, NUNCA con VITE_)
SUPABASE_URL=https://TU-PROYECTO.supabase.co
SUPABASE_SERVICE_KEY=...

APP_URL=http://localhost:3000
PORT=3000
```

---

## Comandos frecuentes

```bash
npm install          # Instalar dependencias
npm run dev          # Express + Vite en http://localhost:3000 (tsx server.ts)
npm run build        # vite build + esbuild del server (dist/)
npm run start        # Servir build de producción (node dist/server.cjs)
npm run lint         # tsc --noEmit (typecheck)
```

Setup de Supabase: ver **`supabase/README.md`** (crear proyecto, ejecutar `schema.sql`,
crear usuario, firmar DPA). Revisión de retención (no destructiva):
`GET /api/retention/review` o `find_expired_records()`.

---

## Seguridad y RGPD — checklist

- [x] Cifrado en reposo (Supabase) + RLS por usuario en todas las tablas
- [x] Notas cifradas en la caché local con AES-GCM (Web Crypto)
- [x] Consentimiento de notificaciones registrado (`notificationConsent`)
- [x] Retención configurable 5–25 años + aviso (no destructivo) de inactivos vencidos
- [x] Ciclo de vida del paciente: baja lógica reversible + anonimización (sin borrado)
- [x] Validación de solapamientos de agenda
- [x] Export de ficha completa (PDF + Excel protegidos) — derecho de acceso
- [x] Auditoría sincronizada a Supabase
- [x] Exportación de informes/fichas a PDF/Excel **protegidos con contraseña**
- [x] Endpoints de IA protegidos con JWT de Supabase (`requireAuth`)
- [x] Logs sin datos de pacientes (`redactError` + test-lint `logSafety.test.ts`, PSI-56)
- [ ] Registro de Actividades de Tratamiento (RAT) documentado
- [ ] Backups automáticos de Supabase activados + DPA firmado
- [x] Validación de solapamientos de agenda en backend (constraint gist en Postgres +
      manejo del rechazo en sync con aviso al profesional, PSI-56)

---

## Roadmap pendiente

- [x] Integración real de recordatorios (email Resend / WhatsApp Twilio) respetando consentimiento (PSI-2; falta prueba E2E con proveedor).
- [x] UI de login con Supabase Auth (`LoginView`, gate de sesión antes de la clave maestra) (PSI-3).
- [x] Pasar componentes grandes (PatientDetailsPage, ReportGenerator) a subcomponentes (PSI-10).
  - PatientDetailsPage: `src/components/patient-details/` (InvoicePrintModal, ReportPreviewModal,
    DocumentsTab, PatientAppointmentsTable, PatientEvaluationsTable, ClinicalNotesList, PatientAuditLog) → 2494→1798 líneas.
  - ReportGenerator: `src/components/report-generator/` (ReportHistoryList, TemplatePreviewModal, AiConsentModal) → 1451→1255 líneas.
- [x] Tests (crypto, localDB/outbox, scheduling, protectedExport, mappers) con Vitest (PSI-8).
- [x] Consentimiento explícito de IA + alternativa local (PSI-1). Indicador de sync (PSI-4).
- [x] Propagación de borrados en sync + realtime opcional (PSI-5). Revisión de retención en UI (PSI-6).
- [x] Estadísticas reales del dashboard (PSI-7). Rotación de clave maestra (PSI-11). Code-splitting (PSI-9).
- [x] Sync de notas cifradas con iv/encrypted (columnas en BD); el pull respeta ops pendientes del outbox; ops con >10 fallos se descartan (PSI-12).
- [x] Recordatorios automáticos 24-48h antes vía scheduler del server (`runReminderSweep`, cada hora, respeta consentimiento, marca `reminder_sent`) (PSI-13).
- [x] Facturación automática al completar cita (`src/utils/billing.ts`, idempotente por `appointmentId`, precio en `app_settings.default_session_price`) + estado `overdue` calculado a diario (PSI-14).
- [x] Agendado en un clic de la siguiente sesión (sugerencia predictiva al completar cita) y alerta de deterioro clínico (caída ≥3 en `evolutionScore`) (PSI-15).
- [x] **Siguiente sesión:** mejoras del módulo de Evaluaciones y Baremos — ver `TICKETS.md` (PSI-16 fixes, PSI-17 catálogo de instrumentos + resultados estructurados, PSI-18 gráfica/alerta, PSI-19 vencidas/re-test, PSI-20 `{{evaluaciones}}` en informes).
- [x] Escalas psicométricas auto-administrables (PHQ-9/GAD-7) con link tokenizado y corrección automática → formalizado como **PSI-26**.
- [x] Portal mínimo del paciente: confirmar/cancelar cita vía token de un solo uso → formalizado como **PSI-25**.
- [ ] Notas asistidas por IA (dictado → estructura SOAP vía Gemini, con `aiProcessingConsent`) → formalizado como **PSI-30**.
- [ ] UI de ajustes para `defaultSessionPrice` → incluido en **PSI-31**.
- [ ] **Nuevos bloques en `TICKETS.md` (2026-07-06, ampliado 2026-07-10):** apoyo a la
  decisión clínica basada en evidencia (PSI-21 flujos deterministas + banderas rojas,
  PSI-22 agente IA supervisor senior, PSI-23 intervenciones y tareas, PSI-46 bucle de
  aprendizaje feedback→curación→`knowledge/`, PSI-47 supervisor formativo bidireccional,
  PSI-48 triaje híbrido motivo de consulta→síntomas→flujos [ADR-15/16];
  contenido clínico en `knowledge/`, fuente única compartida con la skill
  `psico-supervisor` de Claude Code), UI/sistema de diseño (PSI-24), portal del paciente
  (PSI-25/26), automatización de comunicaciones a pacientes y profesionales asociados
  (PSI-27/28) y eficiencia en consulta (PSI-29 briefing, PSI-30 SOAP, PSI-31
  micro-herramientas).
- [ ] **Bloque visionario (PSI-32 → PSI-39):** measurement-based care — trayectorias de
  respuesta esperada y alerta "not on track" (PSI-32), predicción de abandono explicable
  (PSI-33), EMA diaria (PSI-34), analítica de la propia práctica (PSI-35), formulación
  visual de caso (PSI-36), consentimientos firmados en portal (PSI-37), portabilidad
  FHIR + contingencia digital (PSI-38), psicoeducación (PSI-39).
- [ ] **Bloque financiero España (PSI-40 → PSI-45):** facturación legal por defecto —
  exención IVA sanitaria, numeración correlativa, rectificativas (PSI-40 🔴), Verifactu
  (PSI-41 🔴, cumplimiento legal), panel financiero sin jerga + calendario fiscal
  (PSI-42), gastos deducibles y libro registro (PSI-43), paquete trimestral para la
  gestoría (PSI-44), bonos/impagos/cobros (PSI-45).

---

## Constitución de agentes (fábrica de tickets)

Sistema multiagente montado 2026-07-12 (skill `/fabrica`): orquestador + `arquitecto`,
`implementador`, `verificador`, `revisor`, `documentalista`. Pipeline por ticket:
SELECCIÓN → DISEÑO (solo `modelo: opus`) → IMPLEMENTACIÓN (worktree) → VERIFICACIÓN →
REVISIÓN → INTEGRACIÓN + MEMORIA. Uso: `/fabrica PSI-NN` o `/fabrica fase N` (ver `PLAN.md`).

**Mapa de memoria** (bus entre agentes — nada se re-explica por chat):
- `docs/state.md` — estado vivo: leer SIEMPRE antes de tocar código; el documentalista
  lo actualiza al cerrar cada ticket.
- `docs/ARQUITECTURA.md` y `docs/DECISIONES.md` son las fuentes reales de arquitectura
  y ADRs (`docs/architecture.md` y `docs/decisions.md` son solo redirecciones).
- `TICKETS.md` (qué) + `docs/PLAYBOOK-TICKETS.md` (cómo) → al ejecutar un ticket se
  materializa en `tickets/PSI-NN.md` desde `tickets/_plantilla.md`.

**Reglas (todos los agentes):**
1. **Nunca inventar** APIs, columnas, tipos ni comportamientos — verificar leyendo
   (`src/types.ts`, `supabase/schema.sql`, el código gemelo del playbook) antes de afirmar.
2. **El ticket es el contrato**: nada fuera de su alcance; lo descubierto de más se anota
   en `docs/state.md`, no se implementa.
3. Nada está "hecho" sin pasar sus **criterios de aceptación con evidencia** (comando,
   test o interacción real). `npm run lint` y `npm test` en verde siempre.
4. Leer `docs/state.md` antes de tocar código; actualizar la memoria al terminar.
5. **Contexto mínimo por subagente**: id del ticket + punteros a docs, nunca la
   conversación entera.
6. **Invariantes del dominio (datos de salud, RGPD):**
   - Nunca borrar datos de pacientes: baja lógica o anonimización; la retención solo avisa.
   - Notas clínicas (Art. 9 RGPD) jamás en logs, mensajes de error, commits ni salidas de
     agentes en claro.
   - Cálculos deterministas (correcciones psicométricas, facturación, fechas de retención)
     nunca los hace el LLM: siempre código en `src/utils/`.
   - Toda exportación con datos de paciente sale protegida con contraseña (regla 7 de negocio).
   - IA externa (Gemini) solo con `aiProcessingConsent` y vía backend autenticado.

**Escalado al usuario** (parar y preguntar): credenciales/servicios externos, gate fallido
2 veces, ticket ambiguo o que contradice `DECISIONES.md`, acciones destructivas o con coste.

---

*Actualizado: 2026-07-12 | Arquitectura real: React 19 + Express + Supabase (RLS) offline-first | Fábrica multiagente activa.*
