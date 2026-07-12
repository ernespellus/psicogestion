/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Utility for End-to-End Encryption (E2EE) using Web Crypto API (AES-GCM 256)
// This ensures patient session notes and clinical files are encrypted in the browser
// and can ONLY be read if the correct Master Passphrase is provided.

/**
 * Derives an AES-GCM 256-bit key from a passphrase and a salt.
 */
export async function deriveKey(passphrase: string, saltStr: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey", "deriveBits"]
  );

  const salt = enc.encode(saltStr);

  return window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt,
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/**
 * Encrypts a plaintext string using AES-GCM 256.
 * Returns the hex-encoded ciphertext and iv.
 */
export async function encryptText(text: string, key: CryptoKey): Promise<{ ciphertext: string; iv: string }> {
  const enc = new TextEncoder();
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await window.crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: iv,
    },
    key,
    enc.encode(text)
  );

  return {
    ciphertext: bufferToHex(encrypted),
    iv: bufferToHex(iv.buffer),
  };
}

/**
 * Decrypts a hex-encoded ciphertext using AES-GCM 256.
 */
export async function decryptText(ciphertextHex: string, ivHex: string, key: CryptoKey): Promise<string> {
  const dec = new TextDecoder();
  const iv = hexToBuffer(ivHex);
  const ciphertext = hexToBuffer(ciphertextHex);

  const decrypted = await window.crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: iv,
    },
    key,
    ciphertext
  );

  return dec.decode(decrypted);
}

// Helpers for buffer conversions
function bufferToHex(buffer: ArrayBuffer): string {
  return Array.prototype.map
    .call(new Uint8Array(buffer), (x: number) => ("00" + x.toString(16)).slice(-2))
    .join("");
}

function hexToBuffer(hex: string): ArrayBuffer {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes.buffer;
}

/**
 * Generate a random salt string.
 */
export function generateSalt(): string {
  const array = new Uint8Array(16);
  window.crypto.getRandomValues(array);
  return Array.from(array, byte => byte.toString(16).padStart(2, "0")).join("");
}
