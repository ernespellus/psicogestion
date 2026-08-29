/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { webcrypto } from "node:crypto";

if (!globalThis.crypto || !globalThis.crypto.subtle) {
  // @ts-expect-error: asignación de la Web Crypto de Node al global
  globalThis.crypto = webcrypto;
}
if (typeof window !== "undefined" && (!window.crypto || !window.crypto.subtle)) {
  (window as any).crypto = globalThis.crypto;
}

// Extender expect con los matchers de @testing-library/jest-dom
import * as matchers from '@testing-library/jest-dom/matchers';
import { expect } from 'vitest';
expect.extend(matchers);
