/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Conversión entre los tipos de la app (camelCase) y las filas de Supabase
// (snake_case). Mantiene un único punto donde vive el mapeo de columnas.

import {
  Patient, SessionNote, Appointment, Invoice, ClinicalReport,
  ClinicalTemplate, SystemNotification, Genogram, AuditLogEntry, PortalToken,
  SuggestionFeedback, AppSettings, SequenceSettings, ContactTask, ReferralAuditEntry,
  EmaEntry, Expense, ExpenseCategory, SessionPack,
} from "../types";

export type SyncTable =
  | "patients" | "session_notes" | "appointments" | "invoices"
  | "reports" | "templates" | "notifications" | "genograms" | "audit_logs"
  | "portal_tokens" | "suggestion_feedback" | "contact_tasks" | "referral_audit"
  | "ema_entries" | "expenses" | "session_packs";

// --- Patients ---------------------------------------------------------------
export const patientToRow = (p: Patient) => ({
  id: p.id,
  name: p.name,
  email: p.email || null,
  phone: p.phone || null,
  date_of_birth: p.dateOfBirth || null,
  gender: p.gender || null,
  dni: p.dni || null,
  status: p.status,
  adherence: p.adherence || null,
  adherence_manual: p.adherenceManual ?? false,
  custom_fields: p.customFields || {},
  past_evaluations: p.pastEvaluations || [],
  diagnoses: p.diagnoses || [],
  notification_consent: p.notificationConsent ?? false,
  notification_consent_date: p.notificationConsentDate || null,
  ai_processing_consent: p.aiProcessingConsent ?? false,
  ai_processing_consent_date: p.aiProcessingConsentDate || null,
  treatment_consent: p.treatmentConsent ?? false,
  treatment_consent_date: p.treatmentConsentDate || null,
  ema_consent: p.emaConsent ?? false,
  ema_consent_date: p.emaConsentDate || null,
  ema_config: p.emaConfig || null,
  emergency_contact: p.emergencyContact || null,
  legal_guardian: p.legalGuardian || null,
  linked_contacts: p.linkedContacts || [],
  risk_flags: p.riskFlags || [],
  treatment_objectives: p.treatmentObjectives || [],
  initial_interview: p.initialInterview || null,
});

export const rowToPatient = (r: any): Patient => ({
  id: r.id,
  name: r.name,
  email: r.email ?? "",
  phone: r.phone ?? "",
  dateOfBirth: r.date_of_birth ?? "",
  gender: r.gender ?? "",
  createdAt: r.created_at ?? new Date().toISOString(),
  status: r.status,
  dni: r.dni ?? undefined,
  adherence: r.adherence ?? undefined,
  adherenceManual: r.adherence_manual ?? false,
  customFields: r.custom_fields ?? {},
  pastEvaluations: r.past_evaluations ?? [],
  diagnoses: r.diagnoses ?? [],
  notificationConsent: r.notification_consent ?? false,
  notificationConsentDate: r.notification_consent_date ?? undefined,
  aiProcessingConsent: r.ai_processing_consent ?? false,
  aiProcessingConsentDate: r.ai_processing_consent_date ?? undefined,
  treatmentConsent: r.treatment_consent ?? false,
  treatmentConsentDate: r.treatment_consent_date ?? undefined,
  emaConsent: r.ema_consent ?? false,
  emaConsentDate: r.ema_consent_date ?? undefined,
  emaConfig: r.ema_config ?? undefined,
  emergencyContact: r.emergency_contact ?? undefined,
  legalGuardian: r.legal_guardian ?? undefined,
  linkedContacts: r.linked_contacts ?? [],
  riskFlags: r.risk_flags ?? [],
  treatmentObjectives: r.treatment_objectives ?? [],
  initialInterview: r.initial_interview ?? undefined,
});

