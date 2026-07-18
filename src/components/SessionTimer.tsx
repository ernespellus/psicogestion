/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * SessionTimer — temporizador de sesión discreto (PSI-31).
 * Se muestra cuando una cita pasa a "in_progress" y avisa 5 min antes del fin.
 * No bloquea la UI; es purely presentational con un efecto lateral de notify.
 */

import React, { useEffect, useRef, useState } from "react";
import { Clock, AlertTriangle } from "lucide-react";

interface SessionTimerProps {
  /** Duración de la sesión en minutos (de la cita o de los ajustes). */
  durationMinutes: number;
  /** Timestamp en ms cuando empezó la sesión. */
  startTimeMs: number;
  /** Callback opcional cuando quedan 5 minutos (para叠加通知). */
  onFiveMinutesLeft?: () => void;
}

/** Formatea ms → "mm:ss" o "hh:mm:ss". */
function formatRemaining(ms: number): string {
  if (ms <= 0) return "00:00";
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export default function SessionTimer({
  durationMinutes,
  startTimeMs,
  onFiveMinutesLeft,
}: SessionTimerProps) {
  const endTimeMs = startTimeMs + durationMinutes * 60 * 1000;
  const fiveMinMs = 5 * 60 * 1000;

  const [remainingMs, setRemainingMs] = useState<number>(() => {
    const now = Date.now();
    return Math.max(0, endTimeMs - now);
  });

  // Flag para disparar onFiveMinutesLeft solo una vez
  const fiveMinFiredRef = useRef(false);
  // Flag para el aviso final
  const endedFiredRef = useRef(false);

  useEffect(() => {
    // Reset refs cuando cambian las props
    fiveMinFiredRef.current = false;
    endedFiredRef.current = false;
    setRemainingMs(Math.max(0, endTimeMs - Date.now()));
  }, [startTimeMs, durationMinutes]);

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const remaining = Math.max(0, endTimeMs - now);
      setRemainingMs(remaining);

      // 5 minutos antes del fin — callback una sola vez
      if (!fiveMinFiredRef.current && remaining <= fiveMinMs && remaining > 0) {
        fiveMinFiredRef.current = true;
        onFiveMinutesLeft?.();
      }

      // Sesión terminada
      if (!endedFiredRef.current && remaining === 0) {
        endedFiredRef.current = true;
      }
    };

    tick(); // ejecución inmediata
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [endTimeMs, fiveMinMs, onFiveMinutesLeft]);

  const isEnding = remainingMs > 0 && remainingMs <= fiveMinMs;
  const isOver = remainingMs === 0;

  return (
    <div
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-mono font-bold transition-all ${
        isOver
          ? "bg-slate-100 dark:bg-slate-800 text-slate-400"
          : isEnding
            ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 animate-pulse"
            : "bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300"
      }`}
      title={
        isOver
          ? "Sesión finalizada"
          : isEnding
            ? `¡Quedan ${formatRemaining(remainingMs)}!`
            : `Tiempo restante: ${formatRemaining(remainingMs)}`
      }
    >
      {isEnding || isOver ? (
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
      ) : (
        <Clock className="h-3.5 w-3.5 shrink-0 text-teal-500" />
      )}
      <span>
        {isOver ? "00:00" : formatRemaining(remainingMs)}
      </span>
      {isEnding && !isOver && (
        <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
          — ¡5 min!
        </span>
      )}
    </div>
  );
}
