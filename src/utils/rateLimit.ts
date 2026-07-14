/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Limitador de tasa in-memory, propio (sin dependencias nuevas — mismo criterio
// que PSI-2). Ventana fija por clave (normalmente `req.ip`). Pensado para
// proceso único (arquitectura actual del servidor); se reinicia con el proceso
// y no es multi-instancia, lo cual es aceptable aquí.

export interface RateLimiter {
  check(key: string): { allowed: boolean; retryAfterMs: number };
}

// Barrido de purga: cada `SWEEP_EVERY` llamadas a `check`, se descartan las
// claves cuya ventana ya expiró. Sin esto, cada clave distinta (p. ej. IP)
// deja una entrada permanente en el Map — un escaneo sostenido desde muchas
// IPs agotaría la memoria del proceso único (hallazgo de revisión, PSI-25).
const SWEEP_EVERY = 500;

export function createRateLimiter(opts: { windowMs: number; max: number; now?: () => number }): RateLimiter {
  const { windowMs, max } = opts;
  const now = opts.now || (() => Date.now());
  // clave -> { count, windowStart }
  const buckets = new Map<string, { count: number; windowStart: number }>();
  let callsSinceSweep = 0;

  function sweep(t: number) {
    for (const [key, bucket] of buckets) {
      if (t - bucket.windowStart >= windowMs) buckets.delete(key);
    }
  }

  return {
    check(key: string) {
      const t = now();
      callsSinceSweep += 1;
      if (callsSinceSweep >= SWEEP_EVERY) {
        callsSinceSweep = 0;
        sweep(t);
      }
      const bucket = buckets.get(key);
      if (!bucket || t - bucket.windowStart >= windowMs) {
        buckets.set(key, { count: 1, windowStart: t });
        return { allowed: true, retryAfterMs: 0 };
      }
      if (bucket.count < max) {
        bucket.count += 1;
        return { allowed: true, retryAfterMs: 0 };
      }
      const retryAfterMs = windowMs - (t - bucket.windowStart);
      return { allowed: false, retryAfterMs: Math.max(0, retryAfterMs) };
    },
  };
}
