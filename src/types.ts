/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface EvaluationResult {
  instrument: string;
  rawScore: number;
  maxScore?: number;
  severity?: string;
  percentile?: number;
}

/** Un paso ejecutado de un flujo de decisión clínica (PSI-21, ADR-11). */
export interface FlowRunStep {
  stepId: string;
  question?: string;
  instrument?: string;
  /** Respuesta/puntuación introducida en este paso (paso-pregunta o total de instrumento). */
  answer?: string | number;
  /** Ids de criterios diagnósticos que este paso aporta como evidencia (tracker de hipótesis). */
  evidences?: string[];
}

/** Recorrido completo guardado de un flujo de decisión clínica (PSI-21, ADR-11). */
export interface FlowRun {
  flowId: string;
  flowTitle: string;
  /** Versión de `knowledge/` con la que se ejecutó (src/generated/knowledgeVersion.ts). */
  knowledgeVersion: string;
  /** Versión de la fórmula de `hypothesisScore` con la que se calcularon los % (ADR-15). */
  scoreVersion: string;
  steps: FlowRunStep[];
  recommendations?: { text: string; source: string }[];
  hypotheses?: {
    id: string;
    label: string;
    score: number;
    metCriteria: string[];
    missingCriteria: string[];
  }[];
  redFlags?: { id: string; label: string; source: string; action: string }[];
  /** Triaje híbrido de motivo de consulta que precargó este recorrido (PSI-48, ADR-16). */
  triage?: TriageResult;
}

/** Un síntoma confirmado por el clínico en el triaje de motivo de consulta (PSI-48). */
export interface TriageSymptomRef {
  id: string;
  label: string;
  source: "local" | "ia";
  frequency?: string;
  duration?: string;
}

/**
 * Resultado del triaje híbrido de motivo de consulta (PSI-48, ADR-16): solo ids/labels
 * de síntoma confirmados por el clínico + flujos sugeridos. NUNCA el texto del motivo
 * (ya vive en `patient.customFields["Motivo de Consulta"]`) ni datos de notas clínicas.
 */
export interface TriageResult {
  confirmedSymptoms: TriageSymptomRef[];
  suggestedFlows: string[];
  usedAI: boolean;
  knowledgeVersion: string;
}

/** Respuesta a un ítem de la entrevista inicial estructurada (anamnesis). */
export interface InterviewAnswer {
  /** Id del ítem en la plantilla compilada (src/generated/interviewTemplate.ts). */
  itemId: string;
  /** Texto libre, o 0/1 en ítems yesno_notes/number. */
  value?: string | number;
  /** Notas adicionales del ítem (usado en yesno_notes). */
  notes?: string;
  /** "omitted" = omitido conscientemente por decisión clínica (≠ sin responder). */
  status: "answered" | "omitted";
  answeredDate: string; // ISO
}

/**
 * Entrevista inicial estructurada del paciente (anamnesis), guiada por la
 * plantilla compilada desde knowledge/07-entrevista-inicial.md. Las respuestas
 * son datos clínicos: jamás en logs ni audit_logs.
 */
export interface InitialInterview {
  templateId: string;
  /** Versión de knowledge/ con la que se guardó (src/generated/knowledgeVersion.ts). */
  knowledgeVersion: string;
  startedDate: string; // ISO
  /** Fijada al marcar la entrevista como completada (requiere required respondidos u omitidos). */
  completedDate?: string;
  answers: InterviewAnswer[];
}

export interface PastEvaluation {
  id: string;
  patientId: string;
  date: string;
  tests: string;
  status: "pendiente" | "pasado";
  observations?: string;
  description?: string;
  scores?: string;
  /** Resultados estructurados por instrumento (PSI-17). Opcional: las evaluaciones
   *  antiguas solo tienen `tests`/`scores` en texto libre y se siguen mostrando. */
  results?: EvaluationResult[];
  /** Recorrido de un flujo de decisión clínica guardado con esta evaluación (PSI-21, ADR-11). */
  flowRun?: FlowRun;
}

