/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Patient, SessionNote, Appointment, Invoice, ClinicalReport, ClinicalTemplate, SystemNotification, SecurityConfig, AuditLogEntry, Genogram, AppSettings, PortalToken, SuggestionFeedback, ContactTask, ReferralAuditEntry, EmaEntry, Expense, SessionPack, WaitlistEntry } from "../types";

// Key for storage
const STORAGE_KEYS = {
  PATIENTS: "psico_patients",
  NOTES: "psico_notes",
  APPOINTMENTS: "psico_appointments",
  INVOICES: "psico_invoices",
  REPORTS: "psico_reports",
  TEMPLATES: "psico_templates",
  NOTIFICATIONS: "psico_notifications",
  SECURITY: "psico_security_config",
  VOCABULARY: "psico_adaptive_vocabulary",
  AUDIT_LOGS: "psico_audit_logs",
  SETTINGS: "psico_app_settings",
  OUTBOX: "psico_sync_outbox",
  SYNC_ERRORS: "psico_sync_errors",
  PORTAL_TOKENS: "psico_portal_tokens",
  MATERIALIZED_ASSESSMENTS: "psico_materialized_assessments",
  SUGGESTION_FEEDBACK: "psico_suggestion_feedback",
  CONTACT_TASKS: "psico_contact_tasks",
  REFERRAL_AUDIT: "psico_referral_audit",
  EMA_ENTRIES: "psico_ema_entries",
  EXPENSES: "psico_expenses",
  SESSION_PACKS: "psico_session_packs",
  WAITLIST: "psico_waitlist",
};

// Operación pendiente de sincronizar con Supabase (modo offline-first).
export interface OutboxOp {
  table: string;        // tabla destino en Supabase
  op: "upsert" | "delete";
  id: string;           // id local del registro (== id en Supabase)
  ts: number;           // momento en que se encoló (last-write-wins)
  retries?: number;     // número de intentos fallidos acumulados
}

// Rechazo PERMANENTE de Supabase (constraint/RLS) sobre una op del outbox:
// reintentar es inútil, así que la op se retira y queda registrado aquí para
// avisar al profesional (SyncStatusBadge). `message` es siempre un texto
// humanizado sin PII — nunca el error crudo de Postgres ni datos de la fila.
export interface SyncError {
  table: string;
  id: string;           // id del registro local afectado
  code: string;         // p. ej. APPOINTMENT_OVERLAP, CONSTRAINT_VIOLATION, PERMISSION_DENIED
  message: string;      // texto para el profesional, sin PII
  ts: number;
}

// Initial realistic psychological vocabulary for Spanish psychologists
const INITIAL_VOCABULARY: Record<string, { count: number; nextWords: Record<string, number> }> = {
  ansiedad: { count: 12, nextWords: { generalizada: 8, social: 4, anticipatoria: 3, sintomatología: 2 } },
  trastorno: { count: 10, nextWords: { depresivo: 5, de: 4, "de personalidad": 3, bipolar: 2 } },
  terapia: { count: 8, nextWords: { "cognitivo-conductual": 6, de: 3, sistémica: 2, breve: 2 } },
  evolución: { count: 15, nextWords: { favorable: 8, estable: 4, progresiva: 3, adecuada: 2 } },
  reestructuración: { count: 6, nextWords: { cognitiva: 6 } },
  regulación: { count: 7, nextWords: { emocional: 7, conductual: 1 } },
  herramientas: { count: 5, nextWords: { de: 4, "de afrontamiento": 3 } },
  paciente: { count: 20, nextWords: { presenta: 8, refiere: 6, muestra: 4, colabora: 3 } },
  sintomatología: { count: 6, nextWords: { ansiosa: 4, depresiva: 3, física: 1 } },
  ideas: { count: 4, nextWords: { de: 3, irracionales: 3, obsesivas: 1 } },
  estado: { count: 8, nextWords: { de: 5, "de ánimo": 5, emocional: 2 } },
  procesamiento: { count: 3, nextWords: { de: 2, cognitivo: 2, emocional: 1 } },
};

// Seeding high-fidelity data if not exists
const seedPatients: Patient[] = [
  {
    id: "pat-1",
    name: "Sofía Martínez Ruiz",
    email: "sofia.martinez@gmail.com",
    phone: "+34 612 345 678",
    dateOfBirth: "1994-04-12",
    gender: "Femenino",
    createdAt: "2026-01-15T10:00:00.000Z",
    status: "active",
    dni: "48392019A",
    adherence: "Alta",
    customFields: {
      "Motivo de Consulta": "Ansiedad laboral y burnout. Presenta dificultades para conciliar el sueño y rumiación constante.",
      "Antecedentes Médicos": "Ninguno relevante. No toma medicación actualmente.",
      "Objetivos Terapéuticos": "Adquirir herramientas de regulación emocional, técnicas de asertividad laboral y mejorar hábitos de sueño.",
      "Historial de Terapias": "Realizó terapia breve hace 3 años por duelo familiar."
    },
    pastEvaluations: [
      {
        id: "eval-1",
        patientId: "pat-1",
        date: "2026-06-15",
        tests: "BAI (Beck Anxiety Inventory), MBI (Maslach Burnout Inventory)",
        status: "pasado",
        observations: "Puntuaciones elevadas en cansancio emocional y ansiedad de tipo tensional/somática. Aceptación del diagnóstico inicial.",
        description: "Evaluación diagnóstica inicial de estrés ocupacional.",
        scores: "BAI: 28 (Severo), MBI: Agotamiento Emocional 42 (Alto)"
      },
      {
        id: "eval-2",
        patientId: "pat-1",
        date: "2026-07-10",
        tests: "SCL-90-R (Cuestionario de 90 Síntomas)",
        status: "pendiente"
      }
    ]
  },
  {
    id: "pat-2",
    name: "Alejandro Gómez Sanz",
    email: "alejandrog@hotmail.com",
    phone: "+34 654 987 321",
    dateOfBirth: "1988-11-23",
    gender: "Masculino",
    createdAt: "2026-02-10T16:30:00.000Z",
    status: "active",
    dni: "19283746B",
    adherence: "Media",
    customFields: {
      "Motivo de Consulta": "Ruptura de pareja tras 8 años de relación. Sintomatología depresiva y baja autoestima.",
      "Antecedentes Médicos": "Hipotiroidismo (en tratamiento con Levotiroxina).",
      "Objetivos Terapéuticos": "Procesamiento del duelo afectivo, fortalecimiento de la autoestima y reestructuración de distorsiones cognitivas.",
      "Historial de Terapias": "Primera vez en psicoterapia."
    },
    pastEvaluations: [
      {
        id: "eval-3",
        patientId: "pat-2",
        date: "2026-06-18",
        tests: "BDI-II (Beck Depression Inventory)",
        status: "pasado",
        observations: "Muestra sentimientos de indefensión, ideación de inutilidad moderada y baja motivación diaria.",
        description: "Descarte de episodio depresivo mayor.",
        scores: "BDI-II: 19 (Depresión moderada)"
      }
    ]
  },
  {
    id: "pat-3",
    name: "Carmen Ortiz Delgado",
    email: "carmen.ortiz@outlook.com",
    phone: "+34 699 112 233",
    dateOfBirth: "1975-07-05",
    gender: "Femenino",
    createdAt: "2026-03-01T09:00:00.000Z",
    status: "active",
    dni: "74839201C",
    adherence: "Alta",
    customFields: {
      "Motivo de Consulta": "Fobia social moderada y ataques de pánico ocasionales en entornos públicos concurridos.",
      "Antecedentes Médicos": "Hipertensión controlada.",
      "Objetivos Terapéuticos": "Exposición graduada, desensibilización sistemática, y manejo de respiración diafragmática ante crisis.",
      "Historial de Terapias": "Terapia cognitivo-conductual incompleta en 2021."
    },
    pastEvaluations: [
      {
        id: "eval-4",
        patientId: "pat-3",
        date: "2026-06-05",
        tests: "LSAS (Escala de Ansiedad Social de Liebowitz)",
        status: "pasado",
        observations: "Respuestas elevadas de evitación fóbica en contextos de grupo y oratoria profesional.",
        description: "Evaluación de ansiedad de desempeño y fobia social.",
        scores: "LSAS: 74 (Ansiedad social severa)"
      }
    ]
  }
];

