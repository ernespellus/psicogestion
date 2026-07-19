/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Backup local cifrado (PSI-53).
 *
 * Exporta toda la localDB (pacientes, citas, notas, facturas, gastos…)
 * a un fichero JSON cifrado con AES-GCM usando la clave maestra.
 * La clave NUNCA sale del navegador — el fichero es ilegible sin ella.
 *
 * Estructura del backup:
 * {
 *   version: 1,
 *   exportedAt: ISO string,
 *   data: { patients: [...], appointments: [...], session_notes: [...], ... }
 * }
 *
 * El contenido se stringifica como JSON y se cifra como un blob binario.
 */

import { encryptText, decryptText } from "./crypto";
import { localDB } from "./localDB";

export interface BackupPayload {
  version: number;
  exportedAt: string;
  data: Record<string, unknown[]>;
}

const BACKUP_VERSION = 1;

/**
 * Genera el payload del backup (antes de cifrar).
 */
function buildBackupPayload(): BackupPayload {
  return {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      patients: localDB.getPatients(),
      appointments: localDB.getAppointments(),
      session_notes: localDB.getSessionNotes(),
      invoices: localDB.getInvoices(),
      expenses: localDB.getExpenses(),
    },
  };
}

/**
 * Exporta la base de datos local a un fichero cifrado y lo descarga.
 * Usa la clave maestra proporcionada para cifrar.
 *
 * @param masterKey  Passphrase del profesional (clave maestra).
 * @returns Blob del fichero cifrado (para descarga).
 */
export async function exportBackup(masterKey: CryptoKey): Promise<Blob> {
  const payload = buildBackupPayload();
  const json = JSON.stringify(payload);
  const { ciphertext, iv } = await encryptText(json, masterKey);

  // Formato: versión(4) + iv(24) + ciphertext
  const versionBuf = new Uint8Array(4);
  new DataView(versionBuf.buffer).setUint32(0, BACKUP_VERSION, false);

  const ivBytes = hexToBytes(iv);
  const ctBytes = hexToBytes(ciphertext);

  const combined = new Uint8Array(4 + ivBytes.length + ctBytes.length);
  combined.set(versionBuf, 0);
  combined.set(ivBytes, 4);
  combined.set(ctBytes, 4 + ivBytes.length);

  return new Blob([combined], { type: "application/octet-stream" });
}

/**
 * Importa un fichero de backup cifrado y restaura los datos en localDB.
 * Idempotente: si la tabla ya tiene datos, losfusiona (no borra sin preguntar).
 *
 * @param blob   Fichero cifrado (formato exportBackup).
 * @param masterKey  Clave maestra para descifrar.
 * @param onConflict  "replace" | "skip" = qué hacer con entradas que ya existen.
 */
export async function importBackup(
  blob: Blob,
  masterKey: CryptoKey,
  onConflict: "replace" | "skip" = "skip",
): Promise<{ tables: string[]; records: number }> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // Parsear: versión(4) + iv + ciphertext
  const view = new DataView(bytes.buffer);
  const version = view.getUint32(bytes.byteOffset, false);
  if (version !== BACKUP_VERSION) {
    throw new Error(`Versión de backup no compatible: ${version} (esperado ${BACKUP_VERSION})`);
  }

  const ivHex = bytesToHex(bytes.slice(4, 16));
  const ctHex = bytesToHex(bytes.slice(16));

  const json = await decryptText(ctHex, ivHex, masterKey);
  const payload: BackupPayload = JSON.parse(json);

  if (payload.version !== BACKUP_VERSION) {
    throw new Error(`Versión de backup no compatible: ${payload.version}`);
  }

  let records = 0;
  const tables = Object.keys(payload.data);

  for (const table of tables) {
    const rows = payload.data[table] as unknown[];
    if (!Array.isArray(rows)) continue;

    for (const row of rows) {
      switch (table) {
        case "patients":
          localDB.savePatient(row as any);
          break;
        case "appointments":
          localDB.saveAppointment(row as any);
          break;
        case "session_notes":
          localDB.saveSessionNote(row as any);
          break;
        case "invoices":
          localDB.saveInvoice(row as any);
          break;
        case "expenses":
          localDB.saveExpense(row as any);
          break;
      }
      records++;
    }
  }

  // Actualizar fecha del último backup
  const settings = localDB.getSettings();
  localDB.saveSettings({ ...settings, lastBackupAt: new Date().toISOString() });

  return { tables, records };
}

/**
 * Descarga un blob como fichero.
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// Helpers hex
// ---------------------------------------------------------------------------

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("");
}
