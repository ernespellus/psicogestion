/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Parser e importador de pacientes desde CSV/Excel (PSI-54).
 *
 * Todo local en el navegador — el fichero nunca sale del dispositivo.
 * Validación exhaustiva antes de escribir: DNI, emails, fechas, duplicados.
 */

import type { Patient } from "../types";
import { localDB } from "./localDB";
import { isValidDNI } from "./dni";

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export type ColumnKey =
  | "name"
  | "surname"
  | "email"
  | "phone"
  | "dni"
  | "dateOfBirth"
  | "address"
  | "notes"
  | "customField"
  | "ignore";

export interface ColumnMapping {
  sourceColumn: string; // Cabecera original del CSV
  targetKey: ColumnKey;
}

export interface ParsedRow {
  rowIndex: number; // 1-based (para mostrar al usuario)
  raw: Record<string, string>;
  parsed: Partial<Patient>;
  errors: string[]; // errores de validación
  selected: boolean; // si se importa o no
}

export interface ImportResult {
  total: number;
  imported: number;
  skipped: number;
  errors: string[];
  patients: Patient[];
}

// ---------------------------------------------------------------------------
// Autodetección de columnas por cabecera
// ---------------------------------------------------------------------------

const COLUMN_PATTERNS: Record<ColumnKey, string[]> = {
  name: ["nombre", "name", "nombre completo", "paciente", "cliente", "patient"],
  surname: ["apellido", "surname", "apellidos", "lastname"],
  email: ["email", "e-mail", "correo", "mail", "emailaddress"],
  phone: ["telefono", "teléfono", "phone", "móvil", "movil", "mobile", "tel"],
  dni: ["dni", "nif", "nie", "documento", "id", "dni/nif"],
  dateOfBirth: ["fecha nacimiento", "fecha de nacimiento", "date of birth", "dob", "birthdate", "nacimiento"],
  address: ["direccion", "dirección", "address", "domicilio", "calle"],
  notes: ["notas", "notes", "observaciones", "observaciones paciente"],
  customField: [], // nunca se autocompleta — el usuario elige
  ignore: [],
};

/** Autodetecta la columna objetivo más probable a partir de la cabecera. */
export function autoDetectColumn(header: string): ColumnKey {
  const h = header.trim().toLowerCase();
  for (const [key, patterns] of Object.entries(COLUMN_PATTERNS)) {
    if (patterns.some(p => h.includes(p))) return key as ColumnKey;
  }
  return "ignore";
}

/** Propone un mapeo inicial automático para todas las cabeceras. */
export function autoDetectMapping(headers: string[]): ColumnMapping[] {
  const usedTargets = new Set<ColumnKey>();
  const mapping: ColumnMapping[] = [];

  for (const header of headers) {
    let target = autoDetectColumn(header);
    // Si ya se usó esta target, marcar como ignore
    if (usedTargets.has(target) && target !== "ignore") {
      // Asignar la primera disponible que no esté usada
      const allKeys: ColumnKey[] = ["name", "surname", "email", "phone", "dni", "dateOfBirth", "address", "notes", "ignore"];
      target = allKeys.find(k => !usedTargets.has(k)) ?? "ignore";
    }
    if (target !== "ignore") usedTargets.add(target);
    mapping.push({ sourceColumn: header, targetKey: target });
  }

  return mapping;
}

