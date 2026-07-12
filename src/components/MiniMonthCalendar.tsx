/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Mini-calendario mensual de la Agenda: muestra la densidad de citas activas
// por día (puntos) y permite saltar a cualquier fecha con un clic.

import React, { useState, useEffect, useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Appointment } from "../types";

interface MiniMonthCalendarProps {
  selectedDate: Date;
  onSelect: (date: Date) => void;
  appointments: Appointment[];
  workDays: number[];
}

const DAY_LABELS = ["L", "M", "X", "J", "V", "S", "D"];

function toKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function MiniMonthCalendar({ selectedDate, onSelect, appointments, workDays }: MiniMonthCalendarProps) {
  const [viewMonth, setViewMonth] = useState<Date>(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));

  // Sigue al mes de la fecha seleccionada cuando cambia desde fuera.
  useEffect(() => {
    setViewMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
  }, [selectedDate]);

  // Citas activas por día (las canceladas/no presentadas no cuentan como carga).
  const densityByDay = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of appointments) {
      if (a.status === "scheduled" || a.status === "in_progress" || a.status === "completed") {
        map[a.date] = (map[a.date] || 0) + 1;
      }
    }
    return map;
  }, [appointments]);

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstOffset = (new Date(year, month, 1).getDay() + 6) % 7; // lunes = 0

  const todayKey = toKey(new Date());
  const selectedKey = toKey(selectedDate);

  return (
    <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-md rounded-2xl border border-white/20 dark:border-slate-800/50 shadow-sm p-3 select-none">
      <div className="flex items-center justify-between mb-2">
        <button
          onClick={() => setViewMonth(new Date(year, month - 1, 1))}
          className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full cursor-pointer text-slate-400"
          title="Mes anterior"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 capitalize">
          {viewMonth.toLocaleDateString("es-ES", { month: "long", year: "numeric" })}
        </span>
        <button
          onClick={() => setViewMonth(new Date(year, month + 1, 1))}
          className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full cursor-pointer text-slate-400"
          title="Mes siguiente"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center">
        {DAY_LABELS.map((l, i) => (
          <span key={i} className="text-[9px] font-bold text-slate-400 uppercase py-1">{l}</span>
        ))}
        {Array.from({ length: firstOffset }, (_, i) => <span key={`pad-${i}`} />)}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1;
          const date = new Date(year, month, day);
          const key = toKey(date);
          const count = densityByDay[key] || 0;
          const isSelected = key === selectedKey;
          const isToday = key === todayKey;
          const isWorkDay = workDays.includes(date.getDay());

          return (
            <button
              key={key}
              onClick={() => onSelect(date)}
              title={count > 0 ? `${count} cita(s)` : undefined}
              className={`relative flex flex-col items-center py-1 rounded-lg cursor-pointer transition-colors text-[11px] font-semibold
                ${isSelected
                  ? "bg-teal-600 text-white shadow-sm"
                  : isToday
                    ? "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300"
                    : isWorkDay
                      ? "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      : "text-slate-300 dark:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
            >
              {day}
              <span className="flex gap-0.5 h-1 mt-0.5">
                {Array.from({ length: Math.min(count, 3) }, (_, d) => (
                  <span
                    key={d}
                    className={`w-1 h-1 rounded-full ${isSelected ? "bg-white" : count >= 4 ? "bg-rose-500" : "bg-teal-500"}`}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
