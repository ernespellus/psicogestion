/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// PSI-27 — Secuencias de mensajes automatizados.
// Funciones PURAS para construir mensajes y verificar condiciones de disparo.
// El scheduler real vive en server.ts; estas funciones son el núcleo determinista.

import { SequenceConfig, SequenceSettings, SystemNotification } from "../types";

export const DEFAULT_SEQUENCES: SequenceSettings = {
  enabled: true,
  noShowReengagement: {
    enabled: true,
    channel: "email",
    template:
      "Hola {{nombre}}, lamentamos que no hayas podido acudir a tu cita del {{fecha}}. " +
      "Nos gustaría saber cómo estás y proponerte una nueva fecha. " +
      "Puedes gestionar tu cita aquí: {{portalLink}}",
  },
  patientReactivation: {
    enabled: true,
    channel: "email",
    followupMonths: 3,
    template:
      "Hola {{nombre}}, esperamos que estés bien. " +
      "Han pasado algunos meses desde tu última sesión en {{clinicName}} y queríamos " +
      "saber cómo te encuentras. Si te interesa retomar el seguimiento, estamos aquí. " +
      "Puedes contactar con nosotros respondiendo a este mensaje o a través del portal: {{portalLink}}",
  },
  firstAppointmentPrep: {
    enabled: true,
    channel: "email",
    template:
      "Hola {{nombre}}, te damos la bienvenida a {{clinicName}}. " +
      "Tu primera cita es el {{fecha}}. " +
      "Te agradecemos llegar con unos minutos de antelación y, si es la primera vez que " +
      "acudes a terapia psicológica, es útil que traigas cualquier documento médico o informe " +
      "relevante que tengas. " +
      "Te esperamos. Un cordial saludo.",
  },
};

/** Obtiene la configuración activa de secuencias (con valores por defecto). */
export function getSequenceSettings(settings: { sequences?: SequenceSettings }): SequenceSettings {
  return settings.sequences ? { ...DEFAULT_SEQUENCES, ...settings.sequences } : DEFAULT_SEQUENCES;
}

// ---------------------------------------------------------------------------
// Sustitución de variables en plantillas
// ---------------------------------------------------------------------------
interface TemplateVars {
  nombre?: string;
  fecha?: string;
  portalLink?: string;
  clinicName?: string;
}

/**
 * Sustituye {{variable}} en una plantilla. Deja intactas las que no se proporcionan.
 * @param template - texto con marcadores {{variable}}
 * @param vars - valores a sustituir
 */
export function applyTemplate(template: string, vars: TemplateVars): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const val = (vars as unknown as Record<string, string | undefined>)[key];
    return val != null ? String(val) : "";
  });
}

// ---------------------------------------------------------------------------
// Notificaciones: IDs deterministas para idempotencia
// ---------------------------------------------------------------------------
/** ID de notificación de reenganche post no-show para una cita. */
export function noShowNotifId(appointmentId: string): string {
  return `seq-noshow-${appointmentId}`;
}

/** ID de notificación de reactivación para un paciente y un periodo de meses. */
export function reactivationNotifId(patientId: string, months: number): string {
  return `seq-react-${patientId}-m${months}`;
}

/** ID de notificación de preparación de primera cita para un paciente. */
export function firstApptNotifId(patientId: string): string {
  return `seq-firstappt-${patientId}`;
}

// ---------------------------------------------------------------------------
// Construcción de mensajes
// ---------------------------------------------------------------------------
export function buildNoShowMessage(
  template: string,
  vars: TemplateVars,
): string {
  return applyTemplate(template, vars);
}

export function buildReactivationMessage(
  template: string,
  vars: TemplateVars,
): string {
  return applyTemplate(template, vars);
}

export function buildFirstAppointmentMessage(
  template: string,
  vars: TemplateVars,
): string {
  return applyTemplate(template, vars);
}

// ---------------------------------------------------------------------------
// Lógica de la secuencia NO-SHOW (48h después de la cita no completada)
// ---------------------------------------------------------------------------
const NO_SHOW_WINDOW_MS = 48 * 3600_000; // 48 horas

/**
 * Calcula si una cita cancelada/no-show cumple la ventana de 48h para disparar
 * la secuencia de reenganche. Retorna true una sola vez (idempotencia).
 * @param appointmentDate - fecha de la cita (YYYY-MM-DD)
 * @param appointmentTime - hora de la cita (HH:MM)
 * @param nowMs - timestamp actual en ms
 */
export function isNoShowWindowElapsed(
  appointmentDate: string,
  appointmentTime: string,
  nowMs: number,
): boolean {
  const apptMs = new Date(`${appointmentDate}T${appointmentTime}:00`).getTime();
  return nowMs >= apptMs + NO_SHOW_WINDOW_MS;
}

/**
 * Determina si una cita cancelada/no-show necesita la secuencia de reenganche.
 * Condiciones: ventana de 48h transcurrida, el paciente tiene consentimiento,
 * y la notificación no existe aún (idempotencia).
 */
export interface NoShowSequenceInput {
  appointmentId: string;
  appointmentDate: string;
  appointmentTime: string;
  patientId: string;
  patientName: string;
  patientEmail?: string;
  patientPhone?: string;
  notificationConsent: boolean;
  /** Notificaciones ya enviadas para este owner (del pull). */
  existingNotifIds: Set<string>;
  /** Seq configurada. */
  config: SequenceConfig;
  /** Portal link a incluir. */
  portalLink?: string;
  /** Nombre de la clínica. */
  clinicName?: string;
}