// --- Session notes ----------------------------------------------------------
export const noteToRow = (n: SessionNote) => ({
  id: n.id,
  patient_id: n.patientId,
  date: n.date,
  duration_minutes: n.durationMinutes,
  title: n.title,
  content: n.content,
  encrypted: n.encrypted,
  iv: n.iv || null,
  evolution_score: n.evolutionScore || null,
  tags: n.tags || [],
  addenda: n.addenda || [],
});

export const rowToNote = (r: any): SessionNote => ({
  id: r.id,
  patientId: r.patient_id,
  date: r.date,
  durationMinutes: r.duration_minutes ?? 50,
  title: r.title,
  encrypted: r.encrypted ?? false,
  content: r.content ?? "",
  iv: r.iv ?? undefined,
  evolutionScore: r.evolution_score ?? 0,
  tags: r.tags ?? [],
  addenda: r.addenda ?? [],
});

// --- Appointments -----------------------------------------------------------
export const appointmentToRow = (a: Appointment) => ({
  id: a.id,
  patient_id: a.patientId,
  patient_name: a.patientName,
  date: a.date,
  time: a.time,
  duration_minutes: a.durationMinutes,
  status: a.status,
  notification_sent: a.notificationSent,
  reminder_sent: a.reminderSent ?? false,
  notify_email: a.patientNotificationEmail,
  notify_whatsapp: a.patientNotificationWhatsApp,
  notes: a.notes || null,
  clinical_note_id: a.clinicalNoteId || null,
  recurrence_id: a.recurrenceId || null,
});

export const rowToAppointment = (r: any): Appointment => ({
  id: r.id,
  patientId: r.patient_id,
  patientName: r.patient_name,
  date: r.date,
  time: r.time,
  durationMinutes: r.duration_minutes ?? 50,
  status: r.status,
  notificationSent: r.notification_sent ?? false,
  reminderSent: r.reminder_sent ?? false,
  patientNotificationEmail: r.notify_email ?? false,
  patientNotificationWhatsApp: r.notify_whatsapp ?? false,
  notes: r.notes ?? undefined,
  clinicalNoteId: r.clinical_note_id ?? undefined,
  recurrenceId: r.recurrence_id ?? undefined,
});

// --- Invoices ---------------------------------------------------------------
export const invoiceToRow = (i: Invoice) => ({
  id: i.id,
  patient_id: i.patientId,
  patient_name: i.patientName,
  invoice_number: i.invoiceNumber,
  issue_date: i.issueDate,
  due_date: i.dueDate || null,
  items: i.items || [],
  subtotal: i.subtotal,
  tax_rate: i.taxRate,
  total: i.total,
  status: i.status,
  payment_method: i.paymentMethod || null,
  payment_date: i.paymentDate || null,
  appointment_id: i.appointmentId || null,
  series: i.series || null,
  rectifies: i.rectifies || null,
  rectified_by: i.rectifiedBy || null,
  rectification_reason: i.rectificationReason || null,
  legal_note: i.legalNote || null,
  withholding_rate: i.withholdingRate ?? null,
});

export const rowToInvoice = (r: any): Invoice => ({
  id: r.id,
  patientId: r.patient_id,
  patientName: r.patient_name,
  invoiceNumber: r.invoice_number,
  issueDate: r.issue_date,
  dueDate: r.due_date ?? "",
  items: r.items ?? [],
  subtotal: Number(r.subtotal ?? 0),
  taxRate: Number(r.tax_rate ?? 0),
  total: Number(r.total ?? 0),
  status: r.status,
  paymentMethod: r.payment_method ?? undefined,
  paymentDate: r.payment_date ?? undefined,
  appointmentId: r.appointment_id ?? undefined,
  series: r.series ?? undefined,
  rectifies: r.rectifies ?? undefined,
  rectifiedBy: r.rectified_by ?? undefined,
  rectificationReason: r.rectification_reason ?? undefined,
  legalNote: r.legal_note ?? undefined,
  withholdingRate: r.withholding_rate != null ? Number(r.withholding_rate) : undefined,
});

