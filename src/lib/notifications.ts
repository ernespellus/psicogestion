/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Envío REAL de recordatorios de cita (email/WhatsApp) a través del backend.
// Respeta el consentimiento del paciente (sin consentimiento → blocked_no_consent)
// y registra una SystemNotification con el estado real del envío.

import { apiFetch } from "./api";
import { localDB } from "../utils/localDB";
import { Appointment, Patient, SystemNotification } from "../types";

export type ReminderChannel = "email" | "whatsapp";
export interface ReminderResult {
  channel: ReminderChannel;
  status: SystemNotification["status"] | "simulated";
  providerId?: string;
  error?: string;
}

function mapStatus(s: string): SystemNotification["status"] {
  // 'simulated' (sin proveedor configurado) se registra como 'sent' a efectos de UI.
  if (s === "sent" || s === "simulated") return "sent";
  if (s === "failed") return "failed";
  if (s === "blocked_no_consent") return "blocked_no_consent";
  return "pending";
}

/**
 * Envía un recordatorio por el canal indicado y registra el resultado.
 * El destinatario es el email/teléfono del paciente según el canal.
 */
export async function sendAppointmentReminder(
  app: Appointment,
  patient: Patient,
  channel: ReminderChannel,
): Promise<ReminderResult> {
  const consent = patient.notificationConsent === true;
  const to = channel === "email" ? patient.email : patient.phone;

  let result: ReminderResult = { channel, status: "failed" };

  if (!consent) {
    result = { channel, status: "blocked_no_consent" };
  } else if (!to) {
    result = { channel, status: "failed", error: channel === "email" ? "El paciente no tiene email." : "El paciente no tiene teléfono." };
  } else {
    try {
      const resp = await apiFetch("/api/notify/appointment-reminder", {
        method: "POST",
        body: JSON.stringify({
          channel,
          to,
          consent,
          patientName: patient.name,
          date: app.date,
          time: app.time,
          // Permite al servidor generar un token del portal (PSI-25) y añadir
          // el link de gestión de la cita al mensaje. No cambia la firma
          // pública de esta función.
          appointmentId: app.id,
          patientId: patient.id,
        }),
      });
      const data = await resp.json();
      result = { channel, status: data.status, providerId: data.providerId, error: data.error };
    } catch (err: any) {
      result = { channel, status: "failed", error: err?.message || String(err) };
    }
  }

  // Registrar el resultado como notificación del sistema (con estado real).
  const notif: SystemNotification = {
    id: `notif-${channel}-${app.id}-${Date.now()}`,
    recipientType: "patient",
    recipientName: app.patientName,
    message: result.status === "blocked_no_consent"
      ? `Recordatorio ${channel} NO enviado a ${app.patientName}: sin consentimiento de notificaciones.`
      : result.status === "failed"
        ? `Fallo al enviar recordatorio ${channel} a ${app.patientName}: ${result.error || "error desconocido"}`
        : `Recordatorio ${channel} enviado a ${app.patientName} para la cita del ${app.date} ${app.time}.`,
    type: "appointment_reminder",
    date: new Date().toISOString(),
    channel,
    status: mapStatus(result.status),
  };
  localDB.saveNotification(notif);

  // Si al menos un envío fue exitoso, marcamos la cita como notificada.
  if (result.status === "sent" || result.status === "simulated") {
    localDB.saveAppointment({ ...app, notificationSent: true });
  }

  return result;
}
