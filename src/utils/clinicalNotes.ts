/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Lógica compartida para registrar notas clínicas cifradas (E2EE) y adendas.
// Antes vivía duplicada en PatientManager.tsx y PatientDetailsPage.tsx.

import { SessionNote, NoteAddendum } from "../types";
import { encryptText } from "./crypto";
import { localDB } from "./localDB";
import { toISODateLocal } from "./billing";

export interface NewNoteInput {
  patientId: string;
  title: string;
  content: string; // texto plano, se cifra aquí
  date?: string; // YYYY-MM-DD; por defecto hoy (hora local)
  durationMinutes?: number;
  evolutionScore?: number;
  tags?: string; // separadas por coma
}

/** Cifra y persiste una nueva nota clínica de sesión. Devuelve la nota guardada (con ciphertext). */
export async function saveEncryptedNote(input: NewNoteInput, cryptoKey: CryptoKey): Promise<SessionNote> {
  const { ciphertext, iv } = await encryptText(input.content, cryptoKey);
  localDB.learnFromText(input.content);

  const note: SessionNote = {
    id: `note-${Date.now()}`,
    patientId: input.patientId,
    date: input.date || toISODateLocal(),
    durationMinutes: Number(input.durationMinutes) || 50,
    title: input.title,
    encrypted: true,
    content: ciphertext,
    iv,
    evolutionScore: Number(input.evolutionScore) || 5,
    tags: input.tags ? input.tags.split(",").map(t => t.trim()).filter(Boolean) : [],
  };

  return localDB.saveSessionNote(note);
}

/** Añade una adenda cifrada a una nota existente sin modificar el contenido original. */
export async function addEncryptedAddendum(note: SessionNote, plainText: string, cryptoKey: CryptoKey): Promise<SessionNote> {
  const { ciphertext, iv } = await encryptText(plainText, cryptoKey);
  const addendum: NoteAddendum = {
    id: `addendum-${Date.now()}`,
    date: new Date().toISOString(),
    encrypted: true,
    content: ciphertext,
    iv,
  };
  const updated: SessionNote = { ...note, addenda: [...(note.addenda || []), addendum] };
  return localDB.saveSessionNote(updated);
}
