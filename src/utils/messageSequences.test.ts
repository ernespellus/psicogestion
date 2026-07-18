/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Tests para messageSequences.ts (PSI-27)

import { describe, it, expect } from "vitest";
import {
  applyTemplate,
  isNoShowWindowElapsed,
  evaluateNoShowSequence,
  evaluateReactivationSequence,
  evaluateFirstAppointmentSequence,
  noShowNotifId,
  reactivationNotifId,
  firstApptNotifId,
  getSequenceSettings,
  DEFAULT_SEQUENCES,
  buildNoShowMessage,
  buildReactivationMessage,
  buildFirstAppointmentMessage,
} from "./messageSequences";

describe("applyTemplate", () => {
  it("sustituye todas las variables presentes", () => {
    const result = applyTemplate(
      "Hola {{nombre}}, tu cita es el {{fecha}}",
      { nombre: "Ana", fecha: "15/07/2026" },
    );
    expect(result).toBe("Hola Ana, tu cita es el 15/07/2026");
  });

  it("deja intactas las variables no proporcionadas", () => {
    const result = applyTemplate(
      "Hola {{nombre}}, tu cita es el {{fecha}}",
      { nombre: "Ana" },
    );
    expect(result).toBe("Hola Ana, tu cita es el ");
  });

  it("sustituye portalLink y clinicName", () => {
    const result = applyTemplate(
      "Accede desde {{portalLink}} en {{clinicName}}",
      { nombre: "", portalLink: "https://app.link/c", clinicName: "Consulta Psi" },
    );
    expect(result).toBe("Accede desde https://app.link/c en Consulta Psi");
  });

  it("no modifica plantillas sin variables", () => {
    const result = applyTemplate("Mensaje sin variables", {});
    expect(result).toBe("Mensaje sin variables");
  });
});

describe("isNoShowWindowElapsed", () => {
  const date = "2026-07-01";
  const time = "10:00";

  it("retorna false si aún no han pasado 48h", () => {
    // Cita: 2026-07-01 10:00. Window cierra: 2026-07-03 10:00
    const now = new Date("2026-07-02T11:00:00").getTime(); // 25h después
    expect(isNoShowWindowElapsed(date, time, now)).toBe(false);
  });

  it("retorna true exactamente a las 48h", () => {
    const now = new Date("2026-07-03T10:00:00").getTime(); // 48h exactas
    expect(isNoShowWindowElapsed(date, time, now)).toBe(true);
  });

  it("retorna true más allá de las 48h", () => {
    const now = new Date("2026-07-10T12:00:00").getTime();
    expect(isNoShowWindowElapsed(date, time, now)).toBe(true);
  });

  it("funciona con hora midnight", () => {
    const now = new Date("2026-07-03T00:01:00").getTime();
    expect(isNoShowWindowElapsed(date, "00:00", now)).toBe(true);
  });
});

describe("noShowNotifId / reactivationNotifId / firstApptNotifId", () => {
  it("genera IDs deterministas", () => {
    expect(noShowNotifId("apt-1")).toBe("seq-noshow-apt-1");
    expect(reactivationNotifId("pat-2", 3)).toBe("seq-react-pat-2-m3");
    expect(firstApptNotifId("pat-3")).toBe("seq-firstappt-pat-3");
  });
});

