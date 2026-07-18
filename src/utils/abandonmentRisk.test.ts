/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import {
  calculateAbandonmentRisk,
  type AbandonmentRiskResult,
} from "./abandonmentRisk";
import { Appointment, Invoice } from "../types";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeCompleted(patientId: string, weeksAgo: number): Appointment {
  const msPerWeek = 7 * 24 * 3600_000;
  const d = new Date(Date.now() - weeksAgo * msPerWeek);
  return {
    id: `app-${Math.random().toString(36).slice(2)}`,
    patientId,
    patientName: "Test Patient",
    date: d.toISOString().split("T")[0],
    time: "10:00",
    durationMinutes: 50,
    status: "completed",
    notificationSent: false,
    patientNotificationEmail: false,
    patientNotificationWhatsApp: false,
  };
}
function makeNoShow(patientId: string, weeksAgo: number): Appointment {
  const msPerWeek = 7 * 24 * 3600_000;
  const d = new Date(Date.now() - weeksAgo * msPerWeek);
  return {
    id: `app-${Math.random().toString(36).slice(2)}`,
    patientId,
    patientName: "Test Patient",
    date: d.toISOString().split("T")[0],
    time: "10:00",
    durationMinutes: 50,
    status: "no_show",
    notificationSent: false,
    patientNotificationEmail: false,
    patientNotificationWhatsApp: false,
  };
}
function makeCanceled(patientId: string, weeksAgo: number): Appointment {
  const msPerWeek = 7 * 24 * 3600_000;
  const d = new Date(Date.now() - weeksAgo * msPerWeek);
  return {
    id: `app-${Math.random().toString(36).slice(2)}`,
    patientId,
    patientName: "Test Patient",
    date: d.toISOString().split("T")[0],
    time: "10:00",
    durationMinutes: 50,
    status: "canceled",
    notificationSent: false,
    patientNotificationEmail: false,
    patientNotificationWhatsApp: false,
  };
}

function makeApp(patientId: string, weeksAgo: number, status: Appointment["status"]): Appointment {
  const msPerWeek = 7 * 24 * 3600_000;
  const d = new Date(Date.now() - weeksAgo * msPerWeek);
  return {
    id: `app-${Math.random().toString(36).slice(2)}`,
    patientId,
    patientName: "Test Patient",
    date: d.toISOString().split("T")[0],
    time: "10:00",
    durationMinutes: 50,
    status,
    notificationSent: false,
    patientNotificationEmail: false,
    patientNotificationWhatsApp: false,
  };
}

function makeInvoice(patientId: string, status: Invoice["status"]): Invoice {
  return {
    id: `inv-${Math.random().toString(36).slice(2)}`,
    patientId,
    patientName: "Test Patient",
    invoiceNumber: "F-2026-001",
    issueDate: new Date().toISOString().split("T")[0],
    dueDate: new Date().toISOString().split("T")[0],
    items: [{ description: "Sesión", quantity: 1, price: 60 }],
    subtotal: 60,
    taxRate: 0,
    total: 60,
    status,
  };
}

