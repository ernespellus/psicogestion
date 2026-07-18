/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { structureNote } from "./structureNoteApi";

describe("structureNote", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("con 200 devuelve el structuredText de la respuesta", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ structuredText: "S — SUBJETIVO:\nPaciente...\nO — OBJETIVO:\n...", usedAI: true }),
    }));
    const result = await structureNote("pat-123", "Paciente reporta ansiedad");
    expect(result).toBe("S — SUBJETIVO:\nPaciente...\nO — OBJETIVO:\n...");
  });

  it("ante 403 (sin consentimiento) devuelve null", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ error: "Sin consentimiento", code: "NO_AI_CONSENT" }),
    }));
    const result = await structureNote("pat-123", "texto cualquiera");
    expect(result).toBeNull();
  });

  it("ante error de red devuelve null sin lanzar excepción", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    await expect(structureNote("pat-123", "texto")).resolves.toBeNull();
  });

  it("ante respuesta no-ok (500) devuelve null", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ error: "AI_STRUCTURE_FAILED" }),
    }));
    const result = await structureNote("pat-123", "texto");
    expect(result).toBeNull();
  });

  it("structuredText null/undefined en respuesta 200 devuelve null", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ structuredText: null, usedAI: true }),
    }));
    const result = await structureNote("pat-123", "texto");
    expect(result).toBeNull();
  });

  it("envía patientId y rawText en el body", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ structuredText: "S — ..." }),
    });
    vi.stubGlobal("fetch", fetchMock);
    await structureNote("pat-abc", "texto transcrito por voz");
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({ patientId: "pat-abc", rawText: "texto transcrito por voz" });
  });
});
