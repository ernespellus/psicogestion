/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Validación de DNI/NIE españoles (algoritmo mod-23) y detección de expedientes
// duplicados por documento. El DNI se usa además para la contraseña de los
// exportes protegidos, así que conviene detectarlo mal tecleado cuanto antes.

import { Patient } from "../types";

const DNI_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";

/** Normaliza un documento: sin espacios ni guiones, en mayúsculas. */
export function normalizeDNI(value: string): string {
  return value.replace(/[\s-]/g, "").toUpperCase();
}

/**
 * Comprueba la letra de control de un DNI (8 dígitos + letra) o NIE (X/Y/Z +
 * 7 dígitos + letra). Devuelve false para cualquier otro formato (pasaportes
 * u otros documentos no se validan aquí).
 */
export function isValidDNI(value: string): boolean {
  const v = normalizeDNI(value);

  const dni = /^(\d{8})([A-Z])$/.exec(v);
  if (dni) return DNI_LETTERS[Number(dni[1]) % 23] === dni[2];

  const nie = /^([XYZ])(\d{7})([A-Z])$/.exec(v);
  if (nie) {
    const prefix = { X: "0", Y: "1", Z: "2" }[nie[1] as "X" | "Y" | "Z"];
    return DNI_LETTERS[Number(prefix + nie[2]) % 23] === nie[3];
  }

  return false;
}

/** ¿Tiene pinta de DNI/NIE? (para decidir si mostrar el aviso de letra inválida). */
export function looksLikeDNI(value: string): boolean {
  const v = normalizeDNI(value);
  return /^\d{8}[A-Z]$/.test(v) || /^[XYZ]\d{7}[A-Z]$/.test(v) || /^\d{8}$/.test(v) || /^[XYZ]\d{7}$/.test(v);
}

/**
 * Busca otro paciente con el mismo documento (normalizado). Devuelve el
 * duplicado o null. `excludeId` permite excluir al propio paciente al editar.
 */
export function findDuplicateByDNI(dni: string, patients: Patient[], excludeId?: string): Patient | null {
  const target = normalizeDNI(dni);
  if (!target) return null;
  return patients.find(p => p.id !== excludeId && p.dni && normalizeDNI(p.dni) === target) || null;
}