// --- Expenses (PSI-43) -------------------------------------------------------

export const expenseToRow = (e: Expense) => ({
  id: e.id,
  date: e.date,
  concept: e.concept,
  category: e.category,
  amount: e.amount,
  attachment_path: e.attachmentPath || null,
  attachment_name: e.attachmentName || null,
  notes: e.notes || null,
});

export const rowToExpense = (r: any): Expense => ({
  id: r.id,
  date: r.date ? String(r.date) : "",
  concept: r.concept ?? "",
  category: r.category as ExpenseCategory,
  amount: Number(r.amount ?? 0),
  attachmentPath: r.attachment_path ?? undefined,
  attachmentName: r.attachment_name ?? undefined,
  notes: r.notes ?? undefined,
  createdAt: r.created_at ?? "",
  updatedAt: r.updated_at ?? "",
});

// --- Session Packs (PSI-45) --------------------------------------------------

export const sessionPackToRow = (p: SessionPack) => ({
  id: p.id,
  patient_id: p.patientId,
  patient_name: p.patientName,
  total_sessions: p.totalSessions,
  sessions_remaining: p.sessionsRemaining,
  total_paid: p.totalPaid,
  purchase_date: p.purchaseDate,
  status: p.status,
  invoice_id: p.invoiceId ?? null,
  expires_at: p.expiresAt ?? null,
});

export const rowToSessionPack = (r: any): SessionPack => ({
  id: r.id,
  patientId: r.patient_id ?? "",
  patientName: r.patient_name ?? "",
  totalSessions: Number(r.total_sessions ?? 0),
  sessionsRemaining: Number(r.sessions_remaining ?? 0),
  totalPaid: Number(r.total_paid ?? 0),
  purchaseDate: r.purchase_date ?? "",
  status: (r.status as SessionPack["status"]) ?? "active",
  invoiceId: r.invoice_id ?? undefined,
  expiresAt: r.expires_at ?? undefined,
  createdAt: r.created_at ?? "",
});

// --- Reports ----------------------------------------------------------------
export const reportToRow = (r: ClinicalReport) => ({
  id: r.id,
  patient_id: r.patientId,
  patient_name: r.patientName,
  date: r.date,
  type: r.type,
  title: r.title,
  content: r.content,
  is_draft: r.isDraft,
});

export const rowToReport = (r: any): ClinicalReport => ({
  id: r.id,
  patientId: r.patient_id,
  patientName: r.patient_name,
  date: r.date,
  type: r.type,
  title: r.title,
  content: r.content ?? "",
  isDraft: r.is_draft ?? false,
});

// --- Templates --------------------------------------------------------------
export const templateToRow = (t: ClinicalTemplate) => ({
  id: t.id,
  name: t.name,
  description: t.description || null,
  type: t.type,
  content: t.content,
  is_custom: t.isCustom,
});

export const rowToTemplate = (r: any): ClinicalTemplate => ({
  id: r.id,
  name: r.name,
  description: r.description ?? "",
  type: r.type,
  content: r.content ?? "",
  createdAt: r.created_at ?? new Date().toISOString(),
  isCustom: r.is_custom ?? true,
});

// --- Notifications ----------------------------------------------------------
export const notificationToRow = (n: SystemNotification) => ({
  id: n.id,
  recipient_type: n.recipientType,
  recipient_name: n.recipientName || null,
  message: n.message,
  type: n.type,
  channel: n.channel,
  status: n.status,
  date: n.date,
});

export const rowToNotification = (r: any): SystemNotification => ({
  id: r.id,
  recipientType: r.recipient_type,
  recipientName: r.recipient_name ?? "",
  message: r.message,
  type: r.type,
  date: r.date,
  channel: r.channel,
  status: r.status,
});

// --- Genograms --------------------------------------------------------------
export const genogramToRow = (g: Genogram) => ({
  patient_id: g.patientId,
  nodes: g.nodes || [],
  links: g.links || [],
});

