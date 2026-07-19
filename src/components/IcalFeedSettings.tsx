/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * IcalFeedSettings — Configuración del feed iCal (PSI-52).
 *
 * Permite al profesional:
 * - Ver la URL del feed iCal (si ya hay un secret configurado).
 * - Generar un nuevo secret (invalida el feed anterior).
 * - Copiar la URL al portapapeles.
 */

import { useState, useCallback } from "react";
import { Copy, RefreshCw, Check } from "lucide-react";
import { localDB } from "../utils/localDB";

interface Props {
  /** URL base del backend (para construir la URL completa del feed). */
  backendUrl?: string;
}

function generateSecret(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, b => b.toString(16).padStart(2, "0")).join("");
}

export default function IcalFeedSettings({ backendUrl }: Props) {
  const [settings, setSettings] = useState(() => localDB.getSettings());
  const [copied, setCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState("");

  const baseUrl = backendUrl ?? (typeof window !== "undefined" ? window.location.origin : "");
  const feedUrl = settings.calendarSecret
    ? `${baseUrl}/api/ics/${settings.calendarSecret}`
    : null;

  const handleGenerate = useCallback(() => {
    if (!confirm("¿Generar un nuevo feed? La URL anterior dejará de funcionar.")) return;
    setRegenerating(true);
    setError("");
    const newSecret = generateSecret();
    const updated = { ...settings, calendarSecret: newSecret };
    localDB.saveSettings(updated);
    setSettings(updated);
    setRegenerating(false);
  }, [settings]);

  const handleCopy = useCallback(async () => {
    if (!feedUrl) return;
    try {
      await navigator.clipboard.writeText(feedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("No se pudo copiar al portapapeles.");
    }
  }, [feedUrl]);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-bold text-gray-700 dark:text-gray-200">
          📅 Feed iCal de la agenda
        </h3>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          Suscríbete desde Google Calendar, Apple Calendar u Outlook para ver tus citas
          sin abrir la app. El feed no incluye nombres de pacientes — solo hora y fecha.
        </p>
      </div>

      {feedUrl ? (
        <div className="space-y-3">
          {/* URL del feed */}
          <div className="flex items-center gap-2 rounded-lg border border-gray-200
            bg-gray-50 px-3 py-2 dark:border-gray-700 dark:bg-gray-800">
            <code className="min-w-0 flex-1 truncate text-xs text-gray-600 dark:text-gray-300">
              {feedUrl}
            </code>
            <button
              onClick={handleCopy}
              title="Copiar URL"
              className="shrink-0 rounded p-1.5 text-gray-400 transition hover:bg-gray-200
                hover:text-gray-600 dark:hover:bg-gray-700 dark:hover:text-gray-200"
            >
              {copied ? <Check size={14} className="text-green-500" /> : <Copy size={14} />}
            </button>
          </div>

          {copied && (
            <p className="text-xs text-green-600 dark:text-green-400">✅ URL copiada al portapapeles</p>
          )}

          {/* Instrucciones de suscripción */}
          <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs
            text-blue-700 dark:border-blue-900 dark:bg-blue-900/20 dark:text-blue-300">
            <p className="mb-1 font-medium">Cómo suscribirte:</p>
            <ol className="ml-4 list-inside list-decimal space-y-0.5">
              <li>Copia la URL del feed (botón 📋)</li>
              <li>En tu calendario:</li>
              <ul className="ml-4 list-disc">
                <li><strong>Google Calendar:</strong> Otros calendarios → Añadir por URL → Pega la URL</li>
                <li><strong>Apple Calendar:</strong> Archivo → Nuevo calendario con suscripción → Pega la URL</li>
                <li><strong>Outlook:</strong> Calendario → Agregar calendario → Suscribirse desde web → Pega la URL</li>
              </ul>
              <li>Las citas aparecerán automáticamente</li>
            </ol>
          </div>

          {/* Acciones */}
          <div className="flex gap-2">
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1.5
                text-xs font-medium text-gray-700 transition hover:bg-gray-100
                dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              <Copy size={12} /> Copiar URL
            </button>
            <button
              onClick={handleGenerate}
              disabled={regenerating}
              className="flex items-center gap-1.5 rounded-lg border border-amber-200 px-3 py-1.5
                text-xs font-medium text-amber-700 transition hover:bg-amber-50
                dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-900/20"
            >
              <RefreshCw size={12} className={regenerating ? "animate-spin" : ""} />
              Regenerar secret
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Aún no tienes un feed configurado. Géneralo para poder suscribirte desde tu calendario.
          </p>
          <button
            onClick={handleGenerate}
            className="flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm
              font-medium text-white transition hover:bg-teal-700"
          >
            <RefreshCw size={14} /> Generar feed iCal
          </button>
        </div>
      )}

      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
