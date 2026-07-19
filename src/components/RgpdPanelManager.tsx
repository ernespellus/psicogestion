/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * RgpdPanelManager — Panel RGPD operativo (PSI-55).
 *
 * Incluye:
 * - RAT (Registro de Actividades de Tratamiento) exportable a PDF
 * - Registro de brechas de seguridad (art. 33) con recordatorio de plazo 72h
 * - Acceso rápido a las funciones existentes (retención, anonimización, export)
 *
 * Los documentos generados son administrativos, sin datos de pacientes.
 */

import { useState, useCallback } from "react";
import { jsPDF } from "jspdf";
import { localDB } from "../utils/localDB";

/** Actividad de tratamiento registrada en el RAT. */
interface TreatmentActivity {
  id: string;
  name: string;
  purpose: string;
  legalBasis: string;
  categories: string[];
  recipients: string;
  retention: string;
  notes: string;
}

/** Brecha de seguridad registrada. */
interface SecurityBreach {
  id: string;
  date: string;
  description: string;
  dataAffected: string;
  measures: string;
  notifiedAepd: boolean;
  notifiedAepdDate?: string;
  resolution: string;
}

/** Actividades precargadas del RAT basadas en los tratamientos reales de la app. */
const PRELOADED_ACTIVITIES: TreatmentActivity[] = [
  {
    id: "patients",
    name: "Gestión de pacientes",
    purpose: "Gestión de la relación clínico-paciente, agenda y planificación de sesiones.",
    legalBasis: "Art. 6.1.b) RGPD: ejecución de un contrato. Art. 9.2.h): fins de medicina preventiva y tratamiento.",
    categories: ["Datos de identificación", "Datos de contacto", "Datos de salud (motivo de consulta, diagnósticos, evaluaciones)"],
    recipients: "No se comparten con terceros, salvo obligación legal.",
    retention: "Mientras exista relación terapéutica + período de custodia clínica (mínimo 5 años, Ley 41/2002).",
    notes: "Acceso restringido al profesional titular de la consulta.",
  },
  {
    id: "invoices",
    name: "Facturación y contabilidad",
    purpose: "Emisión de facturas conforme a la normativa fiscal española.",
    legalBasis: "Art. 6.1.c) RGPD: cumplimiento de obligación legal (LIVA, Reglamento de Facturación).",
    categories: ["Datos de facturación (nombre, NIF, dirección)"],
    recipients: "Administración tributaria (AEAT), gestoría.",
    retention: "6 años conforme al art. 66.e) LIS.",
    notes: "Las facturas no contienen datos de salud.",
  },
  {
    id: "notifications",
    name: "Notificaciones al paciente",
    purpose: "Envío de recordatorios de cita y avisos al paciente por email o WhatsApp.",
    legalBasis: "Art. 6.1.a) RGPD: consentimiento explícito del interesado.",
    categories: ["Datos de contacto (email, teléfono)"],
    recipients: "Proveedor de email (Resend), proveedor de WhatsApp (Twilio) — ambos con encargados de tratamiento.",
    retention: "Hasta la revocación del consentimiento o fin de la relación terapéutica.",
    notes: "Requiere consentimiento explícito. Si no hay consentimiento, no se envía nada.",
  },
  {
    id: "ai",
    name: "Procesamiento con IA (asistido por Gemini)",
    purpose: "Generación de informes clínicos y sugerencias de apoyo a la decisión clínica.",
    legalBasis: "Art. 6.1.a) RGPD: consentimiento explícito del paciente. Art. 22: el paciente tiene derecho a no ser objeto de decisiones automatizadas.",
    categories: ["Datos de salud estructurados (diagnósticos CIE-11, evaluaciones psicométricas, evolución)"],
    recipients: "Google Gemini (procesador, con acuerdo de encargado de tratamiento).",
    retention: "Los datos enviados a la IA no se almacenan de forma persistente por el proveedor.",
    notes: "Sin consentimiento de IA no se envían datos a Gemini. Solo se usa el modo local con plantillas.",
  },
  {
    id: "portal",
    name: "Portal del paciente",
    purpose: "Confirmación y gestión de citas por el paciente a través de un enlace tokenizado.",
    legalBasis: "Art. 6.1.a) RGPD: consentimiento explícito.",
    categories: ["Datos de contacto (email, teléfono)"],
    recipients: "Ninguno — el portal solo muestra los datos de la cita correspondiente.",
    retention: "Token con caducidad máxima de 48 horas.",
    notes: "El portal no almacena datos del paciente. El token es de un solo uso o corta duración.",
  },
];

