/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, beforeEach } from "vitest";
import { localDB } from "./localDB";
import { Patient } from "../types";

const makePatient = (id: string): Patient => ({
  id,
  name: `Paciente ${id}`,
  email: "",
  phone: "",
  dateOfBirth: "",
  gender: "",
  createdAt: new Date().toISOString(),
  status: "active",
  customFields: {},
});

describe("localDB outbox", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("encola una operación al guardar un paciente", () => {
    localDB.savePatient(makePatient("p1"));
    const box = localDB.getOutbox();
    expect(box.some(o => o.table === "patients" && o.id === "p1" && o.op === "upsert")).toBe(true);
  });

  it("deduplica por tabla+id manteniendo la última operación", () => {
    localDB.savePatient(makePatient("p1"));
    localDB.deletePatient("p1");
    const ops = localDB.getOutbox().filter(o => o.id === "p1");
    expect(ops).toHaveLength(1);
    expect(ops[0].op).toBe("delete");
  });

  it("removeFromOutbox elimina las operaciones indicadas", () => {
    localDB.savePatient(makePatient("p1"));
    localDB.savePatient(makePatient("p2"));
    const all = localDB.getOutbox();
    localDB.removeFromOutbox(all.filter(o => o.id === "p1"));
    const remaining = localDB.getOutbox();
    expect(remaining.some(o => o.id === "p1")).toBe(false);
    expect(remaining.some(o => o.id === "p2")).toBe(true);
  });

  it("applyRemote no re-encola los cambios que vienen del pull", () => {
    localDB.applyRemote(() => {
      localDB.savePatient(makePatient("remote-1"));
    });
    expect(localDB.getOutbox().some(o => o.id === "remote-1")).toBe(false);
  });

  it("getSyncedIds/setSyncedIds persisten el conjunto conocido", () => {
    localDB.setSyncedIds("patients", ["a", "b"]);
    expect(localDB.getSyncedIds("patients").sort()).toEqual(["a", "b"]);
  });
});

describe("scrubAuditLogsForPatient", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("reescribe patientName y las menciones en `details` de logs antiguos", () => {
    localDB.addAuditLog({ patientId: "p1", patientName: "Sofía Martínez", action: "cita_agendada", details: "Cita agendada para Sofía Martínez el 2026-07-01." });
    localDB.addAuditLog({ patientId: "p2", patientName: "Otro Paciente", action: "cita_agendada", details: "Sin relación." });

    localDB.scrubAuditLogsForPatient("p1", "Sofía Martínez", "Paciente anonimizado");

    const logs = localDB.getAuditLogs();
    const scrubbed = logs.find(l => l.patientId === "p1")!;
    const untouched = logs.find(l => l.patientId === "p2")!;
    expect(scrubbed.patientName).toBe("Paciente anonimizado");
    expect(scrubbed.details).not.toContain("Sofía Martínez");
    expect(scrubbed.details).toContain("Paciente anonimizado");
    expect(untouched.patientName).toBe("Otro Paciente");
  });

  it("encola el log modificado para propagar el cambio", () => {
    const entry = localDB.addAuditLog({ patientId: "p1", patientName: "Sofía Martínez", action: "cita_agendada", details: "x" });
    const beforeOp = localDB.getOutbox().find(o => o.table === "audit_logs" && o.id === entry.id)!;

    localDB.scrubAuditLogsForPatient("p1", "Sofía Martínez", "Paciente anonimizado");

    const afterOp = localDB.getOutbox().find(o => o.table === "audit_logs" && o.id === entry.id)!;
    expect(afterOp).toBeTruthy();
    expect(afterOp.ts).toBeGreaterThanOrEqual(beforeOp.ts);
  });

  it("no hace nada si no hay coincidencias", () => {
    localDB.addAuditLog({ patientId: "p2", patientName: "Otro Paciente", action: "cita_agendada", details: "x" });
    const before = localDB.getAuditLogs();
    localDB.scrubAuditLogsForPatient("p1", "Nombre Inexistente", "Anon");
    expect(localDB.getAuditLogs()).toEqual(before);
  });
});