describe("evaluateNoShowSequence", () => {
  const baseInput = {
    appointmentId: "apt-1",
    appointmentDate: "2026-07-01",
    appointmentTime: "10:00",
    patientId: "pat-1",
    patientName: "Ana García",
    patientEmail: "ana@test.com",
    patientPhone: "+34612345678",
    notificationConsent: true,
    existingNotifIds: new Set<string>(),
    portalLink: "https://portal.test/p/abc",
    clinicName: "Consulta Ana",
  };

  it("retorna null si la secuencia está desactivada", () => {
    const result = evaluateNoShowSequence({
      ...baseInput,
      config: { enabled: false, channel: "email", template: "Hola {{nombre}}" },
    }, new Date("2026-07-10T12:00:00").getTime());
    expect(result).toBeNull();
  });

  it("retorna null si no hay consentimiento", () => {
    const result = evaluateNoShowSequence({
      ...baseInput,
      notificationConsent: false,
      config: DEFAULT_SEQUENCES.noShowReengagement,
    }, new Date("2026-07-10T12:00:00").getTime());
    expect(result).toBeNull();
  });

  it("retorna null si la ventana aún no ha transcurrido", () => {
    const result = evaluateNoShowSequence({
      ...baseInput,
      config: DEFAULT_SEQUENCES.noShowReengagement,
    }, new Date("2026-07-02T11:00:00").getTime()); // solo 25h
    expect(result).toBeNull();
  });

  it("retorna null si la notificación ya existe (idempotencia)", () => {
    const result = evaluateNoShowSequence({
      ...baseInput,
      existingNotifIds: new Set(["seq-noshow-apt-1"]),
      config: DEFAULT_SEQUENCES.noShowReengagement,
    }, new Date("2026-07-10T12:00:00").getTime());
    expect(result).toBeNull();
  });

  it("retorna null si no hay email ni teléfono", () => {
    const result = evaluateNoShowSequence({
      ...baseInput,
      patientEmail: "",
      patientPhone: "",
      config: DEFAULT_SEQUENCES.noShowReengagement,
    }, new Date("2026-07-10T12:00:00").getTime());
    expect(result).toBeNull();
  });

  it("retorna output completo cuando corresponde email", () => {
    const result = evaluateNoShowSequence({
      ...baseInput,
      config: DEFAULT_SEQUENCES.noShowReengagement,
    }, new Date("2026-07-10T12:00:00").getTime());
    expect(result).not.toBeNull();
    expect(result!.notifId).toBe("seq-noshow-apt-1");
    expect(result!.channel).toBe("email");
    expect(result!.recipient).toBe("ana@test.com");
    expect(result!.message).toContain("Ana García");
    expect(result!.message).toContain("https://portal.test/p/abc");
  });

  it("usa whatsapp cuando channel es whatsapp", () => {
    const result = evaluateNoShowSequence({
      ...baseInput,
      config: { ...DEFAULT_SEQUENCES.noShowReengagement, channel: "whatsapp" },
    }, new Date("2026-07-10T12:00:00").getTime());
    expect(result!.channel).toBe("whatsapp");
    expect(result!.recipient).toBe("+34612345678");
  });
});

describe("evaluateReactivationSequence", () => {
  const baseInput = {
    patientId: "pat-1",
    patientName: "Ana García",
    patientEmail: "ana@test.com",
    patientPhone: "+34612345678",
    notificationConsent: true,
    inactiveSince: "2026-04-01T00:00:00.000Z", // hace >3 meses
    followupMonths: 3,
    channel: "email" as const,
    template: "Hola {{nombre}}, queremos saber de ti.",
    existingNotifIds: new Set<string>(),
    portalLink: "https://portal.test",
    clinicName: "Consulta Ana",
  };

  it("retorna null si no hay consentimiento", () => {
    const result = evaluateReactivationSequence({
      ...baseInput,
      notificationConsent: false,
    }, new Date("2026-07-15T12:00:00").getTime());
    expect(result).toBeNull();
  });

  it("retorna null si aún no han transcurrido los meses", () => {
    const result = evaluateReactivationSequence({
      ...baseInput,
      inactiveSince: "2026-06-01T00:00:00.000Z", // hace solo 1.5 meses
    }, new Date("2026-07-15T12:00:00").getTime());
    expect(result).toBeNull();
  });

  it("retorna null si la notificación ya fue enviada (idempotencia)", () => {
    const result = evaluateReactivationSequence({
      ...baseInput,
      existingNotifIds: new Set(["seq-react-pat-1-m3"]),
    }, new Date("2026-07-15T12:00:00").getTime());
    expect(result).toBeNull();
  });

  it("retorna output completo cuando corresponde", () => {
    const result = evaluateReactivationSequence(
      baseInput,
      new Date("2026-07-15T12:00:00").getTime(),
    );
    expect(result).not.toBeNull();
    expect(result!.notifId).toBe("seq-react-pat-1-m3");
    expect(result!.channel).toBe("email");
    expect(result!.recipient).toBe("ana@test.com");
    expect(result!.message).toContain("Ana García");
  });
});

