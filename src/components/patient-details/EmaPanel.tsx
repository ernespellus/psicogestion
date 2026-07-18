/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * PSI-34 — Panel EMA: configuración del diario y visualización semanal.
 * Integrado en la ficha del paciente (PatientDetailsPage).
 * 100% local para lectura; mutations van por API autenticada.
 */

import React, { useMemo, useState } from "react";
import {
  BookOpen, AlertTriangle, Send, PauseCircle, PlayCircle,
  ChevronDown, ChevronUp, Loader2,
} from "lucide-react";
import { Patient, EmaConfig, EmaEntry, EmaStreakAlert } from "../../types";
import { localDB } from "../../utils/localDB";
import {
  buildEmaStreakAlert, countBadStreak, getWeekEntries,
  getEmaEventMarkers, buildDefaultEmaItems,
} from "../../utils/ema";

interface EmaPanelProps {
  patient: Patient;
  appointments: import("../../types").Appointment[];
  onActivated?: () => void; // callback cuando se activa EMA
}

const EMA_COLORS = ["#94a3b8", "#64748b", "#475569", "#334155", "#1e293b"];

function EmaMiniChart({ entries }: { entries: EmaEntry[] }) {
  if (entries.length === 0) {
    return <p className="text-xs text-slate-400 italic">Sin datos esta semana.</p>;
  }
  // 7-day grid: render bars for mood only
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400_000);
    return d.toISOString().slice(0, 10);
  });
  return (
    <div className="flex items-end gap-1 h-16">
      {days.map(day => {
        const entry = entries.find(e => e.date === day);
        const h = entry ? Math.round((entry.mood / 10) * 56) + 4 : 4;
        const color = entry
          ? entry.mood <= 4 ? "#ef4444"
          : entry.mood <= 6 ? "#f59e0b"
          : "#22c55e"
          : "#e2e8f0";
        return (
          <div key={day} className="flex-1 flex flex-col items-center gap-0.5">
            <div
              className="w-full rounded-sm transition-all"
              style={{ height: `${h}px`, backgroundColor: color, minHeight: "4px" }}
              title={entry ? `Ánimo: ${entry.mood}/10${entry.anxiety !== undefined ? ` · Ansiedad: ${entry.anxiety}/10` : ""}` : "Sin dato"}
            />
            <span className="text-[9px] text-slate-400">
              {new Date(day + "T12:00:00").toLocaleDateString("es-ES", { weekday: "narrow" })}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function EmaPanel({ patient, appointments, onActivated }: EmaPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [activating, setActivating] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [formConfig, setFormConfig] = useState<EmaConfig>({
    enabled: false,
    items: buildDefaultEmaItems(),
    moodThreshold: 4,
    anxietyThreshold: 7,
    streakDays: 3,
  });

  const todayISO = new Date().toISOString().slice(0, 10);
  const allEntries = localDB.getEmaEntries(patient.id);
  const weekEntries = getWeekEntries(allEntries, todayISO);
  const config = patient.emaConfig;
  const hasEma = !!(config?.enabled);

  const streakAlert: EmaStreakAlert | null = useMemo(() => {
    if (!config?.enabled || allEntries.length === 0) return null;
    return buildEmaStreakAlert(allEntries, config, patient.name);
  }, [allEntries, config, patient.name]);

  const badStreak = useMemo(() => {
    if (!config?.enabled) return 0;
    return countBadStreak(allEntries, config);
  }, [allEntries, config]);

  async function activateAndSend() {
    setActivating(true);
    try {
      const resp = await fetch("/api/portal/ema", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token") || ""}` },
        body: JSON.stringify({ patientId: patient.id, emaConfig: formConfig }),
      });
      if (resp.ok) {
        onActivated?.();
      }
    } finally {
      setActivating(false);
    }
  }

  async function sendLink() {
    if (!config?.enabled) return;
    setSending(true);
    try {
      const resp = await fetch("/api/portal/ema", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token") || ""}` },
        body: JSON.stringify({ patientId: patient.id, emaConfig: config }),
      });
      if (resp.ok) setSent(true);
    } finally {
      setSending(false);
    }
  }

  const eventMarkers = useMemo(() => {
    if (!hasEma || weekEntries.length === 0) return [];
    return getEmaEventMarkers(weekEntries, appointments, todayISO);
  }, [weekEntries, appointments, todayISO, hasEma]);

  return (
    <section className="p-4 bg-slate-50/70 dark:bg-slate-800/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/40 space-y-3">
      <button
        className="w-full flex items-center justify-between text-left cursor-pointer"
        onClick={() => setExpanded(v => !v)}
      >
        <h3 className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
          <BookOpen className="h-3.5 w-3.5" /> EMA — Diario entre sesiones
          {hasEma && (
            <span className="inline-flex items-center gap-1 ml-1">
              {streakAlert ? (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-red-100 text-red-600 text-[10px] font-semibold">
                  <AlertTriangle className="h-3 w-3" />
                  {streakAlert.streak} días bajo umbral
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-semibold">
                  {allEntries.length} entradas
                </span>
              )}
            </span>
          )}
        </h3>
        {expanded ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
      </button>

      {expanded && (
        <div className="space-y-3">
          {!hasEma ? (
            <>
              <p className="text-xs text-slate-500">
                Activa un diario de check-in diario para este paciente: ánim o 1-10,
                sueño, ansiedad y notas opcionales. Recibirás alertas si acumula
                días consecutivos por debajo del umbral.
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-white dark:bg-slate-900/40 rounded-lg p-2 border border-slate-200 dark:border-slate-700">
                  <p className="text-slate-500">Umbral ánimo</p>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={formConfig.moodThreshold}
                    onChange={e => setFormConfig(c => ({ ...c, moodThreshold: parseInt(e.target.value) || 4 }))}
                    className="w-full bg-transparent border-b border-slate-300 text-sm font-medium text-slate-700 focus:outline-none"
                  />
                  <p className="text-slate-400 text-[10px]">≤ este valor = día malo</p>
                </div>
                <div className="bg-white dark:bg-slate-900/40 rounded-lg p-2 border border-slate-200 dark:border-slate-700">
                  <p className="text-slate-500">Umbral ansiedad</p>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={formConfig.anxietyThreshold}
                    onChange={e => setFormConfig(c => ({ ...c, anxietyThreshold: parseInt(e.target.value) || 7 }))}
                    className="w-full bg-transparent border-b border-slate-300 text-sm font-medium text-slate-700 focus:outline-none"
                  />
                  <p className="text-slate-400 text-[10px]">≥ este valor = día malo</p>
                </div>
                <div className="bg-white dark:bg-slate-900/40 rounded-lg p-2 border border-slate-200 dark:border-slate-700 col-span-2">
                  <p className="text-slate-500">Racha para alerta</p>
                  <input
                    type="number"
                    min={2}
                    max={14}
                    value={formConfig.streakDays}
                    onChange={e => setFormConfig(c => ({ ...c, streakDays: parseInt(e.target.value) || 3 }))}
                    className="w-full bg-transparent border-b border-slate-300 text-sm font-medium text-slate-700 focus:outline-none"
                  />
                  <p className="text-slate-400 text-[10px]">días consecutivos malos para generar aviso</p>
                </div>
              </div>
              <button
                type="button"
                disabled={activating}
                onClick={activateAndSend}
                className="w-full flex items-center justify-center gap-2 bg-teal-600 text-white rounded-lg py-2 text-sm font-medium disabled:opacity-50 hover:bg-teal-700"
              >
                {activating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {activating ? "Activando..." : "Activar y enviar enlace al paciente"}
              </button>
            </>
          ) : (
            <>
              {/* Aviso de streak */}
              {streakAlert && (
                <div className="flex items-start gap-2 p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/40 rounded-xl">
                  <AlertTriangle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                      Racha de {streakAlert.streak} días {streakAlert.type === "mood" ? "con ánimo bajo" : "con ansiedad alta"}
                    </p>
                    <p className="text-xs text-red-600 dark:text-red-400">
                      Desde {new Date(streakAlert.since + "T12:00:00").toLocaleDateString("es-ES")}.
                      {' '}Considera contactar al paciente.
                    </p>
                  </div>
                </div>
              )}

              {/* Mini chart de la semana */}
              <div className="bg-white dark:bg-slate-900/40 rounded-xl p-3 border border-slate-200 dark:border-slate-700">
                <p className="text-xs text-slate-500 mb-2">Esta semana · Ánimo</p>
                <EmaMiniChart entries={weekEntries} />

                {/* Marcadores de eventos */}
                {eventMarkers.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                    {eventMarkers.map((m, i) => (
                      <p key={i} className="text-[10px] text-slate-400">
                        {m.date}: {m.label}
                      </p>
                    ))}
                  </div>
                )}

                <p className="text-[10px] text-slate-400 mt-2">
                  {weekEntries.length === 0 ? "Sin entradas esta semana." : `${weekEntries.length}/7 días registrados`}
                  {badStreak > 0 && badStreak < (config?.streakDays ?? 3) && (
                    <span className="ml-2 text-amber-600">· {badStreak} día{badStreak > 1 ? "s" : ""} malo{badStreak > 1 ? "s" : ""} seguido{badStreak > 1 ? "s" : ""}</span>
                  )}
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={sendLink}
                  className="flex-1 flex items-center justify-center gap-1.5 bg-teal-600 text-white rounded-lg py-2 text-xs font-medium disabled:opacity-50 hover:bg-teal-700"
                >
                  {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  {sent ? "Enlace enviado" : sending ? "Enviando..." : "Reenviar enlace"}
                </button>
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <PauseCircle className="h-3.5 w-3.5" />
                  <span>Pausar desde el portal</span>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
