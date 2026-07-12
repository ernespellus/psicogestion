/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import { deriveKey, encryptText, decryptText, generateSalt } from "./crypto";

describe("crypto AES-GCM", () => {
  it("cifra y descifra (roundtrip) recuperando el texto original", async () => {
    const salt = generateSalt();
    const key = await deriveKey("clave-super-segura", salt);
    const { ciphertext, iv } = await encryptText("Nota clínica confidencial", key);
    expect(ciphertext).not.toContain("Nota");
    const plain = await decryptText(ciphertext, iv, key);
    expect(plain).toBe("Nota clínica confidencial");
  });

  it("falla al descifrar con una clave incorrecta", async () => {
    const salt = generateSalt();
    const key = await deriveKey("clave-correcta", salt);
    const wrong = await deriveKey("clave-incorrecta", salt);
    const { ciphertext, iv } = await encryptText("secreto", key);
    await expect(decryptText(ciphertext, iv, wrong)).rejects.toBeTruthy();
  });

  it("genera salts distintos cada vez", () => {
    expect(generateSalt()).not.toBe(generateSalt());
  });

  it("la misma frase + salt produce una clave que descifra lo de la otra", async () => {
    const salt = generateSalt();
    const k1 = await deriveKey("frase", salt);
    const k2 = await deriveKey("frase", salt);
    const { ciphertext, iv } = await encryptText("hola", k1);
    expect(await decryptText(ciphertext, iv, k2)).toBe("hola");
  });
});