// ---------------------------------------------------------------------------
// Parsing CSV
// ---------------------------------------------------------------------------

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const next = line[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        current += '"';
        i++; // skip next quote
      } else if (char === '"') {
        inQuotes = false;
      } else {
        current += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ",") {
        result.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCSV(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter(line => line.trim().length > 0);
  return lines.map(parseCSVLine);
}

// ---------------------------------------------------------------------------
// Parsing Excel (xlsx) — solo columnas, sin filas de datos
// ---------------------------------------------------------------------------

export async function parseExcelColumns(buffer: ArrayBuffer): Promise<string[]> {
  const XlsxPopulate = (await import("xlsx-populate")).default;
  const wb = await XlsxPopulate.load(buffer);
  const ws = wb.sheet(0);
  if (!ws) throw new Error("La hoja está vacía");

  const usedRange = ws.usedRange();
  if (!usedRange) return [];

  const firstRow: string[] = [];
  for (let c = usedRange.minColumn(); c <= usedRange.maxColumn(); c++) {
    const val = ws.cell(usedRange.minRow(), c).value();
    firstRow.push(val != null ? String(val) : "");
  }
  return firstRow;
}

export async function parseExcelRows(buffer: ArrayBuffer): Promise<string[][]> {
  const XlsxPopulate = (await import("xlsx-populate")).default;
  const wb = await XlsxPopulate.load(buffer);
  const ws = wb.sheet(0);
  if (!ws) throw new Error("La hoja está vacía");

  const usedRange = ws.usedRange();
  if (!usedRange) return [];

  const rows: string[][] = [];
  for (let r = usedRange.minRow(); r <= usedRange.maxRow(); r++) {
    const row: string[] = [];
    for (let c = usedRange.minColumn(); c <= usedRange.maxColumn(); c++) {
      const val = ws.cell(r, c).value();
      row.push(val != null ? String(val) : "");
    }
    rows.push(row);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Validación de campos
// ---------------------------------------------------------------------------

function validateEmail(email: string): boolean {
  if (!email) return true; // opcional
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function validateDate(dateStr: string): boolean {
  if (!dateStr) return true; // opcional
  const t = dateStr.trim();
  // Acepta YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) {
    const d = new Date(t);
    return !isNaN(d.getTime());
  }
  // Acepta DD/MM/YYYY
  const m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) {
    const d = new Date(parseInt(m[3]), parseInt(m[2]) - 1, parseInt(m[1]));
    return !isNaN(d.getTime());
  }
  // Acepta DD-MM-YYYY
  const m2 = t.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (m2) {
    const d = new Date(parseInt(m2[3]), parseInt(m2[2]) - 1, parseInt(m2[1]));
    return !isNaN(d.getTime());
  }
  return false;
}

function parseDate(dateStr: string): string | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  // Si es YYYY-MM-DD ya está bien
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  // Si es DD/MM/YYYY → convertir
  const m = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  // DD-MM-YYYY
  const m2 = trimmed.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (m2) return `${m2[3]}-${m2[2]}-${m2[1]}`;
  return null;
}

function normalizePhone(phone: string): string {
  return phone.replace(/[^\d+\s]/g, "").trim();
}

// ---------------------------------------------------------------------------
// Parseo de filas según mapeo
// ---------------------------------------------------------------------------

export function parseRows(
  headers: string[],
  rows: string[][],
  mapping: ColumnMapping[],
): ParsedRow[] {
  const headerToIndex = new Map<string, number>();
  headers.forEach((h, i) => headerToIndex.set(h, i));

  // Index existing patients by DNI and email for duplicate detection
  const existingPatients = localDB.getPatients();
  const existingDnis = new Set(existingPatients.map(p => p.dni?.toLowerCase()).filter(Boolean));
  const existingEmails = new Set(
    existingPatients.flatMap(p => [p.email, ...(p.customFields?.email ?? [])]).filter(Boolean).map(e => e.toLowerCase()),
  );

  const results: ParsedRow[] = [];

  for (let i = 0; i < rows.length; i++) {
    const rowValues = rows[i];
    const rowIndex = i + 2; // +2 porque fila 1 = cabecera
    const raw: Record<string, string> = {};
    const parsed: Partial<Patient> = {};
    const errors: string[] = [];

    for (const { sourceColumn, targetKey } of mapping) {
      const colIndex = headerToIndex.get(sourceColumn);
      if (colIndex === undefined) continue;
      const rawValue = (rowValues[colIndex] ?? "").trim();
      raw[sourceColumn] = rawValue;

      if (targetKey === "ignore") continue;

      switch (targetKey) {
        case "name":
          parsed.name = rawValue;
          break;
        case "surname":
          if (rawValue) {
            parsed.name = (parsed.name ? parsed.name + " " : "") + rawValue;
          }
          break;
        case "email":
          if (rawValue && !validateEmail(rawValue)) {
            errors.push(`Email inválido: ${rawValue}`);
          } else if (rawValue && existingEmails.has(rawValue.toLowerCase())) {
            errors.push(`Email ya registrado: ${rawValue}`);
          }
          parsed.email = rawValue || undefined;
          break;
        case "phone":
          parsed.phone = rawValue ? normalizePhone(rawValue) : undefined;
          break;
        case "dni":
          if (rawValue) {
            const normalizedDni = rawValue.toUpperCase().replace(/[^A-Z0-9]/g, "");
            if (!isValidDNI(normalizedDni)) {
              errors.push(`DNI/NIE inválido: ${rawValue}`);
            } else if (existingDnis.has(normalizedDni.toLowerCase())) {
              errors.push(`DNI ya registrado: ${rawValue}`);
            }
            parsed.dni = normalizedDni;
          }
          break;
        case "dateOfBirth":
          if (rawValue) {
            if (!validateDate(rawValue)) {
              errors.push(`Fecha de nacimiento inválida: ${rawValue}`);
            } else {
              const parsedDate = parseDate(rawValue);
              if (parsedDate) {
                parsed.dateOfBirth = parsedDate;
              } else {
                errors.push(`Fecha de nacimiento no procesable: ${rawValue}`);
              }
            }
          }
          break;
        case "address":
          if (rawValue) {
            parsed.customFields = { ...(parsed.customFields ?? {}), address: rawValue };
          }
          break;
        case "notes":
          if (rawValue) {
            parsed.customFields = { ...(parsed.customFields ?? {}), notes: rawValue };
          }
          break;
        case "customField":
          // customFields se gestiona como clave-valor
          break;
      }
    }

    // Error si no tiene nombre ni email ni DNI (no se puede identificar)
    if (!parsed.name && !parsed.email && !parsed.dni) {
      errors.push("Falta identificar al paciente (nombre, email o DNI obligatorios)");
    }

    results.push({
      rowIndex,
      raw,
      parsed,
      errors,
      selected: errors.length === 0, // importar por defecto si no hay errores
    });
  }

  return results;
}

// ---------------------------------------------------------------------------
// Importación real
// ---------------------------------------------------------------------------

export function importPatients(parsedRows: ParsedRow[]): ImportResult {
  const selected = parsedRows.filter(r => r.selected && r.errors.length === 0);
  const patients: Patient[] = [];
  const errors: string[] = [];

  for (const row of selected) {
    try {
      const patient: Patient = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        name: row.parsed.name ?? "Sin nombre",
        email: row.parsed.email ?? "",
        phone: row.parsed.phone ?? "",
        dni: row.parsed.dni,
        dateOfBirth: row.parsed.dateOfBirth ?? "",
        gender: "",
        status: "active",
        customFields: row.parsed.customFields ?? {},
      };
      localDB.savePatient(patient);
      patients.push(patient);
    } catch (err: any) {
      errors.push(`Fila ${row.rowIndex}: error al guardar — ${err.message}`);
    }
  }

  // Audit log
  if (patients.length > 0) {
    try {
      localDB.addAuditLog({
        action: "IMPORT_PATIENTS",
        details: `Importados ${patients.length} pacientes desde CSV/Excel`,
        patientId: undefined,
        patientName: "Sistema",
      });
    } catch (_) {}
  }

  return {
    total: parsedRows.length,
    imported: patients.length,
    skipped: parsedRows.length - patients.length,
    errors,
    patients,
  };
}
