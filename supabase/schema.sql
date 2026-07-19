-- =============================================================================
-- PsicoGestión — Esquema de base de datos (Supabase / PostgreSQL)
-- =============================================================================
-- Modelo de seguridad: Cifrado en reposo (Supabase) + Row Level Security (RLS).
-- Cada fila pertenece a un usuario (owner_id = auth.uid()). Práctica individual:
-- un único profesional por cuenta, pero el modelo soporta varios de forma aislada.
--
-- Datos de categoría especial (RGPD Art. 9): las notas clínicas, evaluaciones,
-- informes y genogramas quedan protegidos por RLS y nunca son accesibles por otro
-- usuario. La app NO borra historiales: usa baja lógica (status='inactive') y
-- purga sólo cuando vence el periodo de retención configurable (5–25 años).
--
-- Ejecutar en el SQL Editor de Supabase (o con `supabase db push`).
-- =============================================================================

-- Extensiones --------------------------------------------------------------
create extension if not exists "pgcrypto";
-- btree_gist permite combinar igualdad (owner_id) y solapamiento de rangos (&&)
-- en una misma restricción de exclusión (ver appointments más abajo).
create extension if not exists "btree_gist";

-- =============================================================================
-- ENUMS
-- =============================================================================
do $$ begin
  create type patient_status      as enum ('active', 'inactive');
exception when duplicate_object then null; end $$;

do $$ begin
  create type appointment_status  as enum ('scheduled', 'in_progress', 'completed', 'canceled', 'no_show');
exception when duplicate_object then null; end $$;

-- Migración idempotente: añade 'no_show' si el tipo ya existía sin él (despliegues previos).
alter type appointment_status add value if not exists 'no_show';

do $$ begin
  create type invoice_status      as enum ('unpaid', 'paid', 'overdue');
exception when duplicate_object then null; end $$;

-- Migración idempotente: añade 'draft' si el tipo ya existía sin él (despliegues previos).
-- No puede ir dentro de un bloque transaccional (do $$): sentencia suelta.
alter type invoice_status add value if not exists 'draft';

do $$ begin
  create type payment_method      as enum ('transfer', 'cash', 'card', 'bizum');
exception when duplicate_object then null; end $$;

do $$ begin
  create type report_type         as enum ('evaluation', 'extension', 'progress');
exception when duplicate_object then null; end $$;

do $$ begin
  create type notification_channel as enum ('email', 'whatsapp', 'system');
exception when duplicate_object then null; end $$;

do $$ begin
  create type notification_status  as enum ('sent', 'pending', 'failed', 'blocked_no_consent');
exception when duplicate_object then null; end $$;

-- PSI-27: nuevas notificaciones de secuencias automatizadas
alter type notification_type add value if not exists 'no_show_reengagement';
alter type notification_type add value if not exists 'patient_reactivation';
alter type notification_type add value if not exists 'first_appointment_prep';