export interface GenogramNode {
  id: string;
  name: string;
  gender: "masculino" | "femenino" | "otro";
  isIndex: boolean;
  isDeceased: boolean;
  birthYear?: string;
  deathYear?: string;
  age?: string;
  role: "paciente" | "padre" | "madre" | "pareja" | "hijo" | "hija" | "hermano" | "hermana" | "abuelo_paterno" | "abuela_paterna" | "abuelo_materno" | "abuela_materna" | "otro";
  x?: number;
  y?: number;
}

export interface GenogramLink {
  id: string;
  from: string;
  to: string;
  type: "matrimonio" | "pareja_no_casada" | "separacion" | "divorcio" | "muy_unidos" | "conflictivo" | "fusionados_conflictivos" | "distante" | "pobre_conflictivo";
  dateLabel?: string;
}

export interface Genogram {
  patientId: string;
  nodes: GenogramNode[];
  links: GenogramLink[];
}

export interface PatientDiagnosis {
  id: string;
  code: string;
  name: string;
  validatedWithTests: boolean;
  testsAdministered?: string[];
  date: string;
  sessionNoteId?: string;
  // Ciclo de vida clínico del diagnóstico. Sin valor se trata como "activo"
  // (compatibilidad con diagnósticos creados antes de este campo).
  status?: "activo" | "remision" | "resuelto";
  closedDate?: string; // fecha de paso a remisión/resuelto
  isPrimary?: boolean; // diagnóstico principal (para informes de prórroga)
}

// Persona de contacto vinculada al paciente (emergencias, tutor legal de menores,
// o profesional asociado: psiquiatra, médico de cabecera…). ADR-13: se extiende
// con role/email para soportar la gestión de derivación sin crear entidad paralela.
export interface LinkedContact {
  name: string;
  phone: string;
  relationship?: string; // p. ej. "Madre", "Cónyuge"
  // Profesional asociado (psiquiatra, médico de cabecera, tutor…)
  role?: string;
  email?: string;
  // Consentimiento de compartición de datos con este tercero concreto (ADR-13).
  // Sin este consentimiento no puede generarse una derivación a este contacto.
  consentForSharing?: {
    granted: boolean;
    date: string; // ISO timestamp
  };
}

/**
 * Tarea prioritaria de contacto con un profesional asociado (PSI-28).
 * Se crea automáticamente cuando hay alerta clínica (deterioro psicométrico,
 * PHQ-9 ítem 9 positivo, o bandera roja) y existe un contacto vinculado.
 */
export interface ContactTask {
  id: string;
  patientId: string;
  patientName: string;
  // El profesional asociado al que hay que contactar
  linkedContactId: string; // índice en Patient.linkedContacts
  linkedContactName: string;
  linkedContactPhone?: string;
  linkedContactEmail?: string;
  reason: "psychometric_decline" | "phq9_item9" | "clinical_risk";
  priority: "high" | "normal";
  status: "pending" | "contacted" | "dismissed";
  createdAt: string; // ISO
  resolvedAt?: string; // ISO
  notes?: string; // notas opcionales del clínico tras el contacto
}

/**
 * Registro de auditoría de una derivación enviada (PSI-28).
 * Cada vez que se genera un informe de derivación PDF, se registra aquí.
 */
export interface ReferralAuditEntry {
  id: string;
  patientId: string;
  patientName: string;
  // Nombre y datos del profesional destinatario en el momento del envío
  recipientName: string;
  recipientRole?: string;
  recipientEmail?: string;
  recipientPhone?: string;
  // Motivo de la derivación (texto libre)
  reason: string;
  // Consentimiento: fecha ISO en que el paciente consintió compartir datos con este tercero
  consentDate: string;
  // Referencia al PDF (nombre del archivo generado)
  pdfFilename: string;
  // Profesional que generó la derivación (nombre, no se明清 por ser usuario único)
  generatedBy: string;
  createdAt: string; // ISO
}