export interface NoShowSequenceOutput {
  shouldSend: boolean;
  notifId: string;
  channel: "email" | "whatsapp";
  recipient: string;
  message: string;
}

export function evaluateNoShowSequence(
  input: NoShowSequenceInput,
  nowMs = Date.now(),
): NoShowSequenceOutput | null {
  const { config, notificationConsent, existingNotifIds, appointmentId } = input;
  if (!config.enabled) return null;
  if (!notificationConsent) return null;
  if (!isNoShowWindowElapsed(input.appointmentDate, input.appointmentTime, nowMs)) return null;

  const notifId = noShowNotifId(appointmentId);
  if (existingNotifIds.has(notifId)) return null; // ya enviada (idempotente)

  const channel = config.channel;
  const recipient = channel === "email" ? input.patientEmail : input.patientPhone;
  if (!recipient) return null;

  const message = buildNoShowMessage(config.template, {
    nombre: input.patientName,
    portalLink: input.portalLink ?? "",
    clinicName: input.clinicName ?? "",
  });

  return { shouldSend: true, notifId, channel, recipient, message };
}

// ---------------------------------------------------------------------------
// Lógica de la secuencia de REACTIVACIÓN (paciente inactivo + meses transcurridos)
// ---------------------------------------------------------------------------

/**
 * Dado un paciente inactivo, determina si toca enviar la secuencia de reactivación.
 * Se mira `updatedAt` como proxy de cuándo quedó inactivo (trigger en BD actualiza
 * el campo al hacer la baja lógica). El periodo se controla con `followupMonths`.
 *
 * Idempotencia: una notificación por periodo de meses (m3, m6, m12…) hasta que
 * el paciente se reactive o el profesional la pause.
 */
export interface ReactivationSequenceInput {
  patientId: string;
  patientName: string;
  patientEmail?: string;
  patientPhone?: string;
  notificationConsent: boolean;
  /** updated_at de la fila del paciente (ISO). Cuando se hizo inactive. */
  inactiveSince: string;
  /** followupMonths configurado. */
  followupMonths: number;
  /** Canal preferido. */
  channel: "email" | "whatsapp";
  /** Plantilla. */
  template: string;
  existingNotifIds: Set<string>;
  portalLink?: string;
  clinicName?: string;
}

export interface ReactivationSequenceOutput {
  shouldSend: boolean;
  notifId: string;
  channel: "email" | "whatsapp";
  recipient: string;
  message: string;
}

export function evaluateReactivationSequence(
  input: ReactivationSequenceInput,
  nowMs = Date.now(),
): ReactivationSequenceOutput | null {
  const { followupMonths, channel, template, existingNotifIds, patientId, notificationConsent } = input;
  if (!notificationConsent) return null;

  const notifId = reactivationNotifId(patientId, followupMonths);
  if (existingNotifIds.has(notifId)) return null; // ya enviada este periodo

  // ¿Han transcurrido followupMonths desde inactiveSince?
  const inactiveMs = new Date(input.inactiveSince).getTime();
  const requiredMs = followupMonths * 30 * 24 * 3600_000; // aprox. 1 mes = 30 días
  if (nowMs < inactiveMs + requiredMs) return null;

  const recipient = channel === "email" ? input.patientEmail : input.patientPhone;
  if (!recipient) return null;

  const message = buildReactivationMessage(template, {
    nombre: input.patientName,
    portalLink: input.portalLink ?? "",
    clinicName: input.clinicName ?? "",
  });

  return { shouldSend: true, notifId, channel, recipient, message };
}

// ---------------------------------------------------------------------------
// Lógica de la secuencia de PRIMERA CITA (al crear la primera cita)
// ---------------------------------------------------------------------------

/**
 * Determina si la primera cita de un paciente necesita el mensaje de preparación.
 * Se verifica idempotencia buscando si ya se envió `seq-firstappt-{patientId}`.
 *
 * Esta función se invoca en el momento de crear la cita (desde el endpoint del
 * servidor o desde el cliente tras sincronizar), no desde un sweep periódico.
 */
export interface FirstAppointmentSequenceInput {
  patientId: string;
  patientName: string;
  patientEmail?: string;
  patientPhone?: string;
  appointmentDate: string;
  appointmentTime: string;
  notificationConsent: boolean;
  channel: "email" | "whatsapp";
  template: string;
  existingNotifIds: Set<string>;
  clinicName?: string;
}

export interface FirstAppointmentSequenceOutput {
  shouldSend: boolean;
  notifId: string;
  channel: "email" | "whatsapp";
  recipient: string;
  message: string;
}

export function evaluateFirstAppointmentSequence(
  input: FirstAppointmentSequenceInput,
): FirstAppointmentSequenceOutput | null {
  const { channel, template, existingNotifIds, patientId, notificationConsent } = input;
  if (!notificationConsent) return null;

  const notifId = firstApptNotifId(patientId);
  if (existingNotifIds.has(notifId)) return null; // ya enviada

  const recipient = channel === "email" ? input.patientEmail : input.patientPhone;
  if (!recipient) return null;

  const fecha = new Date(`${input.appointmentDate}T${input.appointmentTime}:00`)
    .toLocaleDateString("es-ES", { dateStyle: "full" });

  const message = buildFirstAppointmentMessage(template, {
    nombre: input.patientName,
    fecha,
    clinicName: input.clinicName ?? "",
  });

  return { shouldSend: true, notifId, channel, recipient, message };
}