export const rowToGenogram = (r: any): Genogram => ({
  patientId: r.patient_id,
  nodes: r.nodes ?? [],
  links: r.links ?? [],
});

// --- Audit logs -------------------------------------------------------------
export const auditToRow = (a: AuditLogEntry) => ({
  id: a.id,
  patient_id: a.patientId || null,
  patient_name: a.patientName || null,
  action: a.action,
  details: a.details || null,
  timestamp: a.timestamp,
});

export const rowToAudit = (r: any): AuditLogEntry => ({
  id: r.id,
  timestamp: r.timestamp ?? new Date().toISOString(),
  patientId: r.patient_id ?? "",
  patientName: r.patient_name ?? "",
  action: r.action,
  details: r.details ?? "",
});

// --- Portal tokens (PSI-25) ---------------------------------------------------
// El cliente solo LEE (pull); no crea/borra tokens en v1 (los genera el
// servidor al enviar el recordatorio), por eso no hay uso de `portalTokenToRow`
// en el outbox — se mantiene por simetría con el resto de mappers y por si
// algún ticket futuro necesita subir cambios desde el cliente.
export const portalTokenToRow = (t: PortalToken) => ({
  id: t.id, token: t.token, patient_id: t.patientId,
  appointment_id: t.appointmentId || null, purpose: t.purpose,
  expires_at: t.expiresAt, used_at: t.usedAt || null, action: t.action || null,
  meta: t.meta ?? null,
});

// El secreto (`token`, un bearer válido para actuar sobre la cita) NUNCA se
// arrastra a la caché local del navegador (hallazgo de revisión, PSI-25): el
// cliente solo necesita saber el estado del token (usado/caducado/acción), no
// el secreto en sí, y no hay ninguna vista que lo consuma. Se redacta aquí,
// en el único punto por el que pasa el pull, en vez de en cada consumidor.
export const rowToPortalToken = (r: any): PortalToken => ({
  id: r.id, token: "", patientId: r.patient_id,
  appointmentId: r.appointment_id ?? undefined, purpose: r.purpose,
  expiresAt: r.expires_at, usedAt: r.used_at ?? undefined,
  action: r.action ?? undefined, createdAt: r.created_at ?? new Date().toISOString(),
  meta: r.meta ?? undefined,
});

// --- Suggestion feedback (PSI-22) -------------------------------------------
export const suggestionFeedbackToRow = (f: SuggestionFeedback) => ({
  id: f.id,
  patient_id: f.patientId,
  suggestion_hash: f.suggestionHash,
  target_type: f.targetType,
  target_id: f.targetId,
  verdict: f.verdict,
  reason: f.reason ?? null,
  timestamp: f.timestamp,
});

export const rowToSuggestionFeedback = (r: any): SuggestionFeedback => ({
  id: r.id,
  patientId: r.patient_id,
  suggestionHash: r.suggestion_hash,
  targetType: r.target_type,
  targetId: r.target_id,
  verdict: r.verdict,
  reason: r.reason ?? undefined,
  timestamp: r.timestamp,
});

// --- AppSettings (PSI-27) -----------------------------------------------------
// La tabla app_settings usa user_id (no owner_id) como clave primaria.
// El campo `sequences` (jsonb) almacena toda la configuración de secuencias.

export const appSettingsToRow = (s: AppSettings): Record<string, any> => ({
  retention_years: s.retentionYears,
  session_duration_min: s.sessionDurationMin,
  clinic_name: s.clinicName ?? null,
  collegiate_number: s.collegiateNumber ?? null,
  default_session_price: s.defaultSessionPrice ?? 60,
  work_day_start_hour: s.workDayStartHour ?? 9,
  work_day_end_hour: s.workDayEndHour ?? 20,
  work_days: s.workDays ?? [1, 2, 3, 4, 5],
  custom_field_keys: s.customFieldKeys ?? [
    "Motivo de Consulta", "Antecedentes Médicos",
    "Objetivos Terapéuticos", "Historial de Terapias",
  ],
  sequences: s.sequences ?? null,
});

