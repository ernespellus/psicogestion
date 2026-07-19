/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Utilidades de bonos de sesiones (PSI-45).
 *
 * Un bono (pack de 5 o 10 sesiones) permite al paciente pagar por adelantado
 * y deducir sesiones conforme se completan. La facturación automática (PSI-14)
 * detecta un bono activo y no duplica la factura.
 */

import type { SessionPack, Appointment } from "../types";
import { localDB } from "./localDB";

/** Duración por defecto de un bono en días (12 meses). */
export const DEFAULT_PACK_EXPIRY_DAYS = 365;

export interface PackOption {
  sessions: number;
  label: string;
  price: number; // configurable desde ajustes
}

export const DEFAULT_PACK_OPTIONS: PackOption[] = [
  { sessions: 5, label: "Pack de 5 sesiones", price: 0 },   // price=0 → usar defaultSessionPrice
  { sessions: 10, label: "Pack de 10 sesiones", price: 0 },
];

/**
 * Devuelve el bono activo de un paciente (el no caducado con sesiones restantes),
 * o null si no tiene.
 */
export function getActivePack(patientId: string): SessionPack | null {
  const packs = localDB.getSessionPacks?.() ?? [];
  const now = new Date().toISOString();
  return (
    packs.find(
      p =>
        p.patientId === patientId &&
        p.status === "active" &&
        p.sessionsRemaining > 0 &&
        (!p.expiresAt || p.expiresAt > now),
    ) ?? null
  );
}

/**
 * Deduces una sesión del bono activo de un paciente.
 * Devuelve el pack actualizado, o null si no había bono activo.
 * Si las sesiones llegan a 0, el pack pasa a "exhausted".
 */
export function deductPackSession(patientId: string, appointmentId: string): SessionPack | null {
  const pack = getActivePack(patientId);
  if (!pack) return null;

  const updated: SessionPack = {
    ...pack,
    sessionsRemaining: pack.sessionsRemaining - 1,
    status: pack.sessionsRemaining - 1 === 0 ? "exhausted" : "active",
  };

  if (localDB.saveSessionPack) {
    localDB.saveSessionPack(updated);
  }
  return updated;
}

/**
 * Crea un nuevo pack de sesiones para un paciente.
 */
export function createSessionPack(
  patientId: string,
  patientName: string,
  totalSessions: number,
  totalPaid: number,
  invoiceId?: string,
): SessionPack {
  const now = new Date();
  const expiry = new Date(now.getTime() + DEFAULT_PACK_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

  const pack: SessionPack = {
    id: crypto.randomUUID(),
    patientId,
    patientName,
    totalSessions,
    sessionsRemaining: totalSessions,
    totalPaid,
    purchaseDate: now.toISOString().split("T")[0],
    status: "active",
    invoiceId,
    expiresAt: expiry.toISOString().split("T")[0],
    createdAt: now.toISOString(),
  };

  if (localDB.saveSessionPack) {
    localDB.saveSessionPack(pack);
  }
  return pack;
}

/**
 * Determina si, al completar una cita, debe facturarse automáticamente.
 * Si hay un bono activo con sesiones suficientes → no factura (deduce del bono).
 * Si no hay bono → factura normalmente (PSI-14).
 *
 * Devuelve { shouldInvoice: boolean; pack: SessionPack | null }
 */
export function shouldInvoiceForAppointment(
  appointment: Appointment,
): { shouldInvoice: boolean; pack: SessionPack | null } {
  const pack = getActivePack(appointment.patientId);
  if (pack && pack.sessionsRemaining > 0) {
    return { shouldInvoice: false, pack };
  }
  return { shouldInvoice: true, pack: null };
}