// Objetivo del plan de tratamiento, con seguimiento de estado.
export interface TreatmentObjective {
  id: string;
  text: string;
  status: "pendiente" | "en_curso" | "logrado";
  createdDate: string;   // YYYY-MM-DD
  achievedDate?: string; // fecha en que se marcó como logrado
}

// Alertas de riesgo clínico predefinidas (visibles en cabecera de ficha).
export const RISK_FLAGS = [
  "Riesgo autolítico",
  "Riesgo heteroagresivo",
  "Alerta judicial",
  "Vulnerabilidad social",
] as const;

export interface Patient {
  id: string;
  name: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  gender: string;
  createdAt: string;
  status: "active" | "inactive";
  // Custom configurable clinical fields (e.g. "Motivo de consulta", "Antecedentes")
  customFields: Record<string, string>; 
  dni?: string;
  adherence?: "Alta" | "Media" | "Baja";
  // Si es true, `adherence` fue fijada a mano y NO debe sobrescribirse con el
  // cálculo automático (basado en asistencia real) que corre la Agenda.
  adherenceManual?: boolean;
  pastEvaluations?: PastEvaluation[];
  diagnoses?: PatientDiagnosis[];
  // Consentimiento EXCLUSIVO para el envío de notificaciones (email/WhatsApp).
  // No condiciona la creación de notas clínicas ni el resto de la ficha.
  notificationConsent?: boolean;
  notificationConsentDate?: string;
  // Consentimiento EXPLÍCITO para el procesamiento de datos del paciente con IA
  // (Google Gemini). Sin él, NO se envían datos a la IA: solo está disponible la
  // generación de informes 100% local mediante plantillas (RGPD, base legal).
  aiProcessingConsent?: boolean;
  aiProcessingConsentDate?: string;
  // Consentimiento informado de TRATAMIENTO psicológico (obligatorio, distinto
  // del consentimiento de notificaciones o del de IA). Ley 41/2002 / Código
  // Deontológico art. 25.
  treatmentConsent?: boolean;
  treatmentConsentDate?: string;
  // Consentimiento específico para EMA (PSI-34): diario de autocontrol entre sesiones.
  // Base legal: consentimiento explícito (RGPD Art. 6.1.a), separable del de notificaciones.
  emaConsent?: boolean;
  emaConsentDate?: string;
  // Configuración del diario EMA del paciente.
  emaConfig?: EmaConfig;
  // Contacto de emergencia (relevante en salud mental) y tutor legal (menores).
  emergencyContact?: LinkedContact;
  legalGuardian?: LinkedContact;
  // Profesionales asociados (psiquiatra, médico de cabecera, tutor…) — ADR-13.
  // Cada entrada puede tener consentimiento de compartición independiente.
  linkedContacts?: LinkedContact[];
  // Alertas de riesgo clínico activas (ver RISK_FLAGS), visibles en cabecera.
  riskFlags?: string[];
  // Plan de tratamiento: objetivos con seguimiento de estado.
  treatmentObjectives?: TreatmentObjective[];
  // Entrevista inicial estructurada (anamnesis) del subapartado Evaluación.
  initialInterview?: InitialInterview;
}

// Adenda a una nota clínica ya guardada: las notas no se editan (integridad de
// la historia clínica), pero se pueden anexar correcciones/ampliaciones fechadas.
export interface NoteAddendum {
  id: string;
  date: string; // fecha-hora ISO de la adenda
  encrypted: boolean;
  content: string; // Plaintext o Ciphertext hex
  iv?: string;
}