-- =============================================================================
-- TRIGGER genérico: actualizar updated_at
-- =============================================================================
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- =============================================================================
-- AJUSTES DE LA CONSULTA (uno por usuario)
-- Incluye la política de retención configurable.
-- =============================================================================
create table if not exists app_settings (
  user_id              uuid primary key references auth.users(id) on delete cascade,
  -- Retención legal: mínimo 5 años (Ley 41/2002). Configurable hasta 25
  -- (p. ej. requisito de la Región de Murcia). Se valida en BD.
  retention_years      int  not null default 5 check (retention_years between 5 and 25),
  session_duration_min int  not null default 50 check (session_duration_min between 15 and 180),
  clinic_name          text,
  collegiate_number    text,
  -- Precio por defecto de la sesión (€), usado por la facturación automática.
  default_session_price numeric(10,2) not null default 60,
  -- Horario laboral de la consulta (rejilla de la agenda).
  work_day_start_hour int not null default 9  check (work_day_start_hour between 0 and 23),
  work_day_end_hour   int not null default 20 check (work_day_end_hour between 1 and 24),
  -- Días laborables: 0=domingo ... 6=sábado. Por defecto lunes-viernes.
  work_days            int[] not null default '{1,2,3,4,5}',
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
alter table app_settings add column if not exists default_session_price numeric(10,2) not null default 60;
alter table app_settings add column if not exists work_day_start_hour int not null default 9;
alter table app_settings add column if not exists work_day_end_hour   int not null default 20;
alter table app_settings add column if not exists work_days            int[] not null default '{1,2,3,4,5}';
-- Nombres de los campos personalizables de la ficha de paciente (antes solo en localStorage).
alter table app_settings add column if not exists custom_field_keys    jsonb not null default '["Motivo de Consulta","Antecedentes Médicos","Objetivos Terapéuticos","Historial de Terapias"]'::jsonb;
-- PSI-27: secuencias de mensajes automatizados (plantillas + configuración)
alter table app_settings add column if not exists sequences jsonb;
alter table app_settings add column if not exists calendar_secret text;
drop trigger if exists trg_app_settings_updated on app_settings;
create trigger trg_app_settings_updated before update on app_settings
  for each row execute function set_updated_at();

-- =============================================================================
-- PACIENTES
-- =============================================================================
create table if not exists patients (
  id                        text primary key default gen_random_uuid()::text,
  owner_id                  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name                      text not null,
  email                     text,
  phone                     text,
  date_of_birth             date,
  gender                    text,
  dni                       text,
  status                    patient_status not null default 'active',
  adherence                 text check (adherence in ('Alta','Media','Baja')),
  -- Si es true, `adherence` fue fijada a mano y no se sobrescribe con el cálculo automático.
  adherence_manual          boolean not null default false,
  custom_fields             jsonb not null default '{}'::jsonb,
  past_evaluations          jsonb not null default '[]'::jsonb,
  diagnoses                 jsonb not null default '[]'::jsonb,
  -- Consentimiento PARA ENVÍO DE NOTIFICACIONES (email/WhatsApp).
  -- No condiciona la creación de notas clínicas.
  notification_consent      boolean not null default false,
  notification_consent_date timestamptz,
  -- Consentimiento EXPLÍCITO para procesamiento con IA (Google Gemini).
  -- Sin él no se envían datos del paciente a la IA (RGPD, base legal).
  ai_processing_consent      boolean not null default false,
  ai_processing_consent_date timestamptz,
  -- Consentimiento informado de TRATAMIENTO psicológico (obligatorio, distinto
  -- de notificaciones/IA). Ley 41/2002 / Código Deontológico art. 25.
  treatment_consent          boolean not null default false,
  treatment_consent_date     timestamptz,
  -- Contacto de emergencia y tutor legal (menores): { name, phone, relationship }.
  emergency_contact          jsonb,
  legal_guardian             jsonb,
  -- Alertas de riesgo clínico activas (p. ej. "Riesgo autolítico").
  risk_flags                 jsonb not null default '[]'::jsonb,
  -- Plan de tratamiento: objetivos con estado (pendiente/en_curso/logrado).
  treatment_objectives       jsonb not null default '[]'::jsonb,
  -- Entrevista inicial estructurada (anamnesis) del subapartado Evaluación.
  initial_interview          jsonb,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);
drop trigger if exists trg_patients_updated on patients;
create trigger trg_patients_updated before update on patients
  for each row execute function set_updated_at();
create index if not exists idx_patients_owner on patients(owner_id);
-- Migración idempotente para despliegues previos (añade columnas si faltan).
alter table patients add column if not exists ai_processing_consent      boolean not null default false;
alter table patients add column if not exists ai_processing_consent_date timestamptz;
alter table patients add column if not exists treatment_consent          boolean not null default false;
alter table patients add column if not exists treatment_consent_date     timestamptz;
alter table patients add column if not exists adherence_manual           boolean not null default false;
alter table patients add column if not exists emergency_contact          jsonb;
alter table patients add column if not exists legal_guardian             jsonb;
alter table patients add column if not exists risk_flags                 jsonb not null default '[]'::jsonb;
alter table patients add column if not exists treatment_objectives       jsonb not null default '[]'::jsonb;
alter table patients add column if not exists initial_interview          jsonb;
alter table patients add column if not exists linked_contacts           jsonb not null default '[]'::jsonb;
alter table patients add column if not exists ema_consent              boolean not null default false;
alter table patients add column if not exists ema_consent_date         timestamptz;
alter table patients add column if not exists ema_config               jsonb;

-- =============================================================================
-- CONTACT TASKS — tareas de contacto con profesionales asociados (PSI-28)
-- =============================================================================
create table if not exists contact_tasks (
  id                    text primary key default gen_random_uuid()::text,
  owner_id              uuid not null default auth.uid() references auth.users(id) on delete cascade,
  patient_id            text not null references patients(id) on delete cascade,
  patient_name          text not null,
  linked_contact_id     text not null, -- índice en Patient.linkedContacts
  linked_contact_name   text not null,
  linked_contact_phone  text,
  linked_contact_email  text,
  reason                text not null check (reason in ('psychometric_decline','phq9_item9','clinical_risk')),
  priority              text not null check (priority in ('high','normal')) default 'normal',
  status                text not null check (status in ('pending','contacted','dismissed')) default 'pending',
  created_at            timestamptz not null default now(),
  resolved_at           timestamptz,
  notes                 text
);
create index if not exists idx_ct_owner on contact_tasks(owner_id, created_at desc);
create index if not exists idx_ct_patient on contact_tasks(owner_id, patient_id);
create index if not exists idx_ct_status on contact_tasks(owner_id, status);

-- =============================================================================
-- REFERRAL AUDIT — auditoría de informes de derivación enviados (PSI-28)
-- =============================================================================
create table if not exists referral_audit (
  id              text primary key default gen_random_uuid()::text,
  owner_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  patient_id      text not null references patients(id) on delete cascade,
  patient_name   text not null,
  recipient_name text not null,
  recipient_role text,
  recipient_email text,
  recipient_phone text,
  reason         text not null,
  consent_date   timestamptz not null,
  pdf_filename   text not null,
  generated_by   text not null,
  created_at     timestamptz not null default now()
);
create index if not exists idx_ra_owner on referral_audit(owner_id, created_at desc);
create index if not exists idx_ra_patient on referral_audit(owner_id, patient_id);

-- =============================================================================
-- NOTAS CLÍNICAS (SOAP / texto libre) — categoría especial
-- =============================================================================
create table if not exists session_notes (
  id               text primary key default gen_random_uuid()::text,
  owner_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  patient_id       text not null references patients(id) on delete cascade,
  date             date not null,
  duration_minutes int  not null default 50,
  title            text not null,
  content          text not null default '',
  -- Cifrado AES-GCM en cliente: si encrypted=true, content es ciphertext hex e iv es el vector de inicialización.
  encrypted        boolean not null default false,
  iv               text,
  evolution_score  int  check (evolution_score between 1 and 10),
  tags             jsonb not null default '[]'::jsonb,
  -- Adendas fechadas (correcciones/ampliaciones). La nota original nunca se edita.
  addenda          jsonb not null default '[]'::jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
-- Migración idempotente para despliegues previos.
alter table session_notes add column if not exists encrypted boolean not null default false;
alter table session_notes add column if not exists iv text;
alter table session_notes add column if not exists addenda jsonb not null default '[]'::jsonb;
drop trigger if exists trg_notes_updated on session_notes;
create trigger trg_notes_updated before update on session_notes
  for each row execute function set_updated_at();
create index if not exists idx_notes_patient on session_notes(patient_id);
create index if not exists idx_notes_owner on session_notes(owner_id);

-- =============================================================================
-- CITAS / AGENDA
-- =============================================================================
create table if not exists appointments (
  id                   text primary key default gen_random_uuid()::text,
  owner_id             uuid not null default auth.uid() references auth.users(id) on delete cascade,
  patient_id           text not null references patients(id) on delete cascade,
  patient_name         text not null,
  date                 date not null,
  time                 text not null,           -- HH:MM
  duration_minutes     int  not null default 50,
  status               appointment_status not null default 'scheduled',
  notification_sent    boolean not null default false,
  -- Recordatorio automático 24-48h antes, enviado por el scheduler del servidor.
  reminder_sent        boolean not null default false,
  notify_email         boolean not null default false,
  notify_whatsapp      boolean not null default false,
  notes                text,
  clinical_note_id     text references session_notes(id) on delete set null,
  -- Serie de citas recurrentes (id compartido por todas las ocurrencias generadas juntas).
  recurrence_id        text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
alter table appointments add column if not exists reminder_sent boolean not null default false;
alter table appointments add column if not exists recurrence_id text;
drop trigger if exists trg_appointments_updated on appointments;
create trigger trg_appointments_updated before update on appointments
  for each row execute function set_updated_at();
create index if not exists idx_appointments_owner on appointments(owner_id);
create index if not exists idx_appointments_date on appointments(owner_id, date);

-- Bloqueo ESTRICTO de solapamientos a nivel de BD (regla de negocio #4).
-- Garantiza que, incluso ante peticiones concurrentes, un mismo profesional
-- (owner_id) no pueda tener dos citas ACTIVAS cuyos tramos horarios se pisen.
-- El intervalo se calcula a partir de date + time (HH:MM) y duration_minutes.
-- Las citas canceladas o realizadas no ocupan agenda (no entran en la restricción).
-- Nota: si ya existen solapamientos en los datos, este ALTER fallará; resuélvelos
-- antes de aplicarlo. La validación equivalente en cliente está en utils/scheduling.ts.
alter table appointments drop constraint if exists prevent_overlapping_appointments;
alter table appointments
  add constraint prevent_overlapping_appointments
  exclude using gist (
    owner_id with =,
    tsrange(
      date + "time"::time,
      date + "time"::time + make_interval(mins => duration_minutes)
    ) with &&
  )
  where (status in ('scheduled', 'in_progress'));

-- =============================================================================
-- FACTURAS
-- =============================================================================
create table if not exists invoices (
  id              text primary key default gen_random_uuid()::text,
  owner_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  patient_id      text not null references patients(id) on delete cascade,
  patient_name    text not null,
  invoice_number  text not null,
  issue_date      date not null,
  due_date        date,
  items           jsonb not null default '[]'::jsonb,
  subtotal        numeric(10,2) not null default 0,
  tax_rate        numeric(5,2) not null default 0,
  total           numeric(10,2) not null default 0,
  status          invoice_status not null default 'unpaid',
  payment_method  payment_method,
  payment_date    date,
  -- Cita origen si la factura se generó automáticamente al completar la sesión.
  appointment_id  text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
alter table invoices add column if not exists appointment_id text;
-- PSI-40: facturación legal española (serie, rectificativas, exención IVA, retención IRPF).
alter table invoices add column if not exists series text;
alter table invoices add column if not exists rectifies text;
alter table invoices add column if not exists rectified_by text;
alter table invoices add column if not exists rectification_reason text;
alter table invoices add column if not exists legal_note text;
alter table invoices add column if not exists withholding_rate numeric(5,2);
drop trigger if exists trg_invoices_updated on invoices;
create trigger trg_invoices_updated before update on invoices
  for each row execute function set_updated_at();
create index if not exists idx_invoices_owner on invoices(owner_id);

-- =============================================================================
-- GASTOS DEDUCIBLES (PSI-43)
-- =============================================================================
create type expense_category as enum (
  'consultancy_rent',
  'collegiate_fee',
  'rc_insurance',
  'training_supervision',
  'autonomous_fee',
  'software',
  'material',
  'travel',
  'other'
);

create table if not exists expenses (
  id              text primary key default gen_random_uuid()::text,
  owner_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date            date not null,
  concept         text not null,
  category        expense_category not null,
  amount          numeric(10,2) not null default 0,
  attachment_path text,
  attachment_name text,
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
drop trigger if exists trg_expenses_updated on expenses;
create trigger trg_expenses_updated before update on expenses
  for each row execute function set_updated_at();
create index if not exists idx_expenses_owner on expenses(owner_id);
create index if not exists idx_expenses_date on expenses(date);

-- =============================================================================
-- BONOS DE SESIONES (PSI-45)
-- =============================================================================
create table if not exists session_packs (
  id                 text primary key default gen_random_uuid()::text,
  owner_id           uuid not null default auth.uid() references auth.users(id) on delete cascade,
  patient_id         text not null,
  patient_name       text not null,
  total_sessions     integer not null check (total_sessions > 0),
  sessions_remaining  integer not null check (sessions_remaining >= 0 and sessions_remaining <= total_sessions),
  total_paid         numeric(10,2) not null default 0,
  purchase_date      date not null,
  status             text not null default 'active' check (status in ('active', 'exhausted', 'cancelled')),
  invoice_id         text,
  expires_at         date,
  created_at         timestamptz not null default now()
);
create index if not exists idx_session_packs_owner on session_packs(owner_id);
create index if not exists idx_session_packs_patient on session_packs(patient_id);

-- =============================================================================
-- LISTA DE ESPERA (PSI-49)
-- =============================================================================
create table if not exists waitlist (
  id                  text primary key default gen_random_uuid()::text,
  owner_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  patient_id          text not null,
  patient_name        text not null,
  preferred_days      integer[] not null default '{0,1,2,3,4,5,6}',
  preferred_hours     integer[] not null default '{}',
  priority            integer not null default 2 check (priority between 1 and 3),
  status              text not null default 'waiting' check (status in ('waiting', 'offered', 'accepted', 'expired', 'removed')),
  last_offer_token_id text,
  notes               text,
  meta                jsonb default '{}',
  created_at          timestamptz not null default now()
);
create index if not exists idx_waitlist_owner on waitlist(owner_id);
create index if not exists idx_waitlist_patient on waitlist(patient_id);
create index if not exists idx_waitlist_status on waitlist(status);

-- =============================================================================
-- INFORMES CLÍNICOS
-- =============================================================================
create table if not exists reports (
  id            text primary key default gen_random_uuid()::text,
  owner_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  patient_id    text not null references patients(id) on delete cascade,
  patient_name  text not null,
  date          date not null,
  type          report_type not null,
  title         text not null,
  content       text not null default '',
  is_draft      boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
drop trigger if exists trg_reports_updated on reports;
create trigger trg_reports_updated before update on reports
  for each row execute function set_updated_at();
create index if not exists idx_reports_owner on reports(owner_id);

-- =============================================================================
-- PLANTILLAS DE INFORME
-- =============================================================================
create table if not exists templates (
  id          text primary key default gen_random_uuid()::text,
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  description text,
  type        text not null,
  content     text not null default '',
  is_custom   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
drop trigger if exists trg_templates_updated on templates;
create trigger trg_templates_updated before update on templates
  for each row execute function set_updated_at();
create index if not exists idx_templates_owner on templates(owner_id);

-- =============================================================================
-- NOTIFICACIONES DEL SISTEMA
-- =============================================================================
create table if not exists notifications (
  id             text primary key default gen_random_uuid()::text,
  owner_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipient_type text not null check (recipient_type in ('patient','doctor')),
  recipient_name text,
  message        text not null,
  type           text not null,
  channel        notification_channel not null default 'system',
  status         notification_status not null default 'sent',
  date           timestamptz not null default now(),
  created_at     timestamptz not null default now()
);
create index if not exists idx_notifications_owner on notifications(owner_id);

-- =============================================================================
-- PORTAL DEL PACIENTE — tokens de un solo uso (PSI-25)
-- =============================================================================
-- El token es un secreto opaco (no la PK) que autoriza al paciente, SIN sesión
-- Supabase, a confirmar/cancelar/pedir cambio de UNA cita concreta desde el
-- link del recordatorio. Lo genera el servidor (service key) al enviar el
-- recordatorio; el cliente solo lo lee (pull) para reflejar estado en la
-- agenda. `purpose` queda abierto en texto (sin enum) para futuros usos
-- (PSI-26 "assessment", PSI-34 "ema", PSI-37 "consent") sin nueva migración.
create table if not exists portal_tokens (
  id             text primary key default gen_random_uuid()::text,
  owner_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  token          text not null unique,               -- secreto opaco (32B base64url)
  patient_id     text not null references patients(id) on delete cascade,
  appointment_id text references appointments(id) on delete cascade,
  purpose        text not null default 'appointment_confirm', -- abierto: assessment, ema, consent…
  expires_at     timestamptz not null,
  used_at        timestamptz,                         -- null = sin usar
  action         text,                                -- confirm|cancel|reschedule (null hasta usar)
  created_at     timestamptz not null default now()
);
create index if not exists idx_portal_tokens_owner on portal_tokens(owner_id);
create index if not exists idx_portal_tokens_token on portal_tokens(token);

-- Additive (PSI-26): metadatos del instrumento autoadministrable y su
-- resultado calculado. Nullable — los tokens de `appointment_confirm` (PSI-25)
-- nunca la usan y siguen funcionando sin ella.
alter table portal_tokens add column if not exists meta jsonb;

-- =============================================================================
-- EMA — Ecological Momentary Assessment (PSI-34)
-- Check-ins diarios entre sesiones del paciente, sin login (token de portal).
-- Una entrada por fecha (el paciente solo puede enviar una al día).
-- Los campos free_text son categoria especial RGPD Art. 9: NUNCA en logs.
-- =============================================================================
create table if not exists ema_entries (
  id          text primary key default gen_random_uuid()::text,
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  patient_id  text not null references patients(id) on delete cascade,
  date        text not null,                              -- YYYY-MM-DD
  mood        integer not null check (mood between 1 and 10),
  sleep       numeric(4,1) check (sleep between 0 and 24),
  anxiety     integer check (anxiety between 1 and 10),
  free_text   text,
  created_at  timestamptz not null default now(),
  unique (patient_id, date)  -- un solo check-in por día y paciente
);
create index if not exists idx_ema_owner    on ema_entries(owner_id, created_at desc);
create index if not exists idx_ema_patient  on ema_entries(owner_id, patient_id);
create index if not exists idx_ema_patient_date on ema_entries(owner_id, patient_id, date);

-- =============================================================================
-- GENOGRAMAS (uno por paciente)
-- =============================================================================
create table if not exists genograms (
  patient_id text primary key references patients(id) on delete cascade,
  owner_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nodes      jsonb not null default '[]'::jsonb,
  links      jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
drop trigger if exists trg_genograms_updated on genograms;
create trigger trg_genograms_updated before update on genograms
  for each row execute function set_updated_at();

-- =============================================================================
-- REGISTRO DE AUDITORÍA (RAT / accesos a historiales)
-- =============================================================================
create table if not exists audit_logs (
  id           text primary key default gen_random_uuid()::text,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  patient_id   text,
  patient_name text,
  action       text not null,
  details      text,
  timestamp    timestamptz not null default now()
);
create index if not exists idx_audit_owner on audit_logs(owner_id, timestamp desc);

-- =============================================================================
-- SUGGESTION FEEDBACK — retroalimentación del clínico sobre sugerencias IA (PSI-22)
-- =============================================================================
create table if not exists suggestion_feedback (
  id           text primary key,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  patient_id   text not null,
  -- Hash de la sugerencia original para trazabilidad (no es FK, es traceability).
  suggestion_hash text not null,
  -- Qué tipo de elemento se valora.
  target_type  text not null check (target_type in (
    'hypothesis_qualification','proposed_instrument','proposed_anomaly','next_step'
  )),
  -- Id del elemento concreto (hipótesis, instrumento, anomalía).
  target_id    text not null,
  verdict      text not null check (verdict in ('aceptado','descartado')),
  -- Razón o corrección del clínico (alimenta PSI-46).
  reason       text,
  timestamp    timestamptz not null default now()
);
create index if not exists idx_sf_owner on suggestion_feedback(owner_id, timestamp desc);
create index if not exists idx_sf_patient on suggestion_feedback(owner_id, patient_id);

-- =============================================================================
-- ROW LEVEL SECURITY — el dueño sólo ve y modifica lo suyo
-- =============================================================================
do $$
declare t text;
begin
  foreach t in array array[
    'app_settings','patients','session_notes','appointments','invoices',
    'reports','templates','notifications','genograms','audit_logs','portal_tokens',
    'suggestion_feedback','contact_tasks','referral_audit','ema_entries'
  ] loop
    execute format('alter table %I enable row level security;', t);
    execute format('drop policy if exists owner_all on %I;', t);
  end loop;
end $$;

-- app_settings usa user_id como clave; el resto usa owner_id.
create policy owner_all on app_settings
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy owner_all on patients
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on session_notes
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on appointments
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on invoices
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on reports
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on templates
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on notifications
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on genograms
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on audit_logs
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on portal_tokens
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on suggestion_feedback
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on contact_tasks
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on referral_audit
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on ema_entries
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- =============================================================================
-- RETENCIÓN: REVISIÓN (no destructiva) de registros vencidos
-- =============================================================================
-- IMPORTANTE: por decisión de producto, la app NUNCA borra datos de forma
-- definitiva. Esta función solo IDENTIFICA pacientes dados de baja ('inactive')
-- cuya antigüedad supera el periodo de retención configurado, para que el
-- profesional los revise y, si procede, los anonimice manualmente desde la app.
-- Los pacientes 'active' nunca aparecen.
create or replace function find_expired_records()
returns table(id text, name text, updated_at timestamptz, retention_years int)
language sql security definer as $$
  select p.id, p.name, p.updated_at, s.retention_years
  from patients p
  join app_settings s on s.user_id = p.owner_id
  where p.status = 'inactive'
    and p.updated_at < now() - make_interval(years => s.retention_years)
  order by p.updated_at asc;
$$;

-- Nota: NO se programa ningún borrado automático. La anonimización es siempre
-- una acción manual y reversible solo hasta confirmarla.
