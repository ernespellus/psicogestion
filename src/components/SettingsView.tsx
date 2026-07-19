/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from "react";
import ImportPatientsManager from "./ImportPatientsManager";
import QuarterlyPackageManager from "./QuarterlyPackageManager";
import IcalFeedSettings from "./IcalFeedSettings";
import RgpdPanelManager from "./RgpdPanelManager";
import DataPortabilityPanel from "./DataPortabilityPanel";
import PracticeAnalytics from "./PracticeAnalytics";

type SettingsTab = "import" | "quarterly" | "calendar" | "rgpd" | "portability" | "analytics";

export default function SettingsView() {
  const [tab, setTab] = useState<SettingsTab>("import");

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-gray-200 px-6 py-4 dark:border-gray-700">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Ajustes</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Herramientas de administración y configuración.
        </p>
      </div>

      {/* Sub-tabs */}
      <div className="flex gap-1 border-b border-gray-200 bg-white px-6 pt-4 dark:border-gray-700 dark:bg-gray-900">
        {([
          { id: "import", label: "Importar pacientes", icon: "📥" },
          { id: "quarterly", label: "Paquete trimestral", icon: "📦" },
          { id: "calendar", label: "Feed iCal", icon: "📅" },
          { id: "rgpd", label: "RGPD", icon: "🛡️" },
          { id: "portability", label: "Portabilidad", icon: "📤" },
          { id: "analytics", label: "Mi Práctica", icon: "📊" },
        ] as { id: SettingsTab; label: string; icon: string }[]).map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 border-b-2 px-4 pb-3 text-sm font-medium transition-colors ${
              tab === t.id
                ? "border-teal-600 text-teal-600"
                : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
            }`}
          >
            <span>{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {tab === "import" && <ImportPatientsManager />}
        {tab === "quarterly" && <QuarterlyPackageManager />}
        {tab === "calendar" && (
          <div className="p-6">
            <IcalFeedSettings />
          </div>
        )}
        {tab === "rgpd" && <RgpdPanelManager />}
        {tab === "portability" && <DataPortabilityPanel />}
        {tab === "analytics" && <PracticeAnalytics />}
      </div>
    </div>
  );
}