function buildRatPdf(
  activities: TreatmentActivity[],
  professionalName: string,
  collegiateNumber: string,
  clinicName: string,
): Blob {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  // Title
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("REGISTRO DE ACTIVIDADES DE TRATAMIENTO", 105, 20, { align: "center" });
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`(Art. 30 RGPD) — ${clinicName || "Consulta psicológica"}`, 105, 28, { align: "center" });

  // Meta
  doc.setFontSize(9);
  doc.text(`Profesional: ${professionalName || "—"}`, 20, 40);
  doc.text(`Nº Colegiado: ${collegiateNumber || "—"}`, 20, 46);
  doc.text(`Fecha de elaboración: ${new Date().toLocaleDateString("es-ES")}`, 20, 52);
  doc.text(`Última revisión: ${new Date().toLocaleDateString("es-ES")}`, 20, 58);

  let y = 70;

  for (const activity of activities) {
    if (y > 250) {
      doc.addPage();
      y = 20;
    }

    // Activity header
    doc.setFillColor(240, 240, 240);
    doc.rect(20, y, 170, 7, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(activity.name, 22, y + 5.5);
    y += 10;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);

    const fields: [string, string][] = [
      ["Finalidad", activity.purpose],
      ["Base jurídica", activity.legalBasis],
      ["Categorías de datos", activity.categories.join("; ")],
      ["Destinatarios", activity.recipients],
      ["Plazo de conservación", activity.retention],
      ["Notas", activity.notes],
    ];

    for (const [label, value] of fields) {
      doc.setFont("helvetica", "bold");
      doc.text(`${label}:`, 22, y);
      doc.setFont("helvetica", "normal");
      const lines = doc.splitTextToSize(value, 140);
      doc.text(lines, 50, y);
      y += lines.length * 4 + 2;
    }

    y += 6;
  }

  // Footer
  doc.setFontSize(7);
  doc.setTextColor(128);
  doc.text(
    "Documento elaborado conforme al art. 30 del Reglamento General de Protección de Datos (UE) 2016/679.",
    105,
    287,
    { align: "center" },
  );

  return doc.output("blob");
}

