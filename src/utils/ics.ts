/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Generación de archivos iCalendar (.ics) para citas, de modo que el paciente
// (o el propio terapeuta) pueda añadirlas a Google/Apple/Outlook Calendar.
// El evento usa hora local "flotante" (sin TZID), suficiente para consulta local.

import { Appointment } from "../types";
import { localDB } from "./localDB";

/** Fecha-hora local en formato iCalendar YYYYMMDDTHHMMSS. */
function icsDateTime(date: string, time: string, addMinutes = 0): string {
  const d = new Date(`${date}T${time}:00`);
  d.setMinutes(d.getMinutes() + addMinutes);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`;
}

/** Escapa los caracteres especiales de texto iCalendar (RFC 5545). */
function icsEscape(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

/** Construye el contenido .ics de una cita. Puro y testeable. */
export function buildAppointmentICS(app: Appointment, clinicName?: string): string {
  const clinic = clinicName || "Consulta de Psicología";
  const duration = app.durationMinutes || 50;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PsicoGestion//Agenda Clinica//ES",
    "BEGIN:VEVENT",
    `UID:${app.id}@psicogestion`,
    `DTSTAMP:${icsDateTime(app.date, app.time)}`,
    `DTSTART:${icsDateTime(app.date, app.time)}`,
    `DTEND:${icsDateTime(app.date, app.time, duration)}`,
    `SUMMARY:${icsEscape(`Sesión — ${clinic}`)}`,
    `DESCRIPTION:${icsEscape(`Cita de ${app.patientName} (${duration} min).`)}`,
    "STATUS:CONFIRMED",
    "BEGIN:VALARM",
    "TRIGGER:-PT24H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsEscape("Recordatorio de sesión mañana")}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

/** Descarga el .ics de la cita en el navegador. */
export function downloadAppointmentICS(app: Appointment): void {
  const clinicName = localDB.getSettings().clinicName;
  const blob = new Blob([buildAppointmentICS(app, clinicName)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `cita-${app.date}-${app.time.replace(":", "")}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