export interface SessionNote {
  id: string;
  patientId: string;
  date: string;
  durationMinutes: number;
  title: string;
  // If encrypted is true, the content is encrypted as ciphertext
  encrypted: boolean;
  content: string; // Plaintext or Ciphertext hex
  iv?: string; // Initialization vector for AES-GCM
  evolutionScore: number; // 1-10 slider for patient improvement
  tags: string[]; // e.g. "Ansiedad", "Cognitivo-Conductual", "TCC", "Duelo"
  addenda?: NoteAddendum[];
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  durationMinutes: number;
  status: "scheduled" | "in_progress" | "completed" | "canceled" | "no_show";
  notificationSent: boolean;
  patientNotificationEmail: boolean;
  patientNotificationWhatsApp: boolean;
  notes?: string;
  clinicalNoteId?: string; // Links to SessionNote if created
  // Recordatorio automático 24-48h antes (lo gestiona el scheduler del servidor).
  reminderSent?: boolean;
  // Serie de citas recurrentes (id compartido por todas las ocurrencias generadas juntas).
  recurrenceId?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  patientId: string;
  patientName: string;
  action: "cita_agendada" | "sesion_iniciada" | "sesion_finalizada" | "nota_guardada" | "nota_modificada" | "notificacion_pendiente" | string;
  details: string;
}

// =============================================================================
// Clinical Supervisor AI suggestions (PSI-22)
// =============================================================================

/** Etiqueta cualitativa que la IA asigna a cada hipótesis del score determinista (ADR-15). */
export type HypothesisQualificationLabel = "apoyada" | "a_explorar" | "falta_evaluar";

/** Anotación cualitativa de la IA sobre una hipótesis existente (ADR-15).
 *  El % NUNCA cambia: es siempre el del score determinista de PSI-21. */
export interface HypothesisQualification {
  hypothesisId: string;
  label: HypothesisQualificationLabel;
  justification: string;
  source: string;
}

/** Instrumento complementario propuesto por la IA para la batería actual. */
export interface ProposedInstrument {
  instrument: string;
  reason: string;
  source: string;
}

/** Anomalía o comorbilidad detectada por la IA. */
export interface ProposedAnomaly {
  description: string;
  type: "comorbilidad" | "seal" | "deterioro" | "otro";
  source: string;
}

/** Resultado de `/api/gemini/clinical-suggestions` (Phase A). */
export interface ClinicalSuggestionsResponse {
  /** Anotaciones cualitativas sobre las hipótesis enviadas (ADR-15).
   *  Incluye todas las hypotheses del request, cada una anotada. */
  hypothesisQualifications: HypothesisQualification[];
  /** Instrumentos complementarios recomendados con justificación y cita. */
  proposedInstruments: ProposedInstrument[];
  /** Anomalías/comorbilidades detectadas con justificación y cita. */
  proposedAnomalies: ProposedAnomaly[];
  /** Siguiente paso sugerido (una sola acción concreta). */
  nextStep: string;
  source: string;
}

/** Feedback del clínico sobre las sugerencias del Supervisor IA (alimenta PSI-46).
 *  Se persiste en `suggestion_feedback` (local + sync). */
export interface SuggestionFeedback {
  id: string;
  patientId: string;
  /** Id de la sugerencia original devuelta por la IA (para trazabilidad). */
  suggestionHash: string;
  /** Cuál de las sugerencias específicas se valora (null = sugerencia global/nextStep). */
  targetType: "hypothesis_qualification" | "proposed_instrument" | "proposed_anomaly" | "next_step";
  targetId: string;
  /** "aceptado" | "descartado". */
  verdict: "aceptado" | "descartado";
  /** Razón o corrección del clínico (alimenta PSI-46). */
  reason?: string;
  timestamp: string;
}

export interface InvoiceItem {
  description: string;
  quantity: number;
  price: number;
}

export interface Invoice {
  id: string;
  patientId: string;
  patientName: string;
  invoiceNumber: string; // e.g., F-2026-001 (vacío "" mientras está en borrador)
  issueDate: string;
  dueDate: string;
  items: InvoiceItem[];
  subtotal: number;
  taxRate: number; // e.g., 21 for 21% IVA (or 0 if exempt, as psychology is often exempt in Spain)
  total: number;
  status: "draft" | "unpaid" | "paid" | "overdue";
  paymentMethod?: "transfer" | "cash" | "card" | "bizum";
  paymentDate?: string;
  // Cita origen si la factura se generó automáticamente al completar la sesión.
  appointmentId?: string;
  // Serie de numeración: "F-" (defecto, ausente = tratar como "F-") | "R-" rectificativas.
  series?: string;
  // Solo en rectificativas: id de la factura original que corrigen.
  rectifies?: string;
  // Marca la factura original: id de la rectificativa que la sustituye (la excluye de totales).
  rectifiedBy?: string;
  // Motivo obligatorio de la rectificativa.
  rectificationReason?: string;
  // Mención legal impresa en el PDF (p.ej. exención de IVA sanitaria).
  legalNote?: string;
  // % de retención IRPF (15 o 7) cuando el receptor es empresa/profesional; ausente = sin retención.
  withholdingRate?: number;
}