// These notes are stored ENCRYPTED in actual usage if unlocked.
// For seeding, we'll store them in plaintext, but the application will
// auto-encrypt them the first time a Master Password is set!
const seedNotes: SessionNote[] = [
  {
    id: "note-1",
    patientId: "pat-1",
    date: "2026-06-15",
    durationMinutes: 60,
    title: "Sesión 1: Evaluación Inicial y Psicoeducación",
    encrypted: false,
    content: "La paciente refiere una elevada carga laboral debido a una reestructuración en su empresa. Describe síntomas somáticos de ansiedad como taquicardia, opresión en el pecho y dificultades para conciliar el sueño (insomnio de conciliación). Realizamos psicoeducación sobre el mecanismo de la ansiedad y el estrés. Establecemos los objetivos terapéuticos principales.",
    evolutionScore: 4,
    tags: ["Evaluación", "Estrés", "Psicoeducación", "Ansiedad"]
  },
  {
    id: "note-2",
    patientId: "pat-1",
    date: "2026-06-22",
    durationMinutes: 60,
    title: "Sesión 2: Reestructuración Cognitiva e Ideas de Control",
    encrypted: false,
    content: "Trabajamos sobre los pensamientos automáticos negativos relacionados con su desempeño laboral ('tengo que hacerlo todo perfecto', 'si fallo me despedirán'). Aplicamos técnicas de reestructuración cognitiva para desmontar estas ideas irracionales de control. Prescribimos registro de pensamientos disfuncionales para la semana.",
    evolutionScore: 6,
    tags: ["Terapia Cognitiva", "Rumiación", "Ansiedad"]
  },
  {
    id: "note-3",
    patientId: "pat-2",
    date: "2026-06-18",
    durationMinutes: 60,
    title: "Sesión 1: Duelo Afectivo y Ventilación Emocional",
    encrypted: false,
    content: "El paciente expresa un profundo sentimiento de vacío e indefensión tras la separación. Aparecen rumiaciones constantes sobre los motivos de la ruptura. Permitimos un espacio seguro de ventilación emocional sin juicios. Trabajamos en la aceptación del final de la relación mediante la técnica de la silla vacía para cerrar ciclos emocionales pendientes.",
    evolutionScore: 3,
    tags: ["Duelo", "Ventilación Emocional", "Ruptura"]
  }
];

const seedAppointments: Appointment[] = [
  {
    id: "app-1",
    patientId: "pat-1",
    patientName: "Sofía Martínez Ruiz",
    date: "2026-07-03", // Next Friday
    time: "10:00",
    durationMinutes: 60,
    status: "scheduled",
    notificationSent: false,
    patientNotificationEmail: true,
    patientNotificationWhatsApp: true,
    notes: "Sesión 3: Revisión de registros cognitivos y técnicas de relajación progresiva."
  },
  {
    id: "app-2",
    patientId: "pat-2",
    patientName: "Alejandro Gómez Sanz",
    date: "2026-07-02",
    time: "16:30",
    durationMinutes: 60,
    status: "scheduled",
    notificationSent: false,
    patientNotificationEmail: true,
    patientNotificationWhatsApp: false,
    notes: "Sesión 2: Análisis de dinámicas de pareja y autoestima personal."
  },
  {
    id: "app-3",
    patientId: "pat-3",
    patientName: "Carmen Ortiz Delgado",
    date: "2026-06-28", // Yesterday
    time: "11:00",
    durationMinutes: 60,
    status: "completed",
    notificationSent: true,
    patientNotificationEmail: true,
    patientNotificationWhatsApp: true,
    notes: "Sesión de seguimiento: Exposición en vivo controlada por videollamada."
  }
];

const seedInvoices: Invoice[] = [
  {
    id: "inv-1",
    patientId: "pat-1",
    patientName: "Sofía Martínez Ruiz",
    invoiceNumber: "F-2026-015",
    issueDate: "2026-06-22",
    dueDate: "2026-07-06",
    items: [
      { description: "Sesiones de Psicoterapia Individual (Junio - 2 Sesiones)", quantity: 2, price: 60 }
    ],
    subtotal: 120,
    taxRate: 0, // Psychology is exempt in Spain
    total: 120,
    status: "paid",
    paymentMethod: "transfer",
    paymentDate: "2026-06-23"
  },
  {
    id: "inv-2",
    patientId: "pat-2",
    patientName: "Alejandro Gómez Sanz",
    invoiceNumber: "F-2026-016",
    issueDate: "2026-06-18",
    dueDate: "2026-07-02",
    items: [
      { description: "Sesión de Psicoterapia Individual (Sesión Inicial)", quantity: 1, price: 60 }
    ],
    subtotal: 60,
    taxRate: 0,
    total: 60,
    status: "unpaid",
    paymentMethod: "bizum"
  },
  {
    id: "inv-3",
    patientId: "pat-3",
    patientName: "Carmen Ortiz Delgado",
    invoiceNumber: "F-2026-014",
    issueDate: "2026-05-28",
    dueDate: "2026-06-11",
    items: [
      { description: "Sesiones de Psicoterapia Individual (Mayo - 4 Sesiones)", quantity: 4, price: 60 }
    ],
    subtotal: 240,
    taxRate: 0,
    total: 240,
    status: "paid",
    paymentMethod: "card",
    paymentDate: "2026-06-01"
  }
];

