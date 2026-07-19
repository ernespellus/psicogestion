/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import {
  filterByDateRange,
  summarizeExpenses,
  detectClientsOverThreshold,
  buildExpenseBookRows,
  totalExpenses,
  getQuarter,
  getYearQuarters,
  THRESHOLD_347,
} from "./expenses";
import type { Expense } from "../types";

const make = (overrides: Partial<Expense> = {}): Expense => ({
  id: "e1",
  date: "2026-01-15",
  concept: "Cuota colegiación",
  category: "collegiate_fee",
  amount: 300,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  ...overrides,
});

describe("expenses.ts", () => {
  describe("getQuarter", () => {
    it("Q1 Jan–Mar", () => expect(getQuarter("2026-01-15")).toBe(1));
    it("Q2 Apr–Jun", () => expect(getQuarter("2026-04-01")).toBe(2));
    it("Q3 Jul–Sep", () => expect(getQuarter("2026-09-30")).toBe(3));
    it("Q4 Oct–Dec", () => expect(getQuarter("2026-12-31")).toBe(4));
  });

  describe("getYearQuarters", () => {
    it("genera 4 trimestres ordenados", () => {
      const qs = getYearQuarters(2026);
      expect(qs).toHaveLength(4);
      expect(qs[0].quarter).toBe(1);
      expect(qs[3].quarter).toBe(4);
    });
    it("las fechas de T1 empiezan en enero", () =>
      expect(getYearQuarters(2026)[0].startDate).toBe("2026-01-01"));
    it("las fechas de T4 terminan en diciembre", () =>
      expect(getYearQuarters(2026)[3].endDate).toBe("2026-12-31"));
  });

  describe("filterByDateRange", () => {
    const list: Expense[] = [
      make({ id: "a", date: "2026-01-01" }),
      make({ id: "b", date: "2026-03-31" }),
      make({ id: "c", date: "2026-04-01" }),
      make({ id: "d", date: "2026-12-31" }),
    ];

    it("incluye fechas de borde", () => {
      const r = filterByDateRange(list, "2026-01-01", "2026-03-31");
      expect(r).toHaveLength(2);
    });
    it("excluye fuera de rango", () => {
      const r = filterByDateRange(list, "2026-01-01", "2026-03-31");
      expect(r.find(e => e.id === "c")).toBeUndefined();
    });
  });

  describe("summarizeExpenses", () => {
    it("suma importes y agrupa por categoría", () => {
      const list: Expense[] = [
        make({ id: "a", amount: 100, category: "collegiate_fee" }),
        make({ id: "b", amount: 200, category: "collegiate_fee" }),
        make({ id: "c", amount: 50, category: "software" }),
      ];
      const s = summarizeExpenses(list, "2026-01-01", "2026-12-31");
      expect(s.total).toBe(350);
      const col = s.byCategory.find(c => c.category === "collegiate_fee");
      expect(col?.total).toBe(300);
      expect(col?.count).toBe(2);
    });

    it("excluye categorías sin importe", () => {
      const list: Expense[] = [make({ amount: 10, category: "other" })];
      const s = summarizeExpenses(list, "2026-01-01", "2026-12-31");
      expect(s.byCategory).toHaveLength(1);
      expect(s.total).toBe(10);
    });

    it("periodo vacío → total 0", () => {
      const s = summarizeExpenses([], "2026-01-01", "2026-12-31");
      expect(s.total).toBe(0);
      expect(s.byCategory).toHaveLength(0);
    });
  });

  describe("detectClientsOverThreshold", () => {
    it("sin facturas → lista vacía", () =>
      expect(detectClientsOverThreshold([], 2026)).toHaveLength(0));

    it("cliente por debajo del umbral → excluido", () => {
      const invoices = [
        { patientId: "p1", patientName: "Ana", total: 2000, status: "paid", paymentDate: "2026-06-01" },
      ];
      expect(detectClientsOverThreshold(invoices, 2026)).toHaveLength(0);
    });

    it("cliente en el umbral exacto → incluido", () => {
      const invoices = [
        { patientId: "p1", patientName: "Ana", total: THRESHOLD_347, status: "paid", paymentDate: "2026-06-01" },
      ];
      const r = detectClientsOverThreshold(invoices, 2026);
      expect(r).toHaveLength(1);
      expect(r[0].patientName).toBe("Ana");
    });

    it("varias facturas del mismo cliente se acumulan", () => {
      const invoices = [
        { patientId: "p1", patientName: "Ana", total: 2000, status: "paid", paymentDate: "2026-06-01" },
        { patientId: "p1", patientName: "Ana", total: 1500, status: "paid", paymentDate: "2026-09-01" },
      ];
      const r = detectClientsOverThreshold(invoices, 2026);
      expect(r).toHaveLength(1);
      expect(r[0].total).toBe(3500);
      expect(r[0].invoiceCount).toBe(2);
    });

    it("facturas impagadas se ignoran", () => {
      const invoices = [
        { patientId: "p1", patientName: "Ana", total: 5000, status: "unpaid", paymentDate: "2026-06-01" },
      ];
      expect(detectClientsOverThreshold(invoices, 2026)).toHaveLength(0);
    });

    it("año diferente se ignora", () => {
      const invoices = [
        { patientId: "p1", patientName: "Ana", total: 5000, status: "paid", paymentDate: "2025-06-01" },
      ];
      expect(detectClientsOverThreshold(invoices, 2026)).toHaveLength(0);
    });

    it("ordena por total descendente", () => {
      const invoices = [
        { patientId: "p1", patientName: "Ana", total: 5000, status: "paid", paymentDate: "2026-06-01" },
        { patientId: "p2", patientName: "Luis", total: 4000, status: "paid", paymentDate: "2026-06-01" },
      ];
      const r = detectClientsOverThreshold(invoices, 2026);
      expect(r[0].patientName).toBe("Ana");
      expect(r[1].patientName).toBe("Luis");
    });
  });

  describe("buildExpenseBookRows", () => {
    it("formatea fecha dd/mm/yyyy", () => {
      const rows = buildExpenseBookRows([make({ date: "2026-03-15", concept: "Test", amount: 100 })]);
      expect(rows[0].fecha).toBe("15/03/2026");
    });

    it("asigna trimestre correcto", () => {
      const q2 = make({ date: "2026-05-01" });
      const rows = buildExpenseBookRows([q2]);
      expect(rows[0].trimestre).toBe(2);
    });

    it("ordena por fecha ascendente", () => {
      const list: Expense[] = [
        make({ id: "l", date: "2026-11-01" }),
        make({ id: "e", date: "2026-02-01" }),
      ];
      const rows = buildExpenseBookRows(list);
      expect(rows[0].fecha).toContain("01/02/2026"); // 1 Feb comes before 1 Nov
      expect(rows[1].fecha).toContain("01/11/2026");
    });
  });

  describe("totalExpenses", () => {
    it("suma importes del período", () => {
      const list: Expense[] = [
        make({ amount: 100 }),
        make({ id: "b", date: "2026-02-01", amount: 200 }),
      ];
      expect(totalExpenses(list, "2026-01-01", "2026-12-31")).toBe(300);
    });
    it("fuera de rango → 0", () => {
      expect(totalExpenses([make({ amount: 100 })], "2027-01-01", "2027-12-31")).toBe(0);
    });
  });
});
