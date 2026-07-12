/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import { isValidDNI, looksLikeDNI, normalizeDNI, findDuplicateByDNI } from "./dni";
import { Patient } from "../types";

describe("isValidDNI", () => {
  it("valida DNIs con letra de control correcta", () => {
    // 12345678 % 23 = 14 → letra Z
    expect(isValidDNI("12345678Z")).toBe(true);
    // 0 % 23 = 0 → letra T
    expect(isValidDNI("00000000T")).toBe(true);
  });

  it("rechaza DNIs con letra incorrecta", () => {
    expect(isValidDNI("12345678A")).toBe(false);
    expect(isValidDNI("00000000Z")).toBe(false);
  });

  it("valida NIEs (X/Y/Z + 7 dígitos + letra)", () => {
    // X0000000 → "00000000" % 23 = 0 → T
    expect(isValidDNI("X0000000T")).toBe(true);
    // Y0000000 → "10000000" % 23 = 14 → Z
    expect(isValidDNI("Y0000000Z")).toBe(true);
    expect(isValidDNI("X0000000A")).toBe(false);
  });

  it("normaliza espacios, guiones y minúsculas", () => {
    expect(isValidDNI(" 12345678-z ")).toBe(true);
    expect(normalizeDNI("12 345-678z")).toBe("12345678Z");
  });

  it("rechaza formatos que no son DNI/NIE (pasaportes, vacío)", () => {
    expect(isValidDNI("AB123456")).toBe(false);
    expect(isValidDNI("")).toBe(false);
  });
});

describe("looksLikeDNI", () => {
  it("reconoce formatos DNI/NIE completos o sin letra", () => {
    expect(looksLikeDNI("12345678Z")).toBe(true);
    expect(looksLikeDNI("12345678")).toBe(true);
    expect(looksLikeDNI("X1234567L")).toBe(true);
  });

  it("descarta otros documentos (no debe avisar sobre pasaportes)", () => {
    expect(looksLikeDNI("AB123456")).toBe(false);
    expect(looksLikeDNI("PAS-99")).toBe(false);
  });
});

describe("findDuplicateByDNI", () => {
  const make = (id: string, dni?: string): Patient => ({
    id, name: `P ${id}`, email: "", phone: "", dateOfBirth: "", gender: "",
    createdAt: "", status: "active", customFields: {}, dni,
  });

  it("encuentra otro paciente con el mismo documento normalizado", () => {
    const patients = [make("p1", "12345678Z"), make("p2", "87654321X")];
    expect(findDuplicateByDNI("12 345-678z", patients)?.id).toBe("p1");
  });

  it("excluye al propio paciente al editar", () => {
    const patients = [make("p1", "12345678Z")];
    expect(findDuplicateByDNI("12345678Z", patients, "p1")).toBeNull();
  });

  it("devuelve null si no hay coincidencias o el dni está vacío", () => {
    const patients = [make("p1", "12345678Z")];
    expect(findDuplicateByDNI("87654321X", patients)).toBeNull();
    expect(findDuplicateByDNI("", patients)).toBeNull();
  });
});
