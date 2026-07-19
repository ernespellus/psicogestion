/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * PracticeAnalytics — Analítica de la propia práctica (PSI-35).
 *
 * Panel de "práctica deliberada" para que el profesional reflexione
 * sobre su propia actuación: patrones de sesión, resultados de los pacientes,
 * uso de técnicas, distribución de su agenda.
 */

import { useMemo } from "react";
import { TrendingUp, Users, Calendar, Award, Clock, BarChart2 } from "lucide-react";
import { localDB } from "../utils/localDB";
import { getAttendanceStats } from "../utils/attendance";

const MONTHS_ES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

function formatCurrency(n: number) {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n);
}

export default function PracticeAnalytics() {
  const patients = useMemo(() => localDB.getPatients(), []);
  const appointments = useMemo(() => localDB.getAppointments() as any[], []);
  const invoices = useMemo(() => localDB.getInvoices(), []);
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  // ---- Período: últimos 6 meses ----
  const months = useMemo(() => {
    const result = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(currentYear, currentMonth - i, 1);
      result.push({ year: d.getFullYear(), month: d.getMonth() });
    }
    return result;
  }, [currentYear, currentMonth]);

  const monthLabel = (y: number, m: number) => `${MONTHS_ES[m]} ${y}`;

  // ---- Sesiones por mes ----
  const sessionsPerMonth = useMemo(() =>
    months.map(({ year, month }) => {
      const count = appointments.filter(a => {
        const d = new Date(a.date);
        return d.getFullYear() === year && d.getMonth() === month && a.status === "completed";
      }).length;
      return count;
    }), [appointments, months]);

  const maxSessions = Math.max(...sessionsPerMonth, 1);

  // ---- Facturación por mes ----
  const revenuePerMonth = useMemo(() =>
    months.map(({ year, month }) => {
      const total = invoices
        .filter(inv => {
          const d = new Date(inv.issueDate);
          return d.getFullYear() === year && d.getMonth() === month && inv.status === "paid";
        })
        .reduce((sum, inv) => sum + inv.total, 0);
      return total;
    }), [invoices, months]);

  const maxRevenue = Math.max(...revenuePerMonth, 1);

  // ---- Carga de trabajo ----
  const thisMonthApps = appointments.filter(a => {
    const d = new Date(a.date);
    return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
  });
  const completedThisMonth = thisMonthApps.filter(a => a.status === "completed").length;
  const canceledThisMonth = thisMonthApps.filter(a => a.status === "canceled").length;
  const noShowThisMonth = thisMonthApps.filter(a => a.status === "no_show").length;
  const totalSlotsThisMonth = thisMonthApps.length;

  // ---- Distribución de pacientes ----
  const activePatients = patients.filter(p => p.status === "active").length;
  const inactivePatients = patients.filter(p => p.status === "inactive").length;

  // ---- Tasa de no-show global ----
  const globalStats = useMemo(() => {
    let total = 0, completed = 0, noShows = 0;
    patients.forEach(p => {
      const stats = getAttendanceStats(p.id, appointments);
      total += stats.total;
      completed += stats.completed;
      noShows += stats.noShows;
    });
    return { total, completed, noShows, noShowRate: total > 0 ? noShows / total : 0 };
  }, [patients, appointments]);

  // ---- Próximas citas (semana) ----
  const nextWeekApps = appointments.filter(a => {
    const d = new Date(a.date);
    const now = new Date();
    const weekAhead = new Date(now.getTime() + 7 * 24 * 3600_000);
    return d >= now && d <= weekAhead && a.status === "scheduled";
  });

  // ---- Ingresos totales del año ----
  const yearRevenue = useMemo(() =>
    invoices
      .filter(inv => new Date(inv.issueDate).getFullYear() === currentYear && inv.status === "paid")
      .reduce((s, inv) => s + inv.total, 0), [invoices, currentYear]);

  // ---- Media de sesiones/semana ----
  const weeksElapsed = Math.max(1, Math.ceil((now.getTime() - new Date(currentYear, 0, 1).getTime()) / (7 * 24 * 3600_000)));
  const totalCompletedYear = appointments.filter(a =>
    new Date(a.date).getFullYear() === currentYear && a.status === "completed"
  ).length;
  const avgSessionsPerWeek = (totalCompletedYear / weeksElapsed).toFixed(1);

  // ---- Top técnicos usados (de SessionNotes que contengan palabras clave) ----
  // (simplificado — se basa en cuántas notas se escribieron, como proxy de uso de técnicas)
  const notes = useMemo(() => localDB.getSessionNotes(), []);
  const techniquesCount = useMemo(() => {
    const counts: Record<string, number> = {
      "TCC": 0, "ERP": 0, " Mindfulness": 0, "Psicodinámica": 0,
      "ACT": 0, "DBT": 0, "EMDR": 0, "Entrevista": 0,
    };
    notes.forEach(n => {
      const text = (n.content ?? "").toLowerCase();
      Object.keys(counts).forEach(t => {
        if (text.includes(t.toLowerCase())) counts[t]++;
      });
    });
    return counts;
  }, [notes]);

  const topTechniques = Object.entries(techniquesCount)
    .filter(([, v]) => v > 0)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5);

  // ---- KPI cards ----
  const kpis = [
    {
      icon: <Calendar className="h-5 w-5" />,
      label: "Sesiones este mes",
      value: String(completedThisMonth),
      sub: `${canceledThisMonth} canceladas, ${noShowThisMonth} no-shows`,
      color: "text-teal-600",
      bg: "bg-teal-50 dark:bg-teal-950/30",
    },
    {
      icon: <TrendingUp className="h-5 w-5" />,
      label: "Facturado este mes",
      value: formatCurrency(revenuePerMonth[revenuePerMonth.length - 1]),
      sub: `${formatCurrency(yearRevenue)} en ${currentYear}`,
      color: "text-green-600",
      bg: "bg-green-50 dark:bg-green-950/30",
    },
    {
      icon: <Users className="h-5 w-5" />,
      label: "Pacientes activos",
      value: String(activePatients),
      sub: `${inactivePatients} inactivos`,
      color: "text-blue-600",
      bg: "bg-blue-50 dark:bg-blue-950/30",
    },
    {
      icon: <Award className="h-5 w-5" />,
      label: "Tasa de no-show",
      value: `${(globalStats.noShowRate * 100).toFixed(1)}%`,
      sub: `${globalStats.noShows} de ${globalStats.total} citas`,
      color: globalStats.noShowRate > 0.1 ? "text-red-600" : "text-green-600",
      bg: globalStats.noShowRate > 0.1 ? "bg-red-50 dark:bg-red-950/30" : "bg-green-50 dark:bg-green-950/30",
    },
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      <p className="text-sm text-gray-500">
        Reflexión sobre tu práctica profesional. Datos agregados y anónimos — ningún
        detalle clínico se muestra aquí.
      </p>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {kpis.map(({ icon, label, value, sub, color, bg }) => (
          <div key={label} className={`rounded-xl p-4 ${bg}`}>
            <div className={`mb-2 ${color}`}>{icon}</div>
            <div className="text-2xl font-bold text-gray-800 dark:text-white">{value}</div>
            <div className="mt-0.5 text-xs font-medium text-gray-600 dark:text-gray-300">{label}</div>
            <div className="mt-0.5 text-xs text-gray-400">{sub}</div>
          </div>
        ))}
      </div>

      {/* Sessions chart (last 6 months) */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-white">
          <BarChart2 className="h-4 w-4" />
          Sesiones completadas (últimos 6 meses)
        </h3>
        <div className="flex items-end gap-2" style={{ height: 120 }}>
          {sessionsPerMonth.map((count, i) => {
            const pct = (count / maxSessions) * 100;
            return (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-xs font-mono text-gray-500">{count}</span>
                <div
                  className="w-full rounded-t-md bg-teal-500 transition-all"
                  style={{ height: `${pct}%`, minHeight: count > 0 ? 4 : 0 }}
                  title={`${count} sesiones`}
                />
                <span className="text-[10px] text-gray-400">{monthLabel(months[i].year, months[i].month)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Revenue chart */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-white">
          <TrendingUp className="h-4 w-4" />
          Ingresos facturados (últimos 6 meses)
        </h3>
        <div className="flex items-end gap-2" style={{ height: 100 }}>
          {revenuePerMonth.map((amount, i) => {
            const pct = (amount / maxRevenue) * 100;
            return (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-xs font-mono text-gray-500">{formatCurrency(amount)}</span>
                <div
                  className="w-full rounded-t-md bg-green-500 transition-all"
                  style={{ height: `${pct}%`, minHeight: amount > 0 ? 4 : 0 }}
                  title={formatCurrency(amount)}
                />
                <span className="text-[10px] text-gray-400">{monthLabel(months[i].year, months[i].month)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Two-column stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Appointments next week */}
        <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
          <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-500">
            <Clock className="h-3.5 w-3.5" />
            Próx. 7 días
          </h3>
          {nextWeekApps.length === 0 ? (
            <p className="text-sm text-gray-400">No hay citas programadas.</p>
          ) : (
            <ul className="space-y-1.5">
              {nextWeekApps.slice(0, 7).map(app => (
                <li key={app.id} className="flex items-center justify-between text-sm">
                  <span className="text-gray-700 dark:text-gray-200">{app.patientName ?? "Sin nombre"}</span>
                  <span className="text-xs text-gray-400">
                    {new Date(app.date).toLocaleDateString("es-ES", { day: "numeric", month: "short" })} {app.time}
                  </span>
                </li>
              ))}
              {nextWeekApps.length > 7 && (
                <li className="text-xs text-gray-400">+{nextWeekApps.length - 7} más</li>
              )}
            </ul>
          )}
        </div>

        {/* Practice stats */}
        <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
          <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-500">
            <Award className="h-3.5 w-3.5" />
            stats. de práctica
          </h3>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600 dark:text-gray-400">Media sesiones/semana</span>
              <span className="font-medium text-gray-800 dark:text-white">{avgSessionsPerWeek}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600 dark:text-gray-400">Citas este año</span>
              <span className="font-medium text-gray-800 dark:text-white">{totalCompletedYear}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600 dark:text-gray-400">Ingresos {currentYear}</span>
              <span className="font-medium text-green-600 dark:text-green-400">{formatCurrency(yearRevenue)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600 dark:text-gray-400">Tasa ocupación</span>
              <span className="font-medium text-gray-800 dark:text-white">
                {totalSlotsThisMonth > 0
                  ? `${((completedThisMonth / Math.max(totalSlotsThisMonth, 1)) * 100).toFixed(0)}%`
                  : "—"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Techniques (notes-based proxy) */}
      {topTechniques.length > 0 && (
        <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-gray-500">
            Técnicas detectadas en notas (proxy)
          </h3>
          <div className="space-y-2">
            {topTechniques.map(([tech, count]) => (
              <div key={tech} className="flex items-center gap-3">
                <span className="w-28 text-sm text-gray-700 dark:text-gray-200">{tech}</span>
                <div className="flex-1 rounded-full bg-gray-100 dark:bg-gray-800">
                  <div
                    className="h-2 rounded-full bg-teal-500 transition-all"
                    style={{ width: `${Math.min((count / topTechniques[0][1]) * 100, 100)}%` }}
                  />
                </div>
                <span className="w-8 text-right text-xs text-gray-400">{count}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