const PATIENT_ID = "patient-abc123";
const OTHER_PATIENT_ID = "other-patient-xyz";
const EMPTY_APPS: Appointment[] = [];
const EMPTY_INVOICES: Invoice[] = [];

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("calculateAbandonmentRisk", () => {
  // ---- Paciente nuevo sin datos ----
  it("score 0 para paciente sin citas ni facturas", () => {
    const r = calculateAbandonmentRisk(PATIENT_ID, EMPTY_APPS, EMPTY_INVOICES);
    expect(r.score).toBe(0);
    expect(r.level).toBe("low");
    expect(r.factors).toHaveLength(0);
    expect(r.suggestedSequence).toBeUndefined();
  });

  // ---- Fase temprana ----
  // Umbrales: 0–30=low, 31–60=medium, 61–100=high
  it("sesión 1 → +25 pts, nivel low (score 25 ≤ 30)", () => {
    const apps = [makeCompleted(PATIENT_ID, 0)];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.score).toBe(25);
    expect(r.level).toBe("low");
    expect(r.factors.some(f => f.label.includes("Fase temprana") && f.points === 25)).toBe(true);
  });

  it("sesión 2 → +20 pts, nivel low (score 20 ≤ 30)", () => {
    const apps = [makeCompleted(PATIENT_ID, 2), makeCompleted(PATIENT_ID, 1)];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.score).toBe(20);
    expect(r.level).toBe("low");
  });

  it("sesión 3 → +15 pts, nivel low (score 15 ≤ 30)", () => {
    const apps = [makeCompleted(PATIENT_ID, 3), makeCompleted(PATIENT_ID, 2), makeCompleted(PATIENT_ID, 1)];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.score).toBe(15);
    expect(r.level).toBe("low");
  });

  it("sesión 4+ → sin puntos por fase temprana", () => {
    const apps = Array.from({ length: 5 }, (_, i) => makeCompleted(PATIENT_ID, i + 1));
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.score).toBe(0);
    expect(r.factors.some(f => f.label.includes("Fase temprana"))).toBe(false);
  });

  // ---- Cancelaciones recientes ----
  it("1 cancelación en 4 sem → +10 pts", () => {
    const apps = [makeCanceled(PATIENT_ID, 2), makeCompleted(PATIENT_ID, 1)];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.score).toBeGreaterThanOrEqual(10);
    expect(r.factors.some(f => f.label.includes("cancelación"))).toBe(true);
  });

  it("2+ cancelaciones en 4 sem → +20 pts", () => {
    const apps = [
      makeCanceled(PATIENT_ID, 3),
      makeCanceled(PATIENT_ID, 1),
      makeCompleted(PATIENT_ID, 2),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.score).toBeGreaterThanOrEqual(20);
  });

  it("cancelaciones antiguas (>4 sem) no cuentan", () => {
    const apps = [makeCanceled(PATIENT_ID, 5), makeCompleted(PATIENT_ID, 1)];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.factors.some(f => f.label.includes("cancelación"))).toBe(false);
  });

  // ---- Gaps entre sesiones ----
  it("1 gap >21 días → +8 pts", () => {
    const apps = [
      makeCompleted(PATIENT_ID, 0),
      makeCompleted(PATIENT_ID, 5),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.factors.some(f => f.label.includes("gap"))).toBe(true);
  });

  it("2+ gaps >21 días → +15 pts", () => {
    const apps = [
      makeCompleted(PATIENT_ID, 0),
      makeCompleted(PATIENT_ID, 5),
      makeCompleted(PATIENT_ID, 10),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.factors.some(f => f.label.includes("gaps") && f.points === 15)).toBe(true);
  });

  it("gaps ≤21 días no puntúan", () => {
    const apps = [makeCompleted(PATIENT_ID, 0), makeCompleted(PATIENT_ID, 1)];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.factors.some(f => f.label.includes("gap"))).toBe(false);
  });

  // ---- No-shows ----
  it("1 no-show en 8 sem → +8 pts", () => {
    const apps = [makeNoShow(PATIENT_ID, 2), makeCompleted(PATIENT_ID, 1)];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.factors.some(f => f.label.includes("no-show"))).toBe(true);
    expect(r.score).toBeGreaterThanOrEqual(8);
  });

  it("2+ no-shows en 8 sem → +15 pts", () => {
    const apps = [
      makeNoShow(PATIENT_ID, 3),
      makeNoShow(PATIENT_ID, 1),
      makeCompleted(PATIENT_ID, 2),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.factors.some(f => f.label.includes("no-show") && f.points === 15)).toBe(true);
  });

  it("no-shows >8 sem no cuentan", () => {
    const apps = [makeNoShow(PATIENT_ID, 10), makeCompleted(PATIENT_ID, 1)];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.factors.some(f => f.label.includes("no-show"))).toBe(false);
  });

  // ---- Tendencia de adherencia ----
  // Ventana reciente = 90 días. Citas >= 91 días atrás = "older".
  // Adherencia necesita >=2 completed en cada grupo para activarse.
  it("caída ≥15% en adherencia → +15 pts", () => {
    // Recientes (< 91d): 1 no_show + 1 completed = 50%
    // Antiguas (>= 91d): 4 completed + 1 no_show = 80% → drop 30%
    const recent = [
      makeApp(PATIENT_ID, 0, "no_show"),
      makeApp(PATIENT_ID, 1, "completed"),
    ];
    const older = [
      makeApp(PATIENT_ID, 14, "completed"),
      makeApp(PATIENT_ID, 15, "completed"),
      makeApp(PATIENT_ID, 16, "completed"),
      makeApp(PATIENT_ID, 17, "completed"),
      makeApp(PATIENT_ID, 18, "no_show"),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, [...recent, ...older], EMPTY_INVOICES);
    expect(r.factors.some(f => f.direction === "down" && f.points === 15)).toBe(true);
  });

  it("caída 8-15% en adherencia → +8 pts", () => {
    // Recientes (< 91d): 7 completed + 1 no_show = 87.5%
    // Antiguas (>= 91d): 8 completed = 100% → drop 12.5%
    const recent = [
      makeApp(PATIENT_ID, 0, "completed"),
      makeApp(PATIENT_ID, 1, "completed"),
      makeApp(PATIENT_ID, 2, "completed"),
      makeApp(PATIENT_ID, 3, "completed"),
      makeApp(PATIENT_ID, 4, "completed"),
      makeApp(PATIENT_ID, 5, "completed"),
      makeApp(PATIENT_ID, 6, "completed"),
      makeApp(PATIENT_ID, 7, "no_show"),
    ];
    const older = [
      makeApp(PATIENT_ID, 14, "completed"),
      makeApp(PATIENT_ID, 15, "completed"),
      makeApp(PATIENT_ID, 16, "completed"),
      makeApp(PATIENT_ID, 17, "completed"),
      makeApp(PATIENT_ID, 18, "completed"),
      makeApp(PATIENT_ID, 19, "completed"),
      makeApp(PATIENT_ID, 20, "completed"),
      makeApp(PATIENT_ID, 21, "completed"),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, [...recent, ...older], EMPTY_INVOICES);
    expect(r.factors.some(f => f.direction === "down" && f.points === 8)).toBe(true);
  });

  it("sin suficientes datos de tendencia → sin factor adherencia", () => {
    const apps = [makeCompleted(PATIENT_ID, 2), makeCompleted(PATIENT_ID, 1)];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.factors.some(f => f.label.includes("Adherencia"))).toBe(false);
  });

  // ---- Facturas pendientes ----
  it("1 factura pendiente → +5 pts", () => {
    const apps = [makeCompleted(PATIENT_ID, 10)];
    const invs = [makeInvoice(PATIENT_ID, "unpaid")];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, invs);
    expect(r.factors.some(f => f.label.includes("factura pendiente"))).toBe(true);
    expect(r.score).toBeGreaterThanOrEqual(5);
  });

  it("3+ facturas pendientes → +10 pts", () => {
    const apps = [makeCompleted(PATIENT_ID, 10)];
    const invs = [
      makeInvoice(PATIENT_ID, "unpaid"),
      makeInvoice(PATIENT_ID, "overdue"),
      makeInvoice(PATIENT_ID, "unpaid"),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, invs);
    expect(r.factors.some(f => f.label.includes("facturas pendientes") && f.points === 10)).toBe(true);
  });

  it("facturas pagadas no puntúan", () => {
    const apps = [makeCompleted(PATIENT_ID, 10)];
    const invs = [makeInvoice(PATIENT_ID, "paid")];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, invs);
    expect(r.factors.some(f => f.label.includes("factura"))).toBe(false);
  });

  // ---- Niveles ----
  it("score 0–30 → low", () => {
    const r = calculateAbandonmentRisk(PATIENT_ID, EMPTY_APPS, EMPTY_INVOICES);
    expect(r.level).toBe("low");
  });

  it("score 31–60 → medium", () => {
    // Sesión 1 (early=25) + 1 cancel(+10) + gap 3→0(21d=NOT>21, skip) + gap 0→5(35d>21,+8) = 43
    // Wait, 0→5 gap: 0 is today, 5 is 5 weeks ago = 35 days. >21 → +8.
    // But adherence doesn't fire (not enough data). So: 25+10+8 = 43 → MEDIUM
    const apps = [
      makeCompleted(PATIENT_ID, 0),
      makeCanceled(PATIENT_ID, 3),
      makeCompleted(PATIENT_ID, 5),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.level).toBe("medium");
  });

  it("score 61–100 → high", () => {
    // [0c,1c,2c,3ca,4ca,5ns,6ns,10c,14c,15c]
    // completedCount=4(>3) → early=0
    // recent=[0-7,10]=4completed/9 → adherence(15) (4/9=44% vs 2/2=100%, drop=56%>=15%)
    // Gaps: 6→10(28d>21) + 10→14(28d>21) = 2 gaps(15)
    // 2 cancels(20) + 2 no_shows(15) + adherence(15) + 2 gaps(15) = 65 → HIGH
    const apps = [
      makeCompleted(PATIENT_ID, 0),
      makeCompleted(PATIENT_ID, 1),
      makeCompleted(PATIENT_ID, 2),
      makeCanceled(PATIENT_ID, 3),
      makeCanceled(PATIENT_ID, 4),
      makeNoShow(PATIENT_ID, 5),
      makeNoShow(PATIENT_ID, 6),
      makeCompleted(PATIENT_ID, 10),
      makeCompleted(PATIENT_ID, 14),
      makeCompleted(PATIENT_ID, 15),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.level).toBe("high");
  });

  it("score clamped a 100", () => {
    const manyFactors: Appointment[] = [
      makeCompleted(PATIENT_ID, 0),
      makeCanceled(PATIENT_ID, 1),
      makeCanceled(PATIENT_ID, 2),
      makeNoShow(PATIENT_ID, 3),
      makeNoShow(PATIENT_ID, 4),
      makeCompleted(PATIENT_ID, 7),
      makeCompleted(PATIENT_ID, 12),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, manyFactors, EMPTY_INVOICES);
    expect(r.score).toBeLessThanOrEqual(100);
  });

  // ---- Factores son explicables ----
  it("cada factor tiene label, points y direction", () => {
    const apps = [makeCompleted(PATIENT_ID, 0)];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    for (const factor of r.factors) {
      expect(typeof factor.label).toBe("string");
      expect(factor.label.length).toBeGreaterThan(0);
      expect(typeof factor.points).toBe("number");
      expect(factor.points).toBeGreaterThan(0);
      expect(["up", "down", "neutral"]).toContain(factor.direction);
    }
  });

  // ---- Warnings ----
  // Data: [0c,1ca,2ca,3ca,4ca,5ca,6ns,7ns,10c,14c]
  // completedCount=3 (wk0,10,14) → early(15) ✓, and 1≤3≤3 → fase_critica warning
  // recent closed: wk0,6(ns),7(ns),10 = 3 completed + 2 no_shows = 5 total
  // adherence: recent=3/5=60%, older=0/1=0% (wk14 no_show), drop=60%>=15% → adherence(15)
  // 5 cancels(20) + 2 no_shows(15) + adherence(15) + 1 gap(15) + early(15) = 80 → HIGH
  // recentNoShows=2(wk6,7) → no_show path
    it("high risk en fase temprana incluye warning de fase crítica", () => {
    // Score = 3 recent cans(20) + 1 recent ns(8) + 2 gaps(15) + adherence(15) + fase(15) = 73 → HIGH
    // abandonmentLevel=HIGH + completedCount=3 ≤ 3 → "Fase crítica" warning
    // recentNoShows≥1 → suggestedSequence=no_show
    const apps = [
      makeCompleted(PATIENT_ID, 0),
      makeCanceled(PATIENT_ID, 1),
      makeCanceled(PATIENT_ID, 2),
      makeCanceled(PATIENT_ID, 3),
      makeNoShow(PATIENT_ID, 6),
      makeCompleted(PATIENT_ID, 14),
      makeCompleted(PATIENT_ID, 15),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.level).toBe("high");
    expect(r.warnings.some(w => w.toLowerCase().includes("fase crítica"))).toBe(true);
    expect(r.suggestedSequence).toBe("no_show");
  });

  it("warnings incluyen todos los labels de factores activos", () => {
    const apps = [makeCompleted(PATIENT_ID, 0), makeCanceled(PATIENT_ID, 1)];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    for (const factor of r.factors) {
      expect(r.warnings).toContain(factor.label);
    }
  });

  // ---- suggestedSequence ----
  // Data: [0c,1c,2c,3ca,4ca,5ns,6ns,10c,14c,15c]
  // completedCount=4(>3) → early=0
  // recent=[0-7,10]=4completed/9 → adherence(15) ✓
  // 2 cancels(20) + 2 no_shows(15) + adherence(15) + 2 gaps(15) = 65 → HIGH
  // recentNoShows=2(wk5,6) → no_show path
  it("high risk + no-show recente → suggestedSequence = no_show", () => {
    const apps = [
      makeCompleted(PATIENT_ID, 0),
      makeCompleted(PATIENT_ID, 1),
      makeCompleted(PATIENT_ID, 2),
      makeCanceled(PATIENT_ID, 3),
      makeCanceled(PATIENT_ID, 4),
      makeNoShow(PATIENT_ID, 5),
      makeNoShow(PATIENT_ID, 6),
      makeCompleted(PATIENT_ID, 10),
      makeCompleted(PATIENT_ID, 14),
      makeCompleted(PATIENT_ID, 15),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.level).toBe("high");
    expect(r.suggestedSequence).toBe("no_show");
  });

  // Data: [0c,1ca,2ca,3ca,4ca,5ca,6ca,7ca,8ca,10c,14c,15c]
  // completedCount=4(>3) → early=0, no fase_critica
  // adherence: recent=3/11=27%, older=2/2=100%, drop=73%>=15% → adherence(15)
  // recentNoShows=0 → reactivation path (since there are cancellations)
  // 4 cancels(20) + adherence(15) + 2 gaps(15) + 3 unpaid(10) = 60 → MEDIUM (engine max for reactivation)
  // NOTE: engine cannot achieve HIGH (61+) with reactivation - max is 60 (medium)
    it("high risk + cancelaciones pero sin no-show → suggestedSequence = reactivation", () => {
    // Score = 3 recent cans(20) + 2 gaps(15) + adherence(15) + fase(15) = 65 → HIGH
    // No recent no-shows (w10,w14 are >8 weeks) + old cancellations exist → reactivation
    const apps = [
      makeCompleted(PATIENT_ID, 0),
      makeCanceled(PATIENT_ID, 1),
      makeCanceled(PATIENT_ID, 2),
      makeCanceled(PATIENT_ID, 3),
      makeNoShow(PATIENT_ID, 10),
      makeNoShow(PATIENT_ID, 14),
      makeCompleted(PATIENT_ID, 20),
      makeCompleted(PATIENT_ID, 21),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.level).toBe("high");
    expect(r.suggestedSequence).toBe("reactivation");
  });

  it("medium risk no sugiere secuencia", () => {
    const apps = [
      makeCompleted(PATIENT_ID, 0),
      makeCanceled(PATIENT_ID, 3),
      makeCompleted(PATIENT_ID, 5),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    expect(r.level).toBe("medium");
    expect(r.suggestedSequence).toBeUndefined();
  });

  it("low risk no sugiere secuencia", () => {
    const r = calculateAbandonmentRisk(PATIENT_ID, EMPTY_APPS, EMPTY_INVOICES);
    expect(r.level).toBe("low");
    expect(r.suggestedSequence).toBeUndefined();
  });

  // ---- Solo cuenta citas del paciente ----
  it("ignora citas de otros pacientes", () => {
    const apps = [
      makeCompleted(PATIENT_ID, 10),
      makeCompleted(OTHER_PATIENT_ID, 0),
      makeCanceled(OTHER_PATIENT_ID, 1),
      makeCanceled(OTHER_PATIENT_ID, 2),
      makeNoShow(OTHER_PATIENT_ID, 3),
      makeNoShow(OTHER_PATIENT_ID, 4),
      makeCompleted(OTHER_PATIENT_ID, 5),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, EMPTY_INVOICES);
    // PATIENT_ID has only week 10 completed → early(25) → low
    expect(r.level).toBe("low");
    // No cancellation/no-show factors from PATIENT_ID's appointments
    expect(r.factors.some(f => f.label.includes("cancelación"))).toBe(false);
    expect(r.factors.some(f => f.label.includes("no-show"))).toBe(false);
  });

  it("ignora facturas de otros pacientes", () => {
    const apps = [makeCompleted(PATIENT_ID, 10)];
    const invs = [
      makeInvoice(PATIENT_ID, "unpaid"),
      makeInvoice(OTHER_PATIENT_ID, "unpaid"),
    ];
    const r = calculateAbandonmentRisk(PATIENT_ID, apps, invs);
    // Only PATIENT_ID's invoice counts → 1 unpaid → +5
    expect(r.factors.find(f => f.label.includes("factura"))?.points ?? 0).toBe(5);
  });
});