export default function RgpdPanelManager() {
  const settings = localDB.getSettings();
  const [professionalName, setProfessionalName] = useState(
    settings.clinicName || "",
  );
  const [collegiateNumber, setCollegiateNumber] = useState(
    settings.collegiateNumber || "",
  );
  const [clinicName, setClinicName] = useState(settings.clinicName || "");
  const [activities] = useState<TreatmentActivity[]>(PRELOADED_ACTIVITIES);

  // Breaches
  const [breaches, setBreaches] = useState<SecurityBreach[]>([]);
  const [newBreach, setNewBreach] = useState<Partial<SecurityBreach>>({
    notifiedAepd: false,
  });
  const [showBreachForm, setShowBreachForm] = useState(false);

  const handleSaveProfessional = () => {
    const s = localDB.getSettings();
    localDB.saveSettings({
      ...s,
      clinicName,
      collegiateNumber,
    });
  };

  const handleExportRat = useCallback(() => {
    const pdfBlob = buildRatPdf(activities, professionalName, collegiateNumber, clinicName);
    const url = URL.createObjectURL(pdfBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `RAT_RGPD_${new Date().toISOString().split("T")[0]}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }, [activities, professionalName, collegiateNumber, clinicName]);

  const handleAddBreach = () => {
    if (!newBreach.description || !newBreach.date) return;
    setBreaches(prev => [
      ...prev,
      { ...newBreach, id: crypto.randomUUID() } as SecurityBreach,
    ]);
    setNewBreach({ notifiedAepd: false });
    setShowBreachForm(false);
  };

  const handleDeleteBreach = (id: string) => {
    setBreaches(prev => prev.filter(b => b.id !== id));
  };

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <h2 className="mb-1 text-base font-semibold text-gray-800 dark:text-white">
          Datos del responsable del tratamiento
        </h2>
        <p className="mb-4 text-xs text-gray-500">
          Necesarios para el RAT. Se guardan en tus ajustes de la app.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              Nombre del profesional
            </label>
            <input
              value={professionalName}
              onChange={e => setProfessionalName(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm
                focus:border-teal-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              Nombre de la consulta
            </label>
            <input
              value={clinicName}
              onChange={e => setClinicName(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm
                focus:border-teal-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              Nº de colegiado/a
            </label>
            <input
              value={collegiateNumber}
              onChange={e => setCollegiateNumber(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm
                focus:border-teal-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800"
            />
          </div>
        </div>
        <button
          onClick={handleSaveProfessional}
          className="mt-4 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white
            transition hover:bg-teal-700"
        >
          Guardar datos
        </button>
      </div>

      {/* RAT */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <h2 className="mb-1 text-base font-semibold text-gray-800 dark:text-white">
          Registro de Actividades de Tratamiento (RAT)
        </h2>
        <p className="mb-4 text-xs text-gray-500">
          Art. 30 RGPD. Las actividades se generan automáticamente según los tratamientos
          de la app. Revísalos y completa los datos del responsable antes de exportar.
        </p>

        <div className="mb-4 space-y-2">
          {activities.map(a => (
            <div key={a.id} className="rounded-lg border border-gray-100 px-4 py-2 dark:border-gray-800">
              <div className="text-sm font-medium text-gray-700 dark:text-gray-200">{a.name}</div>
              <div className="mt-0.5 text-xs text-gray-400">{a.purpose}</div>
            </div>
          ))}
        </div>

        <button
          onClick={handleExportRat}
          className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm
            font-medium text-white transition hover:bg-indigo-700"
        >
          📄 Exportar RAT a PDF
        </button>
      </div>

      {/* Breaches */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-800 dark:text-white">
              Registro de brechas de seguridad
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              Art. 33 RGPD. Esperablemente esté vacío — su existencia es la obligación.
              Si ocurre una brecha, regístrala aquí y recuerda:{' '}
              <strong>la AEAT tiene 72 horas para notificar</strong> desde que se tiene
              conocimiento.
            </p>
          </div>
          <button
            onClick={() => setShowBreachForm(v => !v)}
            className="shrink-0 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs
              font-medium text-red-600 transition hover:bg-red-100
              dark:border-red-900 dark:bg-red-950/20 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            + Registrar brecha
          </button>
        </div>

        {showBreachForm && (
          <div className="mt-4 space-y-3 rounded-lg border border-red-200 bg-red-50 p-4
            dark:border-red-900 dark:bg-red-950/20">
            <p className="text-xs font-bold text-red-600 dark:text-red-400">
              ⚠️ Si la brecha afecta a datos de salud, contacta con la AEPD en 72 horas.
            </p>
            {[
              { key: "date", label: "Fecha de detección", type: "date" },
              { key: "description", label: "Descripción", type: "text" },
              { key: "dataAffected", label: "Datos afectados", type: "text" },
              { key: "measures", label: "Medidas adoptadas", type: "text" },
              { key: "resolution", label: "Resolución", type: "text" },
            ].map(({ key, label, type }) => (
              <div key={key}>
                <label className="mb-1 block text-xs font-medium text-gray-600">{label}</label>
                <input
                  type={type}
                  value={(newBreach as any)[key] || ""}
                  onChange={e => setNewBreach(prev => ({ ...prev, [key]: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm
                    focus:border-teal-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800"
                />
              </div>
            ))}
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="notifiedAepd"
                checked={newBreach.notifiedAepd}
                onChange={e => setNewBreach(prev => ({ ...prev, notifiedAepd: e.target.checked }))}
                className="rounded border-gray-300"
              />
              <label htmlFor="notifiedAepd" className="text-sm text-gray-700 dark:text-gray-300">
                Notificada a la AEPD
              </label>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleAddBreach}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white
                  transition hover:bg-red-700"
              >
                Registrar
              </button>
              <button
                onClick={() => setShowBreachForm(false)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm
                  text-gray-600 transition hover:bg-gray-100
                  dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {breaches.length === 0 && !showBreachForm && (
          <div className="mt-4 text-center text-sm text-gray-400 dark:text-gray-500">
            No hay brechas registradas. Así debe continuar. ✅
          </div>
        )}

        {breaches.length > 0 && (
          <div className="mt-4 space-y-2">
            {breaches.map(b => (
              <div key={b.id} className="flex items-start justify-between rounded-lg border border-gray-100 px-4 py-3 dark:border-gray-800">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                      {b.date}
                    </span>
                    {b.notifiedAepd && (
                      <span className="rounded bg-red-100 px-2 py-0.5 text-xs text-red-600 dark:bg-red-950/40 dark:text-red-400">
                        Notificada AEPD
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-gray-500">{b.description}</p>
                  <p className="mt-0.5 text-xs text-gray-400">Afecta: {b.dataAffected}</p>
                </div>
                <button
                  onClick={() => handleDeleteBreach(b.id)}
                  className="ml-3 text-xs text-gray-400 hover:text-red-500"
                >
                  Eliminar
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