const seedReports: ClinicalReport[] = [
  {
    id: "rep-1",
    patientId: "pat-1",
    patientName: "Sofía Martínez Ruiz",
    date: "2026-06-25",
    type: "evaluation",
    title: "Informe de Evaluación Psicológica Inicial",
    content: "# INFORME CLÍNICO DE EVALUACIÓN PSICOLÓGICA\n\n**Fecha:** 25 de Junio, 2026\n**Paciente:** Sofía Martínez Ruiz\n**Edad:** 32 años\n**Terapeuta:** Psicólogo/a Colegiado/a Autónomo/a\n\n## 1. Motivo de Consulta y Sintomatología\nLa paciente acude voluntariamente manifestando niveles severos de estrés y ansiedad relacionados con su entorno laboral. Presenta sintomatología somática de activación nerviosa (taquicardias, cefaleas tensionales), insomnio secundario de conciliación debido a rumiaciones obsesivas sobre la productividad laboral, y sentimientos recurrentes de ineficacia personal (Síndrome de Burnout).\n\n## 2. Pruebas y Métodos Aplicados\n- Entrevista clínica estructurada semi-directiva.\n- Inventario de Ansiedad de Beck (BAI): Puntuación de 28 (Ansiedad moderada-severa).\n- Cuestionario de Desgaste Profesional de Maslach (MBI): Elevada despersonalización y agotamiento emocional.\n\n## 3. Diagnóstico Clínico Provisional\n- F43.22 Trastorno de adaptación con ansiedad laboral generalizada.\n- Desgaste ocupacional significativo (Burnout).\n\n## 4. Plan de Intervención y Objetivos\nSe diseña un tratamiento bajo el enfoque de la Terapia Cognitivo-Conductual (TCC) estructurado en 10 sesiones:\n1. Psicoeducación sobre mecanismos del estrés.\n2. Entrenamiento en relajación y respiración diafragmática.\n3. Reestructuración cognitiva de ideas de autoexigencia irracional.\n4. Entrenamiento en asertividad laboral y límites.\n\n**Firma:** Dr. Psicólogo Clínico",
    isDraft: false
  }
];

const seedTemplates: ClinicalTemplate[] = [
  {
    id: "tpl-eval-default",
    name: "Informe Clínico de Evaluación Inicial (Estándar)",
    description: "Plantilla formal para la primera evaluación de diagnóstico y propuesta de tratamiento.",
    type: "evaluation",
    isCustom: false,
    createdAt: "2026-01-01",
    content: `# INFORME CLÍNICO DE EVALUACIÓN PSICOLÓGICA\n\n**PACIENTE:** {{nombre}}\n**IDENTIFICACIÓN (DNI/NIE):** {{dni}}\n**FECHA DE NACIMIENTO:** {{fecha_nacimiento}} (Edad: {{edad}} años)\n**FECHA DEL INFORME:** {{fecha_actual}}\n\n---\n\n### 1. MOTIVO DE CONSULTA\n{{motivo_consulta}}\n\n### 2. SINTOMATOLOGÍA Y ANTECEDENTES RELEVANTES\nSe describen síntomas persistentes y el impacto en la funcionalidad diaria de el/la paciente. Se observa vulnerabilidad ante factores estresores de la vida cotidiana.\n\n### 3. EVALUACIÓN Y PRUEBAS ADMINISTRADAS\nSe ha llevado a cabo una entrevista clínica estructurada con enfoque psicoterapéutico.\nDiagnósticos CIE-11 asociados:\n{{diagnostico_cie11}}\n\n### 4. PROPUESTA TERAPÉUTICA Y PLAN DE TRABAJO\nSe propone un plan de intervención psicoterapéutica bajo un enfoque cognitivo-conductual con una frecuencia semanal enfocado en dotar de herramientas de afrontamiento y regulación emocional.\n\n---\nFdo: Psicólogo Clínico Colegiado`
  },
  {
    id: "tpl-ext-default",
    name: "Informe de Prórroga de Tratamiento (Estándar)",
    description: "Plantilla técnica para solicitar la extensión de sesiones a mutuas de seguros o centros médicos.",
    type: "extension",
    isCustom: false,
    createdAt: "2026-01-01",
    content: `# SOLICITUD DE PRÓRROGA DE TRATAMIENTO PSICOLÓGICO\n\n**PACIENTE:** {{nombre}}\n**IDENTIFICACIÓN (DNI/NIE):** {{dni}}\n**FECHA DE NACIMIENTO:** {{fecha_nacimiento}} (Edad: {{edad}} años)\n**FECHA DEL INFORME:** {{fecha_actual}}\n\n---\n\n### 1. ESTADO ACTUAL Y DIAGNÓSTICO\nEl/la paciente se encuentra en tratamiento psicológico activo bajo el código CIE-11:\n{{diagnostico_cie11}}\n\n### 2. SESIONES REALIZADAS Y ADHERENCIA\nHasta la fecha, se han llevado a cabo un total de **{{total_sesiones}} sesiones**. Se constata una adherencia clínica **{{adherencia}}** al tratamiento y una participación activa en las tareas propuestas.\n\n### 3. RESUMEN DE EVOLUCIÓN CLÍNICA\nA continuación, se sintetizan las notas evolutivas registradas en consulta:\n{{notas_sesiones}}\n\n### 4. JUSTIFICACIÓN CLÍNICA DE CONTINUIDAD (PRÓRROGA)\nA pesar de las mejorías parciales observadas y la reducción de la sintomatología aguda, persisten patrones desadaptativos que requieren estabilización para evitar retrocesos y asegurar la consolidación del bienestar psicológico.\n\n### 5. PROPUESTA TERAPÉUTICA PARA EL PERIODO DE PRÓRROGA\nSe solicita formalmente una ampliación de **10 sesiones adicionales** destinadas a:\n1. Prevención de recaídas y consolidación de herramientas cognitivo-conductuales.\n2. Afianzamiento de la regulación de estados ansiosos/depresivos.\n\n---\nFdo: Psicólogo Clínico Colegiado`
  }
];

const seedNotifications: SystemNotification[] = [
  {
    id: "notif-1",
    recipientType: "patient",
    recipientName: "Sofía Martínez Ruiz",
    message: "Recordatorio de cita: Sofía, tu sesión está programada para este Viernes 3 de Julio a las 10:00. Por favor, confirma asistencia.",
    type: "appointment_reminder",
    date: "2026-06-28T09:00:00.000Z",
    channel: "whatsapp",
    status: "sent"
  },
  {
    id: "notif-2",
    recipientType: "doctor",
    recipientName: "Terapeuta",
    message: "Factura pagada: El paciente Sofía Martínez ha realizado la transferencia de 120,00€ correspondiente a la factura F-2026-015.",
    type: "invoice_payment",
    date: "2026-06-23T15:10:00.000Z",
    channel: "system",
    status: "sent"
  }
];

const seedSecurityConfig: SecurityConfig = {
  salt: "e6f497da2bc31a9829f0321287c9bc3f" // Random seed salt
};

// Database class helper
class LocalDB {
  private get<T>(key: string, seed: T): T {
    const data = localStorage.getItem(key);
    if (!data) {
      localStorage.setItem(key, JSON.stringify(seed));
      return seed;
    }
    try {
      return JSON.parse(data) as T;
    } catch {
      return seed;
    }
  }

  private set<T>(key: string, value: T): void {
    localStorage.setItem(key, JSON.stringify(value));
  }

  // ===========================================================================
  // OUTBOX de sincronización (offline-first)
  // Cada mutación local encola una operación que el motor de sync envía a
  // Supabase cuando hay sesión y conexión. `applyingRemote` evita re-encolar
  // los cambios que llegan DESDE Supabase durante un pull.
  // ===========================================================================
  private applyingRemote = false;

  enqueue(table: string, op: "upsert" | "delete", id: string): void {
    if (this.applyingRemote) return;
    const box = this.getOutbox().filter(o => !(o.table === table && o.id === id));
    box.push({ table, op, id, ts: Date.now() });
    this.set(STORAGE_KEYS.OUTBOX, box);
    // Una edición nueva del registro "resuelve" su error de sync anterior:
    // la op vuelve al outbox y se reintentará con el contenido corregido.
    this.clearSyncError(table, id);
  }