export interface ClinicalReport {
  id: string;
  patientId: string;
  patientName: string;
  date: string;
  type: "evaluation" | "extension" | "progress"; // Tipo de informe: Evaluación, Prórroga o Evolución
  title: string;
  content: string; // Report content markdown/text
  isDraft: boolean;
}

export interface ClinicalTemplate {
  id: string;
  name: string;
  description: string;
  type: "evaluation" | "extension" | "progress" | "custom";
  content: string;
  createdAt: string;
  isCustom: boolean;
}

export type SystemNotificationType =
  | "appointment_reminder" | "invoice_payment" | "session_evolution"
  | "psychometric_decline" | "portal_action" | "portal_assessment"
  | "clinical_risk" | "no_show_reengagement" | "patient_reactivation"
  | "first_appointment_prep" | "ema_streak_alert";

export interface SystemNotification {
  id: string;
  recipientType: "patient" | "doctor";
  recipientName: string;
  message: string;
  type: SystemNotificationType;
  date: string;
  channel: "email" | "whatsapp" | "system";
  status: "sent" | "pending" | "failed" | "blocked_no_consent";
}

// Metadatos de un token de portal `purpose:"assessment"` (PSI-26): qué escala,
// qué `PastEvaluation` pendiente rellena, y el resultado ya calculado
// server-side una vez el paciente responde (categoría especial RGPD Art. 9:
// nunca loguear este objeto ni sus respuestas).
export interface PortalTokenMeta {
  instrument?: string;                    // acrónimo (assessment)
  evaluationId?: string;                  // PastEvaluation pendiente a rellenar
  result?: EvaluationResult;              // relleno al enviar (materialización cliente)
  redFlagAnswers?: Record<string, number>;
  submittedAt?: string;
}

// Token de un solo uso del portal mínimo del paciente (PSI-25): permite
// confirmar/cancelar/pedir cambio de UNA cita concreta sin sesión de Supabase.
// Lo genera el servidor al enviar el recordatorio; el cliente solo lo lee
// (pull) para reflejar el estado en la agenda del profesional.
export interface PortalToken {
  id: string;
  token: string;
  patientId: string;
  appointmentId?: string;
  purpose: "appointment_confirm" | string; // abierto a valores futuros (PSI-26/34/37)
  expiresAt: string;   // ISO
  usedAt?: string;     // ISO; ausente = sin usar
  action?: "confirm" | "cancel" | "reschedule";
  createdAt: string;
  /** Metadatos de escala autoadministrable (PSI-26); ausente en tokens de cita. */
  meta?: PortalTokenMeta;
}

// --- EMA: Ecological Momentary Assessment (PSI-34) ---------------------------

/** Tipo de ítem configurable en un diario EMA. */
export type EmaItemType = "mood" | "sleep" | "anxiety" | "free_text";

/** Un ítem individual del diario EMA del paciente. */
export interface EmaItem {
  id: string;
  type: EmaItemType;
  label: string;
  /** Para mood/anxiety: rango mínimo (por defecto 1). */
  min?: number;
  /** Para mood/anxiety: rango máximo (por defecto 10). */
  max?: number;
  /** Si es true, el paciente debe responder para poder enviar. */
  required?: boolean;
}

