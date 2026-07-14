/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { buildTriagePayload, fetchTriageAI } from "./triageApi";

describe("buildTriagePayload (minimización de datos, ADR-16)", () => {
  it("devuelve EXACTAMENTE {motivo, aiConsent} — nunca nombre/DNI/contacto/notas", () => {
    const payload = buildTriagePayload("le cuesta levantarse y llora por las noches", true);
    expect(payload).toEqual({ motivo: "le cuesta levantarse y llora por las noches", aiConsent: true });
    expect(Object.keys(payload).sort()).toEqual(["aiConsent", "motivo"]);
  });

  it("no se cuela ningún campo extra aunque se pase un motivo con formato JSON-like", () => {
    const payload = buildTriagePayload('{"nombre":"Juan","dni":"123"}', false);
    expect(Object.keys(payload).sort()).toEqual(["aiConsent", "motivo"]);
  });
});

describe("fetchTriageAI", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("ante 403 (sin consentimiento) no lanza excepción y devuelve lista vacía", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({}) }));
    const result = await fetchTriageAI("motivo", false);
    expect(result).toEqual([]);
  });

  it("ante fallo de red no lanza excepción y devuelve lista vacía", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    const result = await fetchTriageAI("motivo", true);
    expect(result).toEqual([]);
  });

  it("con 200 devuelve los symptoms de la respuesta", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ symptoms: [{ id: "apatia", label: "Apatía" }], usedAI: true }),
      }),
    );
    const result = await fetchTriageAI("le cuesta levantarse", true);
    expect(result).toEqual([{ id: "apatia", label: "Apatía" }]);
  });

  it("el body enviado a fetch es el payload minimizado", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ symptoms: [] }) });
    vi.stubGlobal("fetch", fetchMock);
    await fetchTriageAI("le cuesta levantarse", true);
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({ motivo: "le cuesta levantarse", aiConsent: true });
  });
});
