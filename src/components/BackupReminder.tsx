/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * BackupReminder — Banner de recordatorio de backup (PSI-53).
 *
 * Muestra un aviso si han pasado más de N días (configurable, default 7)
 * desde el último backup local cifrado. Se integra en el Dashboard.
 */

import { useMemo, useCallback, useState } from "react";
import { Download, X, Check } from "lucide-react";
import { localDB } from "../utils/localDB";

const DEFAULT_REMINDER_DAYS = 7;

interface Props {
  /** Callback para abrir el modal de backup. */
  onOpenBackup: () => void;
}

export default function BackupReminder({ onOpenBackup }: Props) {
  const settings = useMemo(() => localDB.getSettings(), []);
  const reminderDays = settings.backupReminderDays ?? DEFAULT_REMINDER_DAYS;
  const lastBackupAt = settings.lastBackupAt;

  const daysSinceBackup = useMemo(() => {
    if (!lastBackupAt) return null;
    const last = new Date(lastBackupAt).getTime();
    const now = Date.now();
    return Math.floor((now - last) / (1000 * 60 * 60 * 24));
  }, [lastBackupAt]);

  // Mostrar si: nunca se hizo backup, o pasaron más de N días
  const showReminder = daysSinceBackup === null || daysSinceBackup > reminderDays;

  if (!showReminder) return null;

  const handleDismiss = useCallback(() => {
    // No mostrar durante 24 horas (近似 - cookie-style en localStorage)
    sessionStorage.setItem("backupReminderDismissed", String(Date.now()));
  }, []);

  const dismissedRecently = useMemo(() => {
    const dismissed = sessionStorage.getItem("backupReminderDismissed");
    if (!dismissed) return false;
    const elapsed = Date.now() - parseInt(dismissed);
    return elapsed < 24 * 60 * 60 * 1000; // 24h
  }, []);

  if (dismissedRecently) return null;

  return (
    <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-gradient-to-r
      from-amber-50 to-orange-50 px-4 py-3 dark:border-amber-800 dark:from-amber-950/30
      dark:to-orange-950/20">
      <div className="shrink-0 rounded-full bg-amber-100 p-2 dark:bg-amber-900/50">
        <Download className="h-4 w-4 text-amber-600 dark:text-amber-400" />
      </div>
      <div className="flex-1">
        <p className="text-sm font-bold text-amber-800 dark:text-amber-200">
          {lastBackupAt
            ? `Hace ${daysSinceBackup} día${daysSinceBackup !== 1 ? "s" : ""} sin hacer backup`
            : "Nunca has hecho una copia de seguridad"}
        </p>
        <p className="mt-0.5 text-xs text-amber-600 dark:text-amber-400">
          Recupera el control de tus datos: haz una copia de seguridad cifrada.
          Recomendado cada {reminderDays} días.
        </p>
      </div>
      <div className="flex shrink-0 gap-1.5">
        <button
          onClick={onOpenBackup}
          className="flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs
            font-medium text-white transition hover:bg-amber-700"
        >
          <Download size={12} /> Hacer backup
        </button>
        <button
          onClick={handleDismiss}
          title="Recordar más tarde"
          className="flex items-center gap-1 rounded-lg border border-amber-300 px-2 py-1.5
            text-xs text-amber-600 transition hover:bg-amber-100
            dark:border-amber-700 dark:text-amber-400 dark:hover:bg-amber-900/30"
        >
          <X size={12} />
        </button>
      </div>
    </div>
  );
}

/** Marca la fecha actual como último backup en settings. */
export function markBackupDone(): void {
  const settings = localDB.getSettings();
  localDB.saveSettings({ ...settings, lastBackupAt: new Date().toISOString() });
}