describe("evaluateFirstAppointmentSequence", () => {
  const baseInput = {
    patientId: "pat-1",
    patientName: "Ana García",
    patientEmail: "ana@test.com",
    patientPhone: "+34612345678",
    appointmentDate: "2026-07-20",
    appointmentTime: "10:00",
    notificationConsent: true,
    channel: "email" as const,
    template: "Bienvenida a {{clinicName}}. Tu cita es el {{fecha}}.",
    existingNotifIds: new Set<string>(),
    clinicName: "Consulta Ana",
  };

  it("retorna null si no hay consentimiento", () => {
    const result = evaluateFirstAppointmentSequence({
      ...baseInput,
      notificationConsent: false,
    });
    expect(result).toBeNull();
  });

  it("retorna null si la notificación ya fue enviada", () => {
    const result = evaluateFirstAppointmentSequence({
      ...baseInput,
      existingNotifIds: new Set(["seq-firstappt-pat-1"]),
    });
    expect(result).toBeNull();
  });

  it("retorna null si no hay email ni teléfono", () => {
    const result = evaluateFirstAppointmentSequence({
      ...baseInput,
      patientEmail: "",
      patientPhone: "",
    });
    expect(result).toBeNull();
  });

  it("retorna output completo con mensaje formateado", () => {
    const result = evaluateFirstAppointmentSequence(baseInput);
    expect(result).not.toBeNull();
    expect(result!.notifId).toBe("seq-firstappt-pat-1");
    expect(result!.channel).toBe("email");
    expect(result!.recipient).toBe("ana@test.com");
    expect(result!.message).toContain("Consulta Ana");
    expect(result!.message).toContain("lunes, 20 de julio de 2026"); // toLocaleDateString
  });
});

describe("getSequenceSettings", () => {
  it("retorna DEFAULT_SEQUENCES si no hay sequences", () => {
    expect(getSequenceSettings({})).toEqual(DEFAULT_SEQUENCES);
  });

  it("mezcla correctamente con sequences parcial", () => {
    const settings = {
      sequences: {
        enabled: false,
        noShowReengagement: {
          enabled: true,
          channel: "whatsapp" as const,
          template: "Custom msg",
        },
        patientReactivation: {
          enabled: true,
          channel: "email" as const,
          template: "Custom",
          followupMonths: 6,
        },
        firstAppointmentPrep: {
          enabled: false,
          channel: "email" as const,
          template: "Custom prep",
        },
      },
    };
    const result = getSequenceSettings(settings as any);
    expect(result.enabled).toBe(false);
    expect(result.noShowReengagement.enabled).toBe(true);
    expect(result.noShowReengagement.channel).toBe("whatsapp");
    expect(result.noShowReengagement.template).toBe("Custom msg");
    expect(result.patientReactivation.followupMonths).toBe(6);
    expect(result.firstAppointmentPrep.enabled).toBe(false);
  });
});

describe("build*Message functions", () => {
  it("buildNoShowMessage aplica plantilla", () => {
    const msg = buildNoShowMessage("Hola {{nombre}}, {{portalLink}}", {
      nombre: "Ana", portalLink: "http://link", clinicName: "", fecha: "",
    });
    expect(msg).toBe("Hola Ana, http://link");
  });

  it("buildReactivationMessage aplica plantilla", () => {
    const msg = buildReactivationMessage("Hola {{nombre}}, {{clinicName}}", {
      nombre: "Ana", portalLink: "", clinicName: "Consulta Psi", fecha: "",
    });
    expect(msg).toBe("Hola Ana, Consulta Psi");
  });

  it("buildFirstAppointmentMessage aplica plantilla", () => {
    const msg = buildFirstAppointmentMessage("Bienvenido a {{clinicName}}, {{nombre}}", {
      nombre: "Ana", portalLink: "", clinicName: "Consulta Psi", fecha: "mañana",
    });
    expect(msg).toBe("Bienvenido a Consulta Psi, Ana");
  });
});
