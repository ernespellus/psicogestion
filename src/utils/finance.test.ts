/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import {
  summarizeBilling,
  calculateTaxReserve,
  getFiscalDeadlines,
  nextFiscalDeadline,
  getYearPeriods,
  currentQuarter,
} from "./finance";
import type { Invoice, Expense } from "../types";

const inv = (
  overrides: Partial<Invoice> = {},
): Invoice => ({
  id: "i1",
  patientId: "p1",
  patientName: "Test",
  invoiceNumber: "F-2026-001",
  issueDate: "2026-01-15",
  dueDate: "2026-02-15",
  items: [],
  subtotal: 100,
  taxRate: 0,
  total: 100,
  status: "paid",
  series: "F-",
  ...overrides,
});

const exp = (overrides: Partial<Expense> = {}): Expense => ({
  id: "e1",
  date: "2026-01-15",
  concept: "Test",
  category: "software",
  amount: 20,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  ...overrides,
});

describe("finance.ts", () => {
  describe("summarizeBilling", () => {
    it("facturas cobradas van a totalCollected", () => {
      const list = [inv({ total: 100, status: "paid" })];
      const s = summarizeBilling(list, "2026-01-01", "2026-12-31");
      expect(s.totalCollected).toBe(100);
      expect(s.totalPending).toBe(0);
    });

    it("facturas pendientes van a totalPending", () => {
      const list = [inv({ total: 100, status: "unpaid" })];
      const s = summarizeBilling(list, "2026-01-01", "2026-12-31");
      expect(s.totalPending).toBe(100);
      expect(s.totalCollected).toBe(0);
    });

    it("facturas vencidas van a totalOverdue", () => {
      const list = [inv({ total: 100, status: "overdue" })];
      const s = summarizeBilling(list, "2026-01-01", "2026-12-31");
      expect(s.totalOverdue).toBe(100);
      expect(s.totalPending).toBe(100);
    });

    it("rectificativas se excluyen del total", () => {
      const list = [
        inv({ total: 100, status: "paid" }),
        inv({ total: 100, status: "paid", series: "R-" }),
      ];
      const s = summarizeBilling(list, "2026-01-01", "2026-12-31");
      expect(s.totalIssued).toBe(100); // solo la primera
    });

    it("facturas rectificadas se excluyen", () => {
      const list = [
        inv({ total: 100, status: "paid", rectifiedBy: "r1" }),
      ];
      const s = summarizeBilling(list, "2026-01-01", "2026-12-31");
      expect(s.totalIssued).toBe(0);
    });

    it("borradores se excluyen", () => {
      const list = [inv({ total: 100, status: "draft" })];
      const s = summarizeBilling(list, "2026-01-01", "2026-12-31");
      expect(s.totalIssued).toBe(0);
    });

    it("fuera de rango no cuenta", () => {
      const list = [inv({ total: 100, status: "paid" })];
      const s = summarizeBilling(list, "2027-01-01", "2027-12-31");
      expect(s.totalCollected).toBe(0);
    });
  });

  describe("calculateTaxReserve", () => {
    it("reserva = (cobrado – gastos) × irpf%", () => {
      const billing = { totalIssued: 1000, totalCollected: 1000, totalPending: 0, totalOverdue: 0 };
      const expenses: Expense[] = [exp({ amount: 200 })];
      const r = calculateTaxReserve(billing, expenses, "2026-01-01", "2026-12-31", { irpfRate: 20 });
      expect(r.grossProfit).toBe(800);
      expect(r.taxReserve).toBe(160);
      expect(r.netProfit).toBe(640);
    });

    it("gastos mayores que ingresos → pérdida", () => {
      const billing = { totalIssued: 100, totalCollected: 100, totalPending: 0, totalOverdue: 0 };
      const expenses: Expense[] = [exp({ amount: 300 })];
      const r = calculateTaxReserve(billing, expenses, "2026-01-01", "2026-12-31", { irpfRate: 20 });
      expect(r.grossProfit).toBe(-200);
      expect(r.taxReserve).toBe(0); // sin beneficio no hay reserva
    });
  });

  describe("getFiscalDeadlines", () => {
    it("genera fechas para el año dado", () => {
      const deadlines = getFiscalDeadlines(2026);
      expect(deadlines.some(d => d.id === "130-q1")).toBe(true);
      expect(deadlines.some(d => d.date.startsWith("2027"))).toBe(true); // T4 Q1 siguiente año
    });
  });

  describe("nextFiscalDeadline", () => {
    it("devuelve el deadline más cercano en el futuro", () => {
      const deadlines = getFiscalDeadlines(2099);
      const next = nextFiscalDeadline(deadlines, "2000-01-01");
      expect(next?.id).toBe("130-q1");
    });

    it("null si todos los deadlines son pasados", () => {
      const deadlines = getFiscalDeadlines(2000);
      const next = nextFiscalDeadline(deadlines, "2100-01-01");
      expect(next).toBeNull();
    });
  });

  describe("getYearPeriods", () => {
    it("año completo + 4 trimestres", () => {
      const periods = getYearPeriods(2026);
      expect(periods).toHaveLength(5);
      expect(periods[0].label).toContain("2026");
      expect(periods[1].label).toContain("T1");
    });
  });

  describe("currentQuarter", () => {
    it("devuelve un quarter con inicio y fin", () => {
      const q = currentQuarter();
      expect(q.startDate).toBeTruthy();
      expect(q.endDate).toBeTruthy();
      expect(q.quarter).toBeGreaterThanOrEqual(1);
      expect(q.quarter).toBeLessThanOrEqual(4);
    });
  });
});