  getOutbox(): OutboxOp[] {
    return this.get<OutboxOp[]>(STORAGE_KEYS.OUTBOX, []);
  }

  removeFromOutbox(ops: OutboxOp[]): void {
    const done = new Set(ops.map(o => `${o.table}:${o.id}`));
    const remaining = this.getOutbox().filter(o => !done.has(`${o.table}:${o.id}`));
    this.set(STORAGE_KEYS.OUTBOX, remaining);
  }

  /** Incrementa el contador de reintentos de una op fallida. */
  incrementOutboxRetries(op: OutboxOp): void {
    const box = this.getOutbox().map(o =>
      o.table === op.table && o.id === op.id
        ? { ...o, retries: (o.retries ?? 0) + 1 }
        : o
    );
    this.set(STORAGE_KEYS.OUTBOX, box);
  }

  // --- Errores permanentes de sync (dead-letter, PSI-56) ---------------------
  getSyncErrors(): SyncError[] {
    return this.get<SyncError[]>(STORAGE_KEYS.SYNC_ERRORS, []);
  }

  /** Registra (upsert por tabla+id) un rechazo permanente de Supabase. */
  recordSyncError(error: SyncError): void {
    const rest = this.getSyncErrors().filter(e => !(e.table === error.table && e.id === error.id));
    rest.push(error);
    this.set(STORAGE_KEYS.SYNC_ERRORS, rest);
  }

  clearSyncError(table: string, id: string): void {
    const errors = this.getSyncErrors();
    const remaining = errors.filter(e => !(e.table === table && e.id === id));
    if (remaining.length !== errors.length) this.set(STORAGE_KEYS.SYNC_ERRORS, remaining);
  }

  /** Aplica un cambio recibido de Supabase en la caché local sin re-encolarlo. */
  applyRemote(fn: () => void): void {
    this.applyingRemote = true;
    try { fn(); } finally { this.applyingRemote = false; }
  }

  // Conjunto de ids que en algún momento se confirmaron en Supabase, por tabla.
  // Sirve para propagar borrados remotos sin tocar datos locales/semilla que aún
  // no se han sincronizado nunca (evita borrar lo que el usuario creó offline o
  // los datos de ejemplo). Ver `reconcileDeletions` en sync.ts.
  getSyncedIds(table: string): string[] {
    return this.get<string[]>(`psico_synced_${table}`, []);
  }

  setSyncedIds(table: string, ids: string[]): void {
    this.set(`psico_synced_${table}`, ids);
  }

  // --- Ajustes de la consulta (retención configurable) -----------------------
  getSettings(): AppSettings {
    return this.get<AppSettings>(STORAGE_KEYS.SETTINGS, {
      retentionYears: 5,
      sessionDurationMin: 50,
      defaultSessionPrice: 60,
      workDayStartHour: 9,
      workDayEndHour: 20,
      workDays: [1, 2, 3, 4, 5],
      customFieldKeys: ["Motivo de Consulta", "Antecedentes Médicos", "Objetivos Terapéuticos", "Historial de Terapias"],
    });
  }

  saveSettings(settings: AppSettings): AppSettings {
    // Salvaguarda legal: nunca por debajo del mínimo de 5 años.
    const startHour = Math.min(23, Math.max(0, Math.round(settings.workDayStartHour ?? 9)));
    const endHour = Math.min(24, Math.max(startHour + 1, Math.round(settings.workDayEndHour ?? 20)));
    const safe: AppSettings = {
      ...settings,
      retentionYears: Math.min(25, Math.max(5, Math.round(settings.retentionYears))),
      workDayStartHour: startHour,
      workDayEndHour: endHour,
      workDays: settings.workDays && settings.workDays.length > 0 ? settings.workDays : [1, 2, 3, 4, 5],
    };
    this.set(STORAGE_KEYS.SETTINGS, safe);
    return safe;
  }

  // --- Genogram CRUD ---
  getGenogram(patientId: string): Genogram {
    const key = `psico_genogram_${patientId}`;
    const defaultGenogram = this.getDefaultGenogram(patientId);
    return this.get<Genogram>(key, defaultGenogram);
  }

  saveGenogram(genogram: Genogram): Genogram {
    const key = `psico_genogram_${genogram.patientId}`;
    this.set(key, genogram);
    this.enqueue("genograms", "upsert", genogram.patientId);
    return genogram;
  }

  getDefaultGenogram(patientId: string): Genogram {
    const list = this.getPatients();
    const patient = list.find(p => p.id === patientId);
    const name = patient ? patient.name.split(" ")[0] : "Paciente";
    const isFemale = patient ? patient.gender === "Femenino" : true;
    const gender = isFemale ? "femenino" : "masculino";
    const birthYear = patient && patient.dateOfBirth ? patient.dateOfBirth.substring(0, 4) : "1995";

    if (patientId === "pat-1") {
      return {
        patientId,
        nodes: [
          { id: "sofia", name: "Sofía (PI)", gender: "femenino", isIndex: true, isDeceased: false, birthYear: "1994", role: "paciente", x: 300, y: 320 },
          { id: "carlos", name: "Carlos (Esposo)", gender: "masculino", isIndex: false, isDeceased: false, birthYear: "1992", role: "pareja", x: 480, y: 320 },
          { id: "manuel", name: "Manuel (Padre)", gender: "masculino", isIndex: false, isDeceased: false, birthYear: "1962", role: "padre", x: 180, y: 150 },
          { id: "elena", name: "Elena (Madre)", gender: "femenino", isIndex: false, isDeceased: false, birthYear: "1965", role: "madre", x: 340, y: 150 },
          { id: "pablo", name: "Pablo (Hermano)", gender: "masculino", isIndex: false, isDeceased: false, birthYear: "1997", role: "hermano", x: 120, y: 320 },
          { id: "abuelo_p", name: "José (Abuelo P.)", gender: "masculino", isIndex: false, isDeceased: true, birthYear: "1935", deathYear: "2018", role: "abuelo_paterno", x: 100, y: 40 },
          { id: "abuela_p", name: "María (Abuela P.)", gender: "femenino", isIndex: false, isDeceased: false, birthYear: "1940", role: "abuela_paterna", x: 220, y: 40 }
        ],
        links: [
          { id: "l-parent-marriage", from: "manuel", to: "elena", type: "matrimonio", dateLabel: "m.1989" },
          { id: "l-sofia-marriage", from: "sofia", to: "carlos", type: "matrimonio", dateLabel: "m.2021" },
          { id: "l-gparent-marriage", from: "abuelo_p", to: "abuela_p", type: "matrimonio", dateLabel: "m.1958" },
          { id: "l-sofia-mother-close", from: "sofia", to: "elena", type: "muy_unidos" },
          { id: "l-manuel-elena-conflict", from: "manuel", to: "elena", type: "conflictivo" }
        ]
      };
    }

    return {
      patientId,
      nodes: [
        {
          id: patientId,
          name: `${name} (P.I.)`,
          gender: gender as "masculino" | "femenino",
          isIndex: true,
          isDeceased: false,
          birthYear,
          role: "paciente",
          x: 300,
          y: 250
        }
      ],
      links: []
    };
  }

