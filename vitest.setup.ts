/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// jsdom no implementa Web Crypto (subtle). Usamos la implementación de Node
// (globalThis.crypto en Node 20+) para que crypto.ts funcione en los tests.
import { webcrypto } from "node:crypto";

if (!globalThis.crypto || !globalThis.crypto.subtle) {
  // @ts-expect-error: asignación de la Web Crypto de Node al global
  globalThis.crypto = webcrypto;
}
if (typeof window !== "undefined" && (!window.crypto || !window.crypto.subtle)) {
  (window as any).crypto = globalThis.crypto;
}
