/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * FinanceDashboard — Panel financiero sin jerga (PSI-42).
 *
 * Muestra al psicólogo, en lenguaje llano:
 * - Qué ha facturado / cobrado / le deben, por período.
 * - Sus gastos deducibles.
 * - La reserva de impuestos estimada.
 * - Próximo vencimiento fiscal.
 *
 * Los textos pedagógicos ("¿qué es esto?") son orientativos;
 * se recomienda revisarlos con el gestor antes de darlos por buenos.
 */

import { useState, useMemo, useCallback } from "react";
import {
  summarizeBilling,
  calculateTaxReserve,
  getFiscalDeadlines,
  nextFiscalDeadline,
  getYearPeriods,
  currentQuarter,
} from "../utils/finance";
import { summarizeExpenses } from "../utils/expenses";
import { localDB } from "../utils/localDB";
import { buildQuarterlyPackage } from "../utils/quarterlyPackage";
import { Expense } from "../types";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatCurrency(n: number): string {
  return `${n.toFixed(2).replace(".", ",")} €`;
}

function formatDate(dateStr: string): string {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}/${y}`;
}

// ---------------------------------------------------------------------------
// FiscalDeadlineBanner
// ---------------------------------------------------------------------------

function FiscalDeadlineBanner() {
  const today = new Date().toISOString().slice(0, 10);
  const deadlines = useMemo(() => getFiscalDeadlines(new Date().getFullYear()), []);
  const next = useMemo(() => nextFiscalDeadline(deadlines, today), [deadlines, today]);

  if (!next) return null;

  const daysUntil = Math.ceil(
    (new Date(next.date + "T00:00:00").getTime() - Date.now()) / (1000 * 60 * 60 * 24),
  );

  const urgent = daysUntil <= 7;

  return (
    <div
      className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm ${
        urgent
          ? "bg-amber-50 border border-amber-200 text-amber-800 dark:bg-amber-900/20 dark:border-amber-800 dark:text-amber-300"
          : "bg-blue-50 border border-blue-200 text-blue-800 dark:bg-blue-900/20 dark:border-blue-800 dark:text-blue-300"
      }`}
    >
      <span className="text-lg">📅</span>
      <div className="flex-1">
        <span className="font-bold">{next.label}</span>
        <span className="ml-2 text-xs opacity-75">{next.description}</span>
      </div>
      <div className="shrink-0 text-right">
        <div className="text-xs opacity-60">
          {daysUntil === 0 ? "¡Hoy!" : `en ${daysUntil} día${daysUntil !== 1 ? "s" : ""}`}
        </div>
        <div className="text-xs font-medium">{formatDate(next.date)}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// MetricCard
// ---------------------------------------------------------------------------

interface MetricCardProps {
  title: string;
  value: string;
  subtitle?: string;
  description?: string;
  variant?: "default" | "success" | "warning" | "danger";
}