  // --- Patients CRUD ---
  getPatients(): Patient[] {
    return this.get<Patient[]>(STORAGE_KEYS.PATIENTS, seedPatients);
  }

  savePatient(patient: Patient): Patient {
    const list = this.getPatients();
    const idx = list.findIndex(p => p.id === patient.id);
    if (idx >= 0) {
      list[idx] = patient;
    } else {
      list.push(patient);
    }
    this.set(STORAGE_KEYS.PATIENTS, list);
    this.enqueue("patients", "upsert", patient.id);
    return patient;
  }

  deletePatient(id: string): void {
    const list = this.getPatients();
    this.set(STORAGE_KEYS.PATIENTS, list.filter(p => p.id !== id));
    this.enqueue("patients", "delete", id);
  }

  // --- Session Notes CRUD ---
  getSessionNotes(): SessionNote[] {
    return this.get<SessionNote[]>(STORAGE_KEYS.NOTES, seedNotes);
  }

  saveSessionNote(note: SessionNote): SessionNote {
    const list = this.getSessionNotes();
    const idx = list.findIndex(n => n.id === note.id);
    const isNew = idx < 0;
    if (idx >= 0) {
      list[idx] = note;
    } else {
      list.push(note);
    }
    this.set(STORAGE_KEYS.NOTES, list);

    // Learn vocabulary from note if it is NOT encrypted (or learn from plaintext before encryption!)
    if (!note.encrypted && note.content.length > 5) {
      this.learnFromText(note.content);
    }

    // Alerta de deterioro clínico: caída de >= 3 puntos de evolución respecto
    // a la sesión anterior del mismo paciente genera un aviso al terapeuta.
    if (isNew && note.evolutionScore > 0) {
      this.checkClinicalDecline(note, list);
    }

    this.enqueue("session_notes", "upsert", note.id);
    return note;
  }

  // Compara la puntuación de evolución con la nota anterior del paciente y
  // registra una notificación de sistema si hay un descenso significativo.
  // También crea ContactTask para cada contacto vinculado con consentimiento (PSI-28).
  private checkClinicalDecline(note: SessionNote, allNotes: SessionNote[]): void {
    const DECLINE_THRESHOLD = 3;
    const previous = allNotes
      .filter(n => n.patientId === note.patientId && n.id !== note.id && n.evolutionScore > 0 && n.date <= note.date)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!previous || previous.evolutionScore - note.evolutionScore < DECLINE_THRESHOLD) return;

    const alertId = `notif-decline-${note.id}`;
    const notifs = this.getNotifications();
    if (notifs.some(n => n.id === alertId)) return;

    const patient = this.getPatients().find(p => p.id === note.patientId);
    notifs.push({
      id: alertId,
      recipientType: "doctor",
      recipientName: "Terapeuta",
      message: `Alerta clínica: la puntuación de evolución de ${patient?.name || "un paciente"} ha caído de ${previous.evolutionScore} a ${note.evolutionScore} entre sesiones. Revisa el caso.`,
      type: "session_evolution",
      date: new Date().toISOString(),
      channel: "system",
      status: "pending",
    });
    this.set(STORAGE_KEYS.NOTIFICATIONS, notifs);

