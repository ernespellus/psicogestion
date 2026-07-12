/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Exportación protegida con contraseña para documentos con datos de pacientes.
//
// Regla de contraseña (acordada): los 3 últimos DÍGITOS del DNI seguidos de las
// INICIALES del paciente, en mayúsculas. Ej.: DNI "48392019A" + "Sofía Martínez
// Ruiz"  ->  "019SMR".
//
// - PDF: cifrado nativo de jsPDF (el lector pide la contraseña al abrir).
// - Excel: cifrado estándar OOXML vía xlsx-populate (Excel pide la contraseña).

import { jsPDF } from "jspdf";

/**
 * Deriva la contraseña del documento a partir del DNI y el nombre del paciente.
 * Devuelve null si no hay datos suficientes (el llamante decide si exporta sin
 * protección o aborta).
 */
export function deriveExportPassword(dni?: string, name?: string): string | null {
  const digits = (dni || "").replace(/\D/g, "");
  if (digits.length < 3 || !name || !name.trim()) return null;
  const last3 = digits.slice(-3);
  const initials = name
    .trim()
    .split(/\s+/)
    .map(w => w.charAt(0))
    .join("")
    .toUpperCase()
    .replace(/[^A-ZÑ]/g, "");
  if (!initials) return null;
  return `${last3}${initials}`;
}

/** Pista legible para mostrar al usuario sin revelar la contraseña completa. */
export function exportPasswordHint(): string {
  return "La contraseña son los 3 últimos dígitos del DNI seguidos de las iniciales del paciente (en mayúsculas). Ej.: DNI ...019A, paciente Sofía Martínez Ruiz → 019SMR";
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Construye un jsPDF con cifrado por contraseña. Reutiliza la lógica de
 * renderizado existente del llamante (que recibe el doc ya cifrado).
 */
export function createProtectedPdf(password: string, options: any = {}): jsPDF {
  return new jsPDF({
    ...options,
    encryption: {
      userPassword: password,   // requerida para abrir
      ownerPassword: password,  // requerida para modificar/imprimir sin límites
      userPermissions: ["print", "copy"],
    },
  });
}

/**
 * Exporta una tabla a un .xlsx protegido con contraseña.
 * @param headers cabeceras de columna
 * @param rows    filas (array de arrays)
 */
export async function exportProtectedXlsx(
  headers: string[],
  rows: (string | number)[][],
  filename: string,
  password: string,
): Promise<void> {
  // Import dinámico del build de NAVEGADOR (incluye su propio cifrado y no
  // depende del módulo `crypto` de Node). Cargado sólo al exportar.
  const mod: any = await import("xlsx-populate/browser/xlsx-populate.js");
  const XlsxPopulate = mod.default || mod;

  const wb = await XlsxPopulate.fromBlankAsync();
  const sheet = wb.sheet(0);

  headers.forEach((h, c) => {
    const cell = sheet.row(1).cell(c + 1);
    cell.value(h);
    cell.style({ bold: true });
  });
  rows.forEach((row, r) => {
    row.forEach((val, c) => {
      sheet.row(r + 2).cell(c + 1).value(val as any);
    });
  });

  const blob: Blob = await wb.outputAsync({ password, type: "blob" });
  triggerDownload(blob, filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`);
}