/** Configuración del EMA de un paciente (guardada en patients.ema_config). */
export interface EmaConfig {
  /** Si el diario está activo para este paciente. */
  enabled: boolean;
  /** Ítems a mostrar en el check-in (el diario siempre incluye ánimo 1-10). */
  items: EmaItem[];
  /** Umbral de ánimo por debajo del cual se cuenta como "día malo". */
  moodThreshold: number;
  /** Umbral de ansiedad por encima del cual se cuenta como "día malo". */
  anxietyThreshold: number;
  /** Días consecutivos por debajo/encima del umbral para generar aviso. */
  streakDays: number;
  /** Token de portal activo para este EMA (purpose:"ema"). */
  portalTokenId?: string;
}

/** Una entrada individual del diario EMA (un check-in del paciente). */
export interface EmaEntry {
  id: string;
  patientId: string;
  /** Fecha del check-in (YYYY-MM-DD). */
  date: string;
  /** Puntuación de ánimo 1–10. */
  mood: number;
  /** Horas de sueño (puede ser decimal, p. ej. 6.5). */
  sleep?: number;
  /** Puntuación de ansiedad 1–10. */
  anxiety?: number;
  /** Campo libre opcional. */
  freeText?: string;
  createdAt: string; // ISO
}

/** Aviso generado cuando el paciente acumula streakDays días consecutivos malos. */
export interface EmaStreakAlert {
  patientId: string;
  patientName: string;
  streak: number;
  threshold: number;
  type: "mood" | "anxiety";
  /** Primer día del streak (ISO). */
  since: string;
}

// Ajustes de la consulta (incluye la política de retención de datos y secuencias automatizadas)

/** Configuración de una secuencia de mensaje automatizado (PSI-27). */
export interface SequenceConfig {
  /** Si la secuencia está activa globalmente. */
  enabled: boolean;
  /** Canal preferido: email o whatsapp. */
  channel: "email" | "whatsapp";
  /** Plantilla de mensaje con variables {{nombre}}, {{fecha}}, {{portalLink}}, {{clinicName}}. */
  template: string;
}

/** Todas las secuencias de mensaje automatizado (PSI-27). */
export interface SequenceSettings {
  /** Control global de todas las secuencias (false = desactivadas todas). */
  enabled: boolean;
  /** Reenganche tras no-assistido: cita canceled/no_show sin reprogramar en 48h. */
  noShowReengagement: SequenceConfig;
  /** Seguimiento post-alta / reactivación: paciente inactive tras N meses. */
  patientReactivation: SequenceConfig & { followupMonths: number };
  /** Preparación de primera cita: al crear la primera cita del paciente. */
  firstAppointmentPrep: SequenceConfig;
}

export interface AppSettings {
  // Retención legal mínima 5 años (Ley 41/2002). Configurable hasta 25
  // (p. ej. requisito de la Región de Murcia).
  retentionYears: number;
  sessionDurationMin: number;
  clinicName?: string;
  collegiateNumber?: string;
  // Precio por defecto de la sesión (€), usado por la facturación automática.
  defaultSessionPrice?: number;
  // Horario laboral de la consulta, usado para dibujar la rejilla de la agenda.
  workDayStartHour?: number; // 0-23, por defecto 9
  workDayEndHour?: number;   // 0-23, por defecto 20
  // Días laborables: 0=domingo ... 6=sábado. Por defecto lunes-viernes.
  workDays?: number[];
  // Nombres de los campos personalizables de la ficha de paciente (sincronizados
  // entre dispositivos vía app_settings, en vez de vivir solo en localStorage).
  customFieldKeys?: string[];
  // Secuencias de mensaje automatizadas (PSI-27).
  sequences?: SequenceSettings;
  // Secret para el feed iCal de la agenda (PSI-52). Sin él, el endpoint no existe.
  calendarSecret?: string;
  // Fecha ISO del último backup local cifrado (PSI-53).
  lastBackupAt?: string;
  // Días entre recordatorios de backup (PSI-53). Default: 7.
  backupReminderDays?: number;
  // Tasa IRPF para reserva fiscal (PSI-42). Default: 20.
  taxReserveRate?: number;
  // Email del gestor / gestoría para envío del paquete trimestral (PSI-44).
  gestorEmail?: string;
}