    // PSI-28: crear tarea de contacto para cada profesional con consentimiento
    if (patient?.linkedContacts?.length) {
      patient.linkedContacts.forEach((lc, idx) => {
        if (lc.consentForSharing?.granted) {
          this.createContactTask({
            patientId: patient.id,
            patientName: patient.name,
            linkedContactId: String(idx),
            linkedContactName: lc.name,
            linkedContactPhone: lc.phone,
            linkedContactEmail: lc.email,
            reason: "psychometric_decline",
            priority: "high",
          });
        }
      });
    }
  }

  deleteSessionNote(id: string): void {
    const list = this.getSessionNotes();
    this.set(STORAGE_KEYS.NOTES, list.filter(n => n.id !== id));
    this.enqueue("session_notes", "delete", id);
  }

  // --- Appointments CRUD ---
  getAppointments(): Appointment[] {
    return this.get<Appointment[]>(STORAGE_KEYS.APPOINTMENTS, seedAppointments);
  }

  saveAppointment(app: Appointment): Appointment {
    // Marca la cita como notificada ANTES de persistir para que el valor
    // correcto quede guardado en localStorage (y no se regeneren notifs en cada pull).
    let appToSave = app;
    const needsNotif = !app.notificationSent && app.status === "scheduled";
    if (needsNotif) {
      appToSave = { ...app, notificationSent: true };
    }

    const list = this.getAppointments();
    const idx = list.findIndex(a => a.id === appToSave.id);
    if (idx >= 0) {
      list[idx] = appToSave;
    } else {
      list.push(appToSave);
    }
    this.set(STORAGE_KEYS.APPOINTMENTS, list);

    if (needsNotif) {
      this.createSystemNotificationsForApp(appToSave);
    }

    this.enqueue("appointments", "upsert", appToSave.id);
    return appToSave;
  }

  deleteAppointment(id: string): void {
    const list = this.getAppointments();
    this.set(STORAGE_KEYS.APPOINTMENTS, list.filter(a => a.id !== id));
    this.enqueue("appointments", "delete", id);
  }

  // --- Invoices CRUD ---
  getInvoices(): Invoice[] {
    return this.get<Invoice[]>(STORAGE_KEYS.INVOICES, seedInvoices);
  }

  saveInvoice(inv: Invoice): Invoice {
    const list = this.getInvoices();
    const idx = list.findIndex(i => i.id === inv.id);
    if (idx >= 0) {
      list[idx] = inv;
    } else {
      list.push(inv);
    }
    this.set(STORAGE_KEYS.INVOICES, list);
    this.enqueue("invoices", "upsert", inv.id);
    return inv;
  }

  deleteInvoice(id: string): void {
    const list = this.getInvoices();
    this.set(STORAGE_KEYS.INVOICES, list.filter(i => i.id !== id));
    this.enqueue("invoices", "delete", id);
  }

  // --- Expenses CRUD (PSI-43) ---
  getExpenses(): Expense[] {
    return this.get<Expense[]>(STORAGE_KEYS.EXPENSES, []);
  }

  saveExpense(exp: Expense): Expense {
    const list = this.getExpenses();
    const idx = list.findIndex(e => e.id === exp.id);
    if (idx >= 0) {
      list[idx] = exp;
    } else {
      list.push(exp);
    }
    this.set(STORAGE_KEYS.EXPENSES, list);
    this.enqueue("expenses", "upsert", exp.id);
    return exp;
  }

  deleteExpense(id: string): void {
    const list = this.getExpenses();
    this.set(STORAGE_KEYS.EXPENSES, list.filter(e => e.id !== id));
    this.enqueue("expenses", "delete", id);
  }

  // --- Session Packs CRUD (PSI-45) ---
  getSessionPacks(): SessionPack[] {
    return this.get<SessionPack[]>(STORAGE_KEYS.SESSION_PACKS, []);
  }

  saveSessionPack(pack: SessionPack): SessionPack {
    const list = this.getSessionPacks();
    const idx = list.findIndex(p => p.id === pack.id);
    if (idx >= 0) {
      list[idx] = pack;
    } else {
      list.push(pack);
    }
    this.set(STORAGE_KEYS.SESSION_PACKS, list);
    this.enqueue("session_packs", "upsert", pack.id);
    return pack;
  }

  deleteSessionPack(id: string): void {
    const list = this.getSessionPacks();
    this.set(STORAGE_KEYS.SESSION_PACKS, list.filter(p => p.id !== id));
    this.enqueue("session_packs", "delete", id);
  }

  // --- Waitlist CRUD (PSI-49) ---
  getWaitlist(): WaitlistEntry[] {
    return this.get<WaitlistEntry[]>(STORAGE_KEYS.WAITLIST, []);
  }

  saveWaitlistEntry(entry: WaitlistEntry): WaitlistEntry {
    const list = this.getWaitlist();
    const idx = list.findIndex(e => e.id === entry.id);
    if (idx >= 0) {
      list[idx] = entry;
    } else {
      list.push(entry);
    }
    this.set(STORAGE_KEYS.WAITLIST, list);
    this.enqueue("waitlist", "upsert", entry.id);
    return entry;
  }

  deleteWaitlistEntry(id: string): void {
    const list = this.getWaitlist();
    this.set(STORAGE_KEYS.WAITLIST, list.filter(e => e.id !== id));
    this.enqueue("waitlist", "delete", id);
  }

  // --- Reports CRUD ---
  getReports(): ClinicalReport[] {
    return this.get<ClinicalReport[]>(STORAGE_KEYS.REPORTS, seedReports);
  }

  saveReport(report: ClinicalReport): ClinicalReport {
    const list = this.getReports();
    const idx = list.findIndex(r => r.id === report.id);
    if (idx >= 0) {
      list[idx] = report;
    } else {
      list.push(report);
    }
    this.set(STORAGE_KEYS.REPORTS, list);
    this.enqueue("reports", "upsert", report.id);
    return report;
  }

  deleteReport(id: string): void {
    const list = this.getReports();
    this.set(STORAGE_KEYS.REPORTS, list.filter(r => r.id !== id));
    this.enqueue("reports", "delete", id);
  }

  // --- Clinical Templates CRUD ---
  getTemplates(): ClinicalTemplate[] {
    return this.get<ClinicalTemplate[]>(STORAGE_KEYS.TEMPLATES, seedTemplates);
  }

  saveTemplate(template: ClinicalTemplate): ClinicalTemplate {
    const list = this.getTemplates();
    const idx = list.findIndex(t => t.id === template.id);
    if (idx >= 0) {
      list[idx] = template;
    } else {
      list.push(template);
    }
    this.set(STORAGE_KEYS.TEMPLATES, list);
    this.enqueue("templates", "upsert", template.id);
    return template;
  }

  deleteTemplate(id: string): void {
    const list = this.getTemplates();
    this.set(STORAGE_KEYS.TEMPLATES, list.filter(t => t.id !== id));
    this.enqueue("templates", "delete", id);
  }

  // --- Notifications CRUD ---
  getNotifications(): SystemNotification[] {
    return this.get<SystemNotification[]>(STORAGE_KEYS.NOTIFICATIONS, seedNotifications);
  }

  saveNotification(notif: SystemNotification): SystemNotification {
    const list = this.getNotifications();
    const idx = list.findIndex(n => n.id === notif.id);
    if (idx >= 0) {
      list[idx] = notif;
    } else {
      list.push(notif);
    }
    this.set(STORAGE_KEYS.NOTIFICATIONS, list);

    // PSI-28: cuando llega una notificación de riesgo clínico (creada por el
    // servidor tras detectar PHQ-9 ítem 9 positivo), crear tareas de contacto
    // para todos los profesionales asociados con consentimiento de compartición.
    if (notif.type === "clinical_risk") {
      const patient = this.getPatients().find(
        p => p.name === notif.recipientName || p.id === notif.recipientName
      );
      if (patient?.linkedContacts?.length) {
        patient.linkedContacts.forEach((lc, idx) => {
          if (lc.consentForSharing?.granted) {
            this.createContactTask({
              patientId: patient.id,
              patientName: patient.name,
              linkedContactId: String(idx),
              linkedContactName: lc.name,
              linkedContactPhone: lc.phone,
              linkedContactEmail: lc.email,
              reason: "phq9_item9",
              priority: "high",
            });
          }
        });
      }
    }

    this.enqueue("notifications", "upsert", notif.id);
    return notif;
  }

  // --- Portal tokens (PSI-25): solo lectura desde sync (`pullAll`). El
  // cliente nunca crea/borra tokens en v1 (los genera el servidor al enviar
  // el recordatorio), así que NO se encola en el outbox.
  getPortalTokens(): PortalToken[] {
    return this.get<PortalToken[]>(STORAGE_KEYS.PORTAL_TOKENS, []);
  }

  savePortalToken(token: PortalToken): void {
    const list = this.getPortalTokens();
    const idx = list.findIndex(t => t.id === token.id);
    if (idx >= 0) {
      list[idx] = token;
    } else {
      list.push(token);
    }
    this.set(STORAGE_KEYS.PORTAL_TOKENS, list);
  }

  // --- Marcador de materialización de escalas autoadministradas (PSI-26) ---
  // Evita reprocesar el mismo token de assessment en cada `pullAll()` una vez
  // que su resultado ya se copió a la `PastEvaluation` del paciente. Simple
  // marcador local, sin `enqueue` (no es un dato a sincronizar).
  getMaterializedAssessmentIds(): string[] {
    return this.get<string[]>(STORAGE_KEYS.MATERIALIZED_ASSESSMENTS, []);
  }

  markAssessmentMaterialized(tokenId: string): void {
    const ids = this.getMaterializedAssessmentIds();
    if (!ids.includes(tokenId)) {
      this.set(STORAGE_KEYS.MATERIALIZED_ASSESSMENTS, [...ids, tokenId]);
    }
  }

  // --- EMA entries (PSI-34): diario entre sesiones del paciente --------------
  //getEmaEntries para un paciente ordenadas por fecha descending.
  getEmaEntries(patientId: string): EmaEntry[] {
    return this.get<EmaEntry[]>(STORAGE_KEYS.EMA_ENTRIES, [])
      .filter(e => e.patientId === patientId)
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  /**getAllEmaEntries para sync (trae todas, sin filtrar por paciente). */
  getAllEmaEntries(): EmaEntry[] {
    return this.get<EmaEntry[]>(STORAGE_KEYS.EMA_ENTRIES, []);
  }

  /** Upsert de una entrada EMA (una por fecha, upsert = replace). */
  saveEmaEntry(entry: EmaEntry): void {
    const list = this.get<EmaEntry[]>(STORAGE_KEYS.EMA_ENTRIES, []);
    const idx = list.findIndex(e => e.id === entry.id);
    if (idx >= 0) {
      list[idx] = entry;
    } else {
      list.push(entry);
    }
    this.set(STORAGE_KEYS.EMA_ENTRIES, list);
    this.enqueue("ema_entries", "upsert", entry.id);
  }

  // --- Security Config CRUD ---
  getSecurityConfig(): SecurityConfig {
    return this.get<SecurityConfig>(STORAGE_KEYS.SECURITY, seedSecurityConfig);
  }

  saveSecurityConfig(config: SecurityConfig): void {
    this.set(STORAGE_KEYS.SECURITY, config);
  }

  // --- Adaptive Machine Learning Vocabulary Dictionary ---
  getVocabulary() {
    return this.get<typeof INITIAL_VOCABULARY>(STORAGE_KEYS.VOCABULARY, INITIAL_VOCABULARY);
  }

  /**
   * Learns and updates frequencies of words and consecutive bigrams to feed the auto-suggest.
   */
  learnFromText(text: string): void {
    const vocab = this.getVocabulary();
    // Normalize and clean text (remove punctuation, lower-case)
    const words = text
      .toLowerCase()
      .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"'\n]/g, " ")
      .split(/\s+/)
      .filter(w => w.length > 2); // only learn words longer than 2 characters

    for (let i = 0; i < words.length; i++) {
      const current = words[i];
      if (!current) continue;

      if (!vocab[current]) {
        vocab[current] = { count: 0, nextWords: {} };
      }
      vocab[current].count++;

      // Learn transition to the next word
      if (i < words.length - 1) {
        const next = words[i + 1];
        if (next && next.length > 2) {
          vocab[current].nextWords[next] = (vocab[current].nextWords[next] || 0) + 1;
        }
      }
    }
    this.set(STORAGE_KEYS.VOCABULARY, vocab);
  }

  /**
   * Gets autocomplete suggestions based on the last typed words
   */
  getSuggestions(lastWord: string, contextWord?: string): string[] {
    const vocab = this.getVocabulary();
    const normalizedLast = lastWord.toLowerCase().trim();
    const normalizedContext = contextWord?.toLowerCase().trim();

    // 1. If we have a context word and it exists in the vocabulary, suggest its frequent consecutive words
    if (normalizedContext && vocab[normalizedContext]) {
      const nextWordsObj = vocab[normalizedContext].nextWords;
      const sortedNextWords = Object.keys(nextWordsObj)
        .sort((a, b) => nextWordsObj[b] - nextWordsObj[a])
        .filter(w => w.startsWith(normalizedLast));

      if (sortedNextWords.length > 0) {
        return sortedNextWords.slice(0, 5);
      }
    }

    // 2. Otherwise, find words starting with the typed fragment sorted by global usage count
    const matches = Object.keys(vocab)
      .filter(word => word.startsWith(normalizedLast))
      .sort((a, b) => vocab[b].count - vocab[a].count)
      .slice(0, 5);

    return matches;
  }

  // Private Helper: generate automated notifications for an appointment.
  // Usa IDs deterministas para evitar duplicados si se llama más de una vez.
  private createSystemNotificationsForApp(app: Appointment): void {
    const list = this.getNotifications();
    const existingIds = new Set(list.map(n => n.id));
    const now = new Date().toISOString();

    // Consentimiento del paciente PARA NOTIFICACIONES (email/WhatsApp).
    // Sin consentimiento expreso no se generan avisos al paciente (RGPD).
    const patient = this.getPatients().find(p => p.id === app.patientId);
    const hasConsent = patient?.notificationConsent === true;

    const emailId = `notif-auto-${app.id}-email`;
    const waId = `notif-auto-${app.id}-wa`;
    const docId = `notif-auto-${app.id}-doc`;

    if (app.patientNotificationEmail && !existingIds.has(emailId)) {
      list.push({
        id: emailId,
        recipientType: "patient",
        recipientName: app.patientName,
        message: hasConsent
          ? `Recordatorio de Cita Médica: Estimado/a ${app.patientName}, le recordamos su cita el próximo ${app.date} a las ${app.time} con su terapeuta.`
          : `Recordatorio NO enviado a ${app.patientName}: el paciente no ha otorgado consentimiento para recibir notificaciones por email.`,
        type: "appointment_reminder",
        date: now,
        channel: "email",
        status: hasConsent ? "sent" : "blocked_no_consent"
      });
    }

    if (app.patientNotificationWhatsApp && !existingIds.has(waId)) {
      list.push({
        id: waId,
        recipientType: "patient",
        recipientName: app.patientName,
        message: hasConsent
          ? `Hola ${app.patientName}, recordatorio de tu consulta psicológica este ${app.date} a las ${app.time}. Responde CONFIRMAR para validar tu asistencia.`
          : `Recordatorio NO enviado a ${app.patientName}: el paciente no ha otorgado consentimiento para recibir notificaciones por WhatsApp.`,
        type: "appointment_reminder",
        date: now,
        channel: "whatsapp",
        status: hasConsent ? "sent" : "blocked_no_consent"
      });
    }

    if (!existingIds.has(docId)) {
      list.push({
        id: docId,
        recipientType: "doctor",
        recipientName: "Terapeuta",
        message: `Nueva cita agendada con ${app.patientName} el día ${app.date} a las ${app.time}.`,
        type: "appointment_reminder",
        date: now,
        channel: "system",
        status: "sent"
      });
    }

    this.set(STORAGE_KEYS.NOTIFICATIONS, list);
  }

  // --- Audit Logs ---
  getAuditLogs(): AuditLogEntry[] {
    return this.get<AuditLogEntry[]>(STORAGE_KEYS.AUDIT_LOGS, []);
  }

  addAuditLog(entry: Omit<AuditLogEntry, "id" | "timestamp">): AuditLogEntry {
    const logs = this.getAuditLogs();
    const newEntry: AuditLogEntry = {
      ...entry,
      id: `audit-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      timestamp: new Date().toISOString()
    };
    logs.unshift(newEntry);
    this.set(STORAGE_KEYS.AUDIT_LOGS, logs);
    this.enqueue("audit_logs", "upsert", newEntry.id);
    return newEntry;
  }

  /** Inserta o reemplaza un log por id (idempotente, usado por el pull de sync). */
  upsertAuditLog(entry: AuditLogEntry): void {
    const logs = this.getAuditLogs().filter(l => l.id !== entry.id);
    logs.unshift(entry);
    logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    this.set(STORAGE_KEYS.AUDIT_LOGS, logs);
  }

  /**
   * Reescribe el nombre del paciente en TODO el histórico de audit logs (y las
   * menciones del nombre original dentro del texto libre `details`). Necesario
   * al anonimizar: la anonimización no debe dejar el nombre real filtrado en
   * logs antiguos. Encola cada entrada modificada para propagar el cambio.
   */
  scrubAuditLogsForPatient(patientId: string, originalName: string, anonName: string): void {
    if (!originalName) return;
    const logs = this.getAuditLogs();
    let changed = false;
    const updated = logs.map(l => {
      if (l.patientId !== patientId && !l.details.includes(originalName)) return l;
      changed = true;
      return {
        ...l,
        patientName: l.patientId === patientId ? anonName : l.patientName,
        details: l.details.split(originalName).join(anonName),
      };
    });
    if (!changed) return;
    this.set(STORAGE_KEYS.AUDIT_LOGS, updated);
    updated.forEach(l => this.enqueue("audit_logs", "upsert", l.id));
  }

  // -------------------------------------------------------------------------
  // Suggestion feedback (PSI-22)
  // -------------------------------------------------------------------------

  getSuggestionFeedback(): SuggestionFeedback[] {
    return this.get<SuggestionFeedback[]>(STORAGE_KEYS.SUGGESTION_FEEDBACK, []);
  }

  /** Feedback sobre una sugerencia del Supervisor IA (aceptado/descartado + razón).
   *  Se sincroniza a Supabase como tabla `suggestion_feedback`. */
  addSuggestionFeedback(feedback: Omit<SuggestionFeedback, "id" | "timestamp">): SuggestionFeedback {
    const feedbacks = this.getSuggestionFeedback();
    const entry: SuggestionFeedback = {
      ...feedback,
      id: `sf-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      timestamp: new Date().toISOString(),
    };
    feedbacks.unshift(entry);
    this.set(STORAGE_KEYS.SUGGESTION_FEEDBACK, feedbacks);
    this.enqueue("suggestion_feedback", "upsert", entry.id);
    return entry;
  }

  /** Actualiza el feedback de una sugerencia ya existente ( idempotente). */
  upsertSuggestionFeedback(entry: SuggestionFeedback): void {
    const feedbacks = this.getSuggestionFeedback().filter(f => f.id !== entry.id);
    feedbacks.unshift(entry);
    this.set(STORAGE_KEYS.SUGGESTION_FEEDBACK, feedbacks);
  }

  // -------------------------------------------------------------------------
  // Contact tasks — tareas de contacto con profesionales asociados (PSI-28)
  // -------------------------------------------------------------------------

  getContactTasks(): ContactTask[] {
    return this.get<ContactTask[]>(STORAGE_KEYS.CONTACT_TASKS, []);
  }

  /** Tareas pendientes de un paciente concreto (PSI-28). */
  getContactTasksByPatient(patientId: string): ContactTask[] {
    return this.getContactTasks().filter(t => t.patientId === patientId);
  }

  /** Todas las tareas pendientes (PSI-28) ordenadas por prioridad y fecha. */
  getPendingContactTasks(): ContactTask[] {
    return this.getContactTasks()
      .filter(t => t.status === "pending")
      .sort((a, b) => {
        if (a.priority !== b.priority) return a.priority === "high" ? -1 : 1;
        return a.createdAt.localeCompare(b.createdAt);
      });
  }

  /** Crea una tarea de contacto con un profesional (PSI-28).
   *  Idempotente: si ya existe una tarea pendiente para el mismo paciente,
   *  contacto y razón, no crea duplicado. */
  createContactTask(params: Omit<ContactTask, "id" | "status" | "createdAt" | "resolvedAt">): ContactTask | null {
    const existing = this.getContactTasks().some(
      t => t.patientId === params.patientId &&
           t.linkedContactId === params.linkedContactId &&
           t.reason === params.reason &&
           t.status === "pending"
    );
    if (existing) return null;

    const task: ContactTask = {
      ...params,
      id: `ct-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    const tasks = this.getContactTasks();
    tasks.unshift(task);
    this.set(STORAGE_KEYS.CONTACT_TASKS, tasks);
    this.enqueue("contact_tasks", "upsert", task.id);
    return task;
  }

  /** Resuelve una tarea de contacto (PSI-28). */
  resolveContactTask(taskId: string, notes?: string): void {
    const tasks = this.getContactTasks();
    const idx = tasks.findIndex(t => t.id === taskId);
    if (idx < 0) return;
    tasks[idx] = { ...tasks[idx], status: "contacted", resolvedAt: new Date().toISOString(), notes };
    this.set(STORAGE_KEYS.CONTACT_TASKS, tasks);
    this.enqueue("contact_tasks", "upsert", taskId);
  }

  /** Descarta una tarea de contacto (PSI-28). */
  dismissContactTask(taskId: string): void {
    const tasks = this.getContactTasks();
    const idx = tasks.findIndex(t => t.id === taskId);
    if (idx < 0) return;
    tasks[idx] = { ...tasks[idx], status: "dismissed", resolvedAt: new Date().toISOString() };
    this.set(STORAGE_KEYS.CONTACT_TASKS, tasks);
    this.enqueue("contact_tasks", "upsert", taskId);
  }

  /** Upsert de contact task (usado por el pull de sync). */
  saveContactTask(task: ContactTask): void {
    const tasks = this.getContactTasks();
    const idx = tasks.findIndex(t => t.id === task.id);
    if (idx >= 0) {
      tasks[idx] = task;
    } else {
      tasks.unshift(task);
    }
    this.set(STORAGE_KEYS.CONTACT_TASKS, tasks);
  }

  /** Upsert de referral audit entry (usado por el pull de sync). */
  saveReferralAuditEntry(entry: ReferralAuditEntry): void {
    const entries = this.getReferralAudit();
    const idx = entries.findIndex(e => e.id === entry.id);
    if (idx >= 0) {
      entries[idx] = entry;
    } else {
      entries.unshift(entry);
    }
    this.set(STORAGE_KEYS.REFERRAL_AUDIT, entries);
  }

  // -------------------------------------------------------------------------
  // PHQ-9 item 9 — riesgo de suicidio (PSI-26 + PSI-28)
  // -------------------------------------------------------------------------

  /**
   * Verifica si el ítem 9 del PHQ-9 (ideación suicida) es positivo y crea
   * tareas de contacto para profesionales con consentimiento (PSI-28).
   * Se invoca desde el endpoint de portal tras recibir un assessment.
   * @param patientId  ID del paciente
   * @param item9Score puntuación del ítem 9 (0=None, 1=Few days, 2=More than half, 3=Nearly every day)
   */
  checkPhq9Item9Risk(patientId: string, item9Score: number): void {
    if (item9Score <= 0) return;
    const patient = this.getPatients().find(p => p.id === patientId);
    if (!patient?.linkedContacts?.length) return;

    patient.linkedContacts.forEach((lc, idx) => {
      if (lc.consentForSharing?.granted) {
        this.createContactTask({
          patientId: patient.id,
          patientName: patient.name,
          linkedContactId: String(idx),
          linkedContactName: lc.name,
          linkedContactPhone: lc.phone,
          linkedContactEmail: lc.email,
          reason: "phq9_item9",
          priority: "high",
        });
      }
    });
  }

  // -------------------------------------------------------------------------
  // Referral audit — registro de derivaciones enviadas (PSI-28)
  // -------------------------------------------------------------------------

  getReferralAudit(): ReferralAuditEntry[] {
    return this.get<ReferralAuditEntry[]>(STORAGE_KEYS.REFERRAL_AUDIT, []);
  }

  /** Auditoría de derivaciones de un paciente concreto (PSI-28). */
  getReferralAuditByPatient(patientId: string): ReferralAuditEntry[] {
    return this.getReferralAudit().filter(r => r.patientId === patientId);
  }

  /** Registra una derivación enviada (PSI-28). */
  addReferralAuditEntry(entry: Omit<ReferralAuditEntry, "id" | "createdAt">): ReferralAuditEntry {
    const audit: ReferralAuditEntry = {
      ...entry,
      id: `ra-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      createdAt: new Date().toISOString(),
    };
    const entries = this.getReferralAudit();
    entries.unshift(audit);
    this.set(STORAGE_KEYS.REFERRAL_AUDIT, entries);
    this.enqueue("referral_audit", "upsert", audit.id);
    return audit;
  }
}

export const localDB = new LocalDB();