function MetricCard({
  title, value, subtitle, description, variant = "default",
}: MetricCardProps) {
  const borderColors: Record<string, string> = {
    default: "border-gray-200 dark:border-gray-700",
    success: "border-green-200 dark:border-green-800",
    warning: "border-amber-200 dark:border-amber-800",
    danger: "border-red-200 dark:border-red-800",
  };
  const valueColors: Record<string, string> = {
    default: "text-gray-900 dark:text-white",
    success: "text-green-700 dark:text-green-300",
    warning: "text-amber-700 dark:text-amber-300",
    danger: "text-red-700 dark:text-red-300",
  };
  const bgColors: Record<string, string> = {
    default: "bg-white dark:bg-gray-800",
    success: "bg-green-50 dark:bg-green-900/10",
    warning: "bg-amber-50 dark:bg-amber-900/10",
    danger: "bg-red-50 dark:bg-red-900/10",
  };

  return (
    <div
      className={`rounded-xl border p-4 ${borderColors[variant]} ${bgColors[variant]}`}
    >
      <div className="mb-1 text-xs font-medium uppercase tracking-wider text-gray-400 dark:text-gray-500">
        {title}
      </div>
      <div className={`text-2xl font-bold ${valueColors[variant]}`}>
        {value}
      </div>
      {subtitle && (
        <div className="mt-1 text-xs text-gray-400 dark:text-gray-500">
          {subtitle}
        </div>
      )}
      {description && (
        <div className="mt-2 flex items-start gap-1.5 text-xs text-gray-500 dark:text-gray-400">
          <span>💡</span>
          <span>{description}</span>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

export default function FinanceDashboard() {
  const [selectedPeriod, setSelectedPeriod] = useState<string>("quarter");
  const [irpfRate, setIrpfRate] = useState<number>(() => {
    const s = localDB.getSettings();
    return s.taxReserveRate ?? 20;
  });

  const today = new Date().toISOString().slice(0, 10);
  const currentYear = new Date().getFullYear();

  // Períodos disponibles
  const periods = useMemo(() => getYearPeriods(currentYear), [currentYear]);
  const q = currentQuarter();

  const periodMap: Record<string, { startDate: string; endDate: string }> = {
    quarter: { startDate: q.startDate, endDate: q.endDate },
    year: { startDate: `${currentYear}-01-01`, endDate: `${currentYear}-12-31` },
    ...Object.fromEntries(periods.map(p => [p.label, { startDate: p.startDate, endDate: p.endDate }])),
  };

  const { startDate, endDate } = periodMap[selectedPeriod] ?? periodMap.quarter;

  // Datos
  const invoices = useMemo(() => localDB.getInvoices(), []);
  const expenses = useMemo<Expense[]>(() => localDB.getExpenses(), []);

  const billing = useMemo(
    () => summarizeBilling(invoices, startDate, endDate),
    [invoices, startDate, endDate],
  );

  const expenseSummary = useMemo(
    () => summarizeExpenses(expenses, startDate, endDate),
    [expenses, startDate, endDate],
  );

  const taxReserve = useMemo(
    () => calculateTaxReserve(billing, expenses, startDate, endDate, { irpfRate }),
    [billing, expenses, startDate, endDate, irpfRate],
  );

  const handleSaveIrpf = (rate: number) => {
    setIrpfRate(rate);
    const settings = localDB.getSettings();
    localDB.saveSettings({ ...settings, taxReserveRate: rate });
  };

  const [downloadingPackage, setDownloadingPackage] = useState(false);

  // Breadcrumb del período
  const periodLabel = selectedPeriod === "quarter"
    ? `Trimestre actual (${formatDate(startDate)} – ${formatDate(endDate)})`
    : selectedPeriod === "year"
    ? `Año ${currentYear}`
    : selectedPeriod;

  const handleDownloadQuarterlyPackage = useCallback(async () => {
    setDownloadingPackage(true);
    try {
      // Sessions in period from appointments (sync local data)
      const appointments = (localDB.getAppointments() ?? []).filter(
        (a: any) => a.date >= startDate && a.date <= endDate && a.status === "completed",
      );
      const sessions = appointments.map((a: any) => ({
        patientId: a.patientId,
        patientName: a.patientName,
      }));
      const blob = await buildQuarterlyPackage({
        periodLabel,
        startDate,
        endDate,
        invoices,
        expenses,
        sessions,
        taxReserveConfig: { irpfRate },
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `paquete-trimestral-${startDate}-${endDate}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("[quarterlyPackage]", err);
      alert("No se pudo generar el paquete. Inténtalo de nuevo.");
    } finally {
      setDownloadingPackage(false);
    }
  }, [periodLabel, startDate, endDate, invoices, expenses, irpfRate]);

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-200 px-6 py-4 dark:border-gray-700">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Mis finanzas
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Resumen de facturación, gastos y obligaciones fiscales.
          </p>
        </div>
        <button
          onClick={handleDownloadQuarterlyPackage}
          disabled={downloadingPackage}
          className="flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm
            font-medium text-white transition hover:bg-teal-700 disabled:opacity-50"
        >
          {downloadingPackage ? "Generando…" : "📥 Paquete trimestral"}
        </button>
      </div>

      <div className="flex-1 overflow-auto">
        <div className="space-y-6 p-6">
          {/* Deadline fiscal */}
          <FiscalDeadlineBanner />

          {/* Selector de período */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-sm font-medium text-gray-600 dark:text-gray-400">
              Período:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: "quarter", label: "Este trimestre" },
                { key: "year", label: `Año ${currentYear}` },
                ...periods.slice(1).map(p => ({ key: p.label, label: p.label })),
              ].map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setSelectedPeriod(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    selectedPeriod === key
                      ? "bg-teal-600 text-white"
                      : "border border-gray-300 text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Período activo */}
          <div className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500 dark:bg-gray-800">
            📅 {periodLabel}
          </div>

          {/* Grid de métricas */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              title="Total facturado"
              value={formatCurrency(billing.totalIssued)}
              subtitle="En el período"
              description="Cantidad total emitida en facturas (sin rectificativas)."
            />
            <MetricCard
              title="Cobrado"
              value={formatCurrency(billing.totalCollected)}
              variant="success"
              subtitle="Ingresos recibidos"
              description="Solo facturas con estado 'pagado'. Es tu ingreso real."
            />
            <MetricCard
              title="Pendiente de cobro"
              value={formatCurrency(billing.totalPending)}
              variant={billing.totalOverdue > 0 ? "danger" : "warning"}
              subtitle={
                billing.totalOverdue > 0
                  ? `${formatCurrency(billing.totalOverdue)} vencido`
                  : "Facturado pero no cobrado"
              }
              description="Facturas con estado 'pendiente' o 'vencido'. Son tu dinero — cobrarlas es lo que más importa."
            />
            <MetricCard
              title="Gastos deducibles"
              value={formatCurrency(expenseSummary.total)}
              subtitle={`${expenseSummary.byCategory.length} categoría${expenseSummary.byCategory.length !== 1 ? "s" : ""}`}
              description="Gastos registrados en el período.Reducer estos mejora el beneficio neto."
            />
          </div>

          {/* Reserva fiscal */}
          <div className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50 to-white
            p-5 dark:border-teal-800 dark:from-teal-900/20 dark:to-transparent">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-teal-800 dark:text-teal-200">
                  💰 Reserva para impuestos
                </h2>
                <p className="mt-1 text-sm text-teal-600 dark:text-teal-400">
                  Estimación orientativa. Consulta con tu gestoría.
                </p>
              </div>
              {/* Tasa IRPF */}
              <div className="flex items-center gap-2">
                <label className="text-xs text-gray-500 dark:text-gray-400">% IRPF:</label>
                <select
                  value={irpfRate}
                  onChange={e => handleSaveIrpf(Number(e.target.value))}
                  className="rounded-lg border border-teal-200 bg-white px-2 py-1 text-sm
                    focus:border-teal-500 focus:outline-none dark:border-teal-700 dark:bg-gray-800"
                >
                  {[15, 18, 19, 20, 21, 22, 23, 24, 25].map(r => (
                    <option key={r} value={r}>{r}%</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl bg-white/80 p-4 dark:bg-gray-800/50">
                <div className="text-xs font-medium uppercase text-gray-400">Beneficio bruto</div>
                <div className={`text-2xl font-bold ${
                  taxReserve.grossProfit >= 0 ? "text-gray-800 dark:text-white" : "text-red-500"
                }`}>
                  {formatCurrency(taxReserve.grossProfit)}
                </div>
                <div className="mt-1 text-xs text-gray-400">
                  Cobrado – Gastos
                </div>
              </div>

              <div className="rounded-xl bg-teal-600 p-4 text-white">
                <div className="text-xs font-medium uppercase text-teal-200">Reserva estimada</div>
                <div className="text-3xl font-bold">
                  {formatCurrency(taxReserve.taxReserve)}
                </div>
                <div className="mt-1 text-xs text-teal-200">
                  {irpfRate}% sobre el beneficio
                </div>
              </div>

              <div className="rounded-xl bg-white/80 p-4 dark:bg-gray-800/50">
                <div className="text-xs font-medium uppercase text-gray-400">Beneficio neto</div>
                <div className={`text-2xl font-bold ${
                  taxReserve.netProfit >= 0 ? "text-gray-800 dark:text-white" : "text-red-500"
                }`}>
                  {formatCurrency(taxReserve.netProfit)}
                </div>
                <div className="mt-1 text-xs text-gray-400">
                  Después de reserva
                </div>
              </div>
            </div>

            <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
              ⚠️ Esta es una estimación orientativa ({irpfRate}% IRPF sobre el beneficio).
              Tu situación real depende de tu base imponible completa. Confirma con tu gestoría.
            </p>
          </div>

          {/* Desglose de gastos */}
          {expenseSummary.byCategory.length > 0 && (
            <div>
              <h3 className="mb-3 text-sm font-bold text-gray-700 dark:text-gray-300">
                Gastos por categoría
              </h3>
              <div className="space-y-2">
                {expenseSummary.byCategory
                  .sort((a, b) => b.total - a.total)
                  .map(cat => (
                    <div
                      key={cat.category}
                      className="flex items-center gap-3 rounded-lg border border-gray-100
                        bg-white px-4 py-2 dark:border-gray-700 dark:bg-gray-800"
                    >
                      <span className="w-40 truncate text-sm text-gray-700 dark:text-gray-300">
                        {cat.label}
                      </span>
                      <div className="flex-1">
                        <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                          <div
                            className="h-full rounded-full bg-teal-500"
                            style={{
                              width: `${Math.min(
                                100,
                                (cat.total / (expenseSummary.total || 1)) * 100,
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-medium text-gray-700
                        dark:text-gray-200">
                        {formatCurrency(cat.total)}
                      </span>
                      <span className="shrink-0 text-xs text-gray-400">
                        ({cat.count})
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Calendario fiscal del año */}
          <div>
            <h3 className="mb-3 text-sm font-bold text-gray-700 dark:text-gray-300">
              Calendario fiscal {currentYear}
            </h3>
            <div className="space-y-2">
              {getFiscalDeadlines(currentYear).map(deadline => {
                const daysUntil = Math.ceil(
                  (new Date(deadline.date + "T00:00:00").getTime() - Date.now()) /
                    (1000 * 60 * 60 * 24),
                );
                const past = daysUntil < 0;
                return (
                  <div
                    key={deadline.id}
                    className={`flex items-center gap-3 rounded-lg border px-4 py-2.5 text-sm ${
                      past
                        ? "border-gray-100 bg-gray-50 text-gray-400 dark:border-gray-800 dark:bg-gray-900"
                        : "border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800"
                    }`}
                  >
                    <span className="w-36 shrink-0 font-medium">{deadline.label}</span>
                    <span className="flex-1 text-xs text-gray-500">{deadline.description}</span>
                    <span className={`shrink-0 text-xs font-medium ${
                      past ? "text-gray-400" : daysUntil <= 7 ? "text-amber-600" : "text-gray-600 dark:text-gray-300"
                    }`}>
                      {past ? "✅ Pasado" : formatDate(deadline.date)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Info RGPD / Minimización */}
          <div className="rounded-lg border border-blue-100 bg-blue-50 p-4 text-xs
            text-blue-700 dark:border-blue-900 dark:bg-blue-900/20 dark:text-blue-300">
            ℹ️ Este panel solo muestra <strong>agregados financieros</strong>: cantidades,
            no datos de pacientes ni historias clínicas. No necesita contraseña para exportar.
            El paquete trimestral para la gestoría (PSI-44) aplica protección adicional.
          </div>
        </div>
      </div>
    </div>
  );
}