export const rowToAppSettings = (r: any): AppSettings => ({
  retentionYears: r.retention_years ?? 5,
  sessionDurationMin: r.session_duration_min ?? 50,
  clinicName: r.clinic_name ?? undefined,
  collegiateNumber: r.collegiate_number ?? undefined,
  defaultSessionPrice: r.default_session_price ?? undefined,
  workDayStartHour: r.work_day_start_hour ?? undefined,
  workDayEndHour: r.work_day_end_hour ?? undefined,
  workDays: r.work_days ?? undefined,
  customFieldKeys: r.custom_field_keys ?? undefined,
  sequences: r.sequences ?? undefined,
});

// --- Contact tasks (PSI-28) ---------------------------------------------------
export const contactTaskToRow = (t: ContactTask) => ({
  id: t.id,
  patient_id: t.patientId,
  patient_name: t.patientName,
  linked_contact_id: t.linkedContactId,
  linked_contact_name: t.linkedContactName,
  linked_contact_phone: t.linkedContactPhone || null,
  linked_contact_email: t.linkedContactEmail || null,
  reason: t.reason,
  priority: t.priority,
  status: t.status,
  created_at: t.createdAt,
  resolved_at: t.resolvedAt || null,
  notes: t.notes || null,
});

export const rowToContactTask = (r: any): ContactTask => ({
  id: r.id,
  patientId: r.patient_id,
  patientName: r.patient_name,
  linkedContactId: r.linked_contact_id,
  linkedContactName: r.linked_contact_name,
  linkedContactPhone: r.linked_contact_phone ?? undefined,
  linkedContactEmail: r.linked_contact_email ?? undefined,
  reason: r.reason,
  priority: r.priority,
  status: r.status,
  createdAt: r.created_at,
  resolvedAt: r.resolved_at ?? undefined,
  notes: r.notes ?? undefined,
});

// --- Referral audit (PSI-28) -------------------------------------------------
export const referralAuditToRow = (a: ReferralAuditEntry) => ({
  id: a.id,
  patient_id: a.patientId,
  patient_name: a.patientName,
  recipient_name: a.recipientName,
  recipient_role: a.recipientRole || null,
  recipient_email: a.recipientEmail || null,
  recipient_phone: a.recipientPhone || null,
  reason: a.reason,
  consent_date: a.consentDate,
  pdf_filename: a.pdfFilename,
  generated_by: a.generatedBy,
  created_at: a.createdAt,
});

export const rowToReferralAudit = (r: any): ReferralAuditEntry => ({
  id: r.id,
  patientId: r.patient_id,
  patientName: r.patient_name,
  recipientName: r.recipient_name,
  recipientRole: r.recipient_role ?? undefined,
  recipientEmail: r.recipient_email ?? undefined,
  recipientPhone: r.recipient_phone ?? undefined,
  reason: r.reason,
  consentDate: r.consent_date,
  pdfFilename: r.pdf_filename,
  generatedBy: r.generated_by,
  createdAt: r.created_at,
});

// --- EMA entries (PSI-34) ----------------------------------------------------
export const emaEntryToRow = (e: EmaEntry) => ({
  id: e.id,
  patient_id: e.patientId,
  date: e.date,
  mood: e.mood,
  sleep: e.sleep ?? null,
  anxiety: e.anxiety ?? null,
  free_text: e.freeText ?? null,
  created_at: e.createdAt,
});

export const rowToEmaEntry = (r: any): EmaEntry => ({
  id: r.id,
  patientId: r.patient_id,
  date: r.date,
  mood: r.mood,
  sleep: r.sleep ?? undefined,
  anxiety: r.anxiety ?? undefined,
  freeText: r.free_text ?? undefined,
  createdAt: r.created_at,
});
