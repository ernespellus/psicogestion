/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, beforeEach } from "vitest";
import { saveEncryptedNote, addEncryptedAddendum } from "./clinicalNotes";
import { deriveKey, decryptText, generateSalt } from "./crypto";
import { localDB } from "./localDB";

describe("saveEncryptedNote", () => {
  let key: CryptoKey;

  beforeEach(async () => {
    localStorage.clear();
    key = await deriveKey("clave-test", generateSalt());
  });

  it("cifra el contenido y persiste la nota con la fecha indicada", async () => {
    const note = await saveEncryptedNote({
      patientId: "p1",
      title: "Sesión 1",
      content: "Contenido confidencial",
      date: "2026-06-01",
      durationMinutes: 45,
      evolutionScore: 7,
      tags: "Ansiedad, TCC",
    }, key);

    expect(note.encrypted).toBe(true);
    expect(note.content).not.toContain("Contenido confidencial");
    expect(note.date).toBe("2026-06-01");
    expect(note.tags).toEqual(["Ansiedad", "TCC"]);

    const plain = await decryptText(note.content, note.iv!, key);
    expect(plain).toBe("Contenido confidencial");

    const stored = localDB.getSessionNotes().find(n => n.id === note.id);
    expect(stored).toBeTruthy();
  });

  it("usa la fecha local de hoy si no se especifica", async () => {
    const note = await saveEncryptedNote({ patientId: "p1", title: "t", content: "c" }, key);
    const today = new Date();
    const expected = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    expect(note.date).toBe(expected);
  });
});

describe("addEncryptedAddendum", () => {
  it("añade una adenda cifrada sin modificar el contenido original de la nota", async () => {
    const key = await deriveKey("clave-test", generateSalt());
    const note = await saveEncryptedNote({ patientId: "p1", title: "t", content: "original" }, key);

    const updated = await addEncryptedAddendum(note, "corrección importante", key);

    expect(updated.content).toBe(note.content); // contenido original intacto
    expect(updated.addenda).toHaveLength(1);
    const addendum = updated.addenda![0];
    const plain = await decryptText(addendum.content, addendum.iv!, key);
    expect(plain).toBe("corrección importante");
  });

  it("acumula varias adendas en orden", async () => {
    const key = await deriveKey("clave-test", generateSalt());
    let note = await saveEncryptedNote({ patientId: "p1", title: "t", content: "original" }, key);
    note = await addEncryptedAddendum(note, "primera", key);
    note = await addEncryptedAddendum(note, "segunda", key);
    expect(note.addenda).toHaveLength(2);
  });
});