export const RETENTION_MIN_YEARS = 5;
export const RETENTION_MAX_YEARS = 25;

// Security Configuration
export interface Expense {
  id: string;
  date: string; // ISO date YYYY-MM-DD
  concept: string;
  category: ExpenseCategory;
  amount: number; // €
  // Ruta al justificante en localStorage (base64, opcional).
  attachmentPath?: string;
  // Nombre del archivo original para mostrar en UI.
  attachmentName?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type ExpenseCategory =
  | "consultancy_rent"       // Alquiler de consulta
  | "collegiate_fee"          // Cuota de colegiación
  | "rc_insurance"            // Seguro RC profesional
  | "training_supervision"    // Formación / supervisión
  | "autonomous_fee"         // Cuota de autónomos
  | "software"               // Software y suscripciones
  | "material"               // Material de oficina y clínica
  | "travel"                 // Desplazamientos profesionales
  | "other";                 // Otros gastos deducibles

export const EXPENSE_CATEGORIES: { value: ExpenseCategory; label: string; deductableNote?: string }[] = [
  { value: "consultancy_rent",     label: "Alquiler de consulta",         deductableNote: "Deducible si es exclusivo de la actividad." },
  { value: "collegiate_fee",       label: "Cuota de colegiación",          deductableNote: "Deducible al 100%." },
  { value: "rc_insurance",         label: "Seguro RC profesional",         deductableNote: "Deducible al 100%." },
  { value: "training_supervision", label: "Formación y supervisión",     deductableNote: "Deducible. La supervisión clínica, en particular." },
  { value: "autonomous_fee",       label: "Cuota de autónomos",            deductableNote: "Deducible. La base imparable, no." },
  { value: "software",             label: "Software y suscripciones",      deductableNote: "Deducible si son para la actividad." },
  { value: "material",            label: "Material de oficina y clínica", deductableNote: "Deducible." },
  { value: "travel",               label: "Desplazamientos",               deductableNote: "Con matices — consultar con el gestor." },
  { value: "other",               label: "Otros",                         deductableNote: undefined },
];

export interface SecurityConfig {
  salt: string;
  passphraseHash?: string; // Used to locally verify key, but actually just checking decrypt of dummy data is safer!
  dummyEncryptedText?: string; // Encrypted "VERIFIED" to check if password is correct
  dummyIv?: string;
}

// =============================================================================
// Session Packs — Bono de sesiones (PSI-45)
// =============================================================================

export type SessionPackStatus = "active" | "exhausted" | "cancelled";

export interface SessionPack {
  id: string;
  patientId: string;
  patientName: string;
  /** Número de sesiones compradas (5 o 10). */
  totalSessions: number;
  /** Sesiones restantes. */
  sessionsRemaining: number;
  /** Precio pagado (€). */
  totalPaid: number;
  purchaseDate: string; // ISO date
  status: SessionPackStatus;
  // ID de la factura asociada (si se facturó)
  invoiceId?: string;
  // Fecha de caducidad (opcional, 12 meses por defecto)
  expiresAt?: string;
  createdAt: string;
}

// =============================================================================
// Waiting List — PSI-49
// =============================================================================

export type WaitlistStatus = "waiting" | "offered" | "accepted" | "expired" | "removed";

export interface WaitlistEntry {
  id: string;
  patientId: string;
  patientName: string;
  /** Días preferidos (0=domingo … 6=sábado). */
  preferredDays: number[];
  /** Horas preferidas (0-23). */
  preferredHours: number[];
  priority: number; // 1=alta, 2=media, 3=baja
  status: WaitlistStatus;
  /** Token de la última oferta enviada (para rastrear). */
  lastOfferTokenId?: string;
  /** Cuándo se creó la entrada. */
  createdAt: string;
  /** Notas internas del profesional. */
  notes?: string;
}

// =============================================================================
// Patient Intake — PSI-50
// =============================================================================

export interface PatientIntakeData {
  phone?: string;
  dni?: string;
  dateOfBirth?: string;
  reasonForConsultation?: string;
  notificationConsent?: boolean;
}
