/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Lógica de facturación compartida: numeración correlativa, marcado automático
// de vencidas y generación de factura al completar una cita. Pura y testeable.

import { Appointment, Invoice } from "../types";
import { localDB } from "./localDB";

/** Fecha local en formato YYYY-MM-DD (sin desfase de zona horaria). */
export function toISODateLocal(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Siguiente número de factura del año: máximo del año actual + 1.
 * Robusto frente a borrados (no depende del número total de facturas).
 */
export function nextInvoiceNumber(invoices: Invoice[], year: number = new Date().getFullYear()): string {
  const maxNum = invoices
    .filter(i => i.invoiceNumber.startsWith(`F-${year}-`))
    .reduce((max, i) => {
      const n = parseInt(i.invoiceNumber.split("-")[2], 10);
      return isNaN(n) ? max : Math.max(max, n);
    }, 0);
  return `F-${year}-${String(maxNum + 1).padStart(3, "0")}`;
}

/**
 * Marca como 'overdue' las facturas impagadas con fecha de vencimiento pasada.
 * Devuelve la lista completa ya actualizada.
 */
export function markOverdueInvoices(): Invoice[] {
  const today = toISODateLocal();
  return localDB.getInvoices().map(inv => {
    if (inv.status === "unpaid" && inv.dueDate && inv.dueDate < today) {
      return localDB.saveInvoice({ ...inv, status: "overdue" });
    }
    return inv;
  });
}

/**
 * Genera automáticamente la factura de una cita completada usando el precio
 * por defecto de la configuración. Idempotente: si ya existe una factura para
 * esa cita, no crea otra (devuelve null).
 */
export function createInvoiceForCompletedAppointment(app: Appointment): Invoice | null {
  const invoices = localDB.getInvoices();
  if (invoices.some(i => i.appointmentId === app.id)) return null;

  const price = localDB.getSettings().defaultSessionPrice ?? 60;
  const issue = new Date();
  const due = new Date(issue.getTime() + 14 * 24 * 60 * 60 * 1000);

  const invoice: Invoice = {
    id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    patientId: app.patientId,
    patientName: app.patientName,
    appointmentId: app.id,
    invoiceNumber: nextInvoiceNumber(invoices),
    issueDate: toISODateLocal(issue),
    dueDate: toISODateLocal(due),
    items: [{
      description: `Sesión de Psicoterapia Individual (${app.date} ${app.time})`,
      quantity: 1,
      price,
    }],
    subtotal: price,
    taxRate: 0, // Exento de IVA (Art. 20.Uno.3º Ley IVA, psicología clínica)
    total: price,
    status: "unpaid",
  };
  return localDB.saveInvoice(invoice);
}

// Clave para ejecutar el mantenimiento una sola vez al día.
const HOUSEKEEPING_KEY = "psico_last_housekeeping";

/**
 * Tareas diarias de mantenimiento (se ejecutan al desbloquear la app, como
 * máximo una vez por día): marcado de facturas vencidas.
 */
export function runDailyHousekeeping(): void {
  const today = toISODateLocal();
  if (localStorage.getItem(HOUSEKEEPING_KEY) === today) return;
  localStorage.setItem(HOUSEKEEPING_KEY, today);
  markOverdueInvoices();
}
