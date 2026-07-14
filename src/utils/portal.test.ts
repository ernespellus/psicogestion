/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import { classifyToken, actionToAppointmentUpdate, toPortalView, isValidPortalAction } from "./portal";

describe("classifyToken", () => {
  const NOW = new Date("2026-07-14T12:00:00.000Z").getTime();

  it("not_found cuando la fila no existe", () => {
    expect(classifyToken(null, NOW)).toBe("not_found");
  });

  it("used cuando used_at está presente", () => {
    expect(classifyToken({ used_at: "2026-07-14T10:00:00.000Z", expires_at: "2026-07-20T00:00:00.000Z" }, NOW)).toBe("used");
  });

  it("expired cuando expires_at ya pasó", () => {
    expect(classifyToken({ used_at: null, expires_at: "2026-07-14T00:00:00.000Z" }, NOW)).toBe("expired");
  });

  it("valid cuando no está usado ni caducado", () => {
    expect(classifyToken({ used_at: null, expires_at: "2026-07-20T00:00:00.000Z" }, NOW)).toBe("valid");
  });
});

describe("actionToAppointmentUpdate", () => {
  it("cancel sobre cita scheduled -> status canceled", () => {
    expect(actionToAppointmentUpdate("cancel", "scheduled")).toEqual({ status: "canceled" });
  });

  it("confirm no cambia el status", () => {
    expect(actionToAppointmentUpdate("confirm", "scheduled")).toEqual({});
  });

  it("reschedule no cambia el status", () => {
    expect(actionToAppointmentUpdate("reschedule", "scheduled")).toEqual({});
  });

  it("rechaza actuar sobre una cita ya completed", () => {
    expect(actionToAppointmentUpdate("cancel", "completed")).toEqual({ rejected: true });
  });

  it("rechaza actuar sobre una cita ya canceled", () => {
    expect(actionToAppointmentUpdate("confirm", "canceled")).toEqual({ rejected: true });
  });
});

describe("toPortalView", () => {
  it("solo expone firstName/date/time/duration/clinicName, nunca id/dni/notas", () => {
    const view = toPortalView(
      { patient_name: "Sofía Martínez Ruiz", date: "2026-07-20", time: "10:00", duration_minutes: 50 },
      "Consulta Ejemplo",
    );
    expect(view).toEqual({
      firstName: "Sofía",
      date: "2026-07-20",
      time: "10:00",
      durationMinutes: 50,
      clinicName: "Consulta Ejemplo",
    });
    expect(Object.keys(view).sort()).toEqual(["clinicName", "date", "durationMinutes", "firstName", "time"]);
  });

  it("funciona sin clinicName", () => {
    const view = toPortalView({ patient_name: "Alejandro Gómez Sanz", date: "2026-07-21", time: "09:00", duration_minutes: 60 });
    expect(view.clinicName).toBeUndefined();
    expect(view.firstName).toBe("Alejandro");
  });
});

describe("isValidPortalAction", () => {
  it("acepta confirm/cancel/reschedule", () => {
    expect(isValidPortalAction("confirm")).toBe(true);
    expect(isValidPortalAction("cancel")).toBe(true);
    expect(isValidPortalAction("reschedule")).toBe(true);
  });

  it("rechaza cualquier otro valor", () => {
    expect(isValidPortalAction("delete")).toBe(false);
    expect(isValidPortalAction(123)).toBe(false);
    expect(isValidPortalAction(undefined)).toBe(false);
    expect(isValidPortalAction(null)).toBe(false);
  });
});
