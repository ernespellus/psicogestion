/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { X, FileText, Download, AlertCircle, ShieldCheck } from "lucide-react";
import { Patient, LinkedContact } from "../../types";
import { localDB } from "../../utils/localDB";
import { generateReferralPdf } from "../../utils/referralReport";
import { deriveExportPassword, exportPasswordHint } from "../../utils/protectedExport";

interface ReferralReportModalProps {
  patient: Patient;
  contacts: LinkedContact[];
  onClose: () => void;
}

export default function ReferralReportModal({ patient, contacts, onClose }: ReferralReportModalProps) {
  // Filtrar solo contactos con consentimiento
  const consentedContacts = contacts.filter(c => c.consentForSharing?.granted);

  const [selectedContactId, setSelectedContactId] = useState<string>(
    consentedContacts[0]?.name ?? ""
  );
  const [reason, setReason] = useState("");
  const [currentTreatment, setCurrentTreatment] = useState(() => {
    // Pre-llenar con el motivo de consulta y objetivos del plan
    const parts: string[] = [];
    if (patient.customFields?.["Motivo de Consulta"]) {
      parts.push(`Motivo de consulta: ${patient.customFields["Motivo de Consulta"]}`);
    }
    const objectives = (patient.treatmentObjectives || [])
      .filter(o => o.status === "en_curso")
      .map(o => o.text);
    if (objectives.length > 0) {
      parts.push(`Objetivos en curso: ${objectives.join("; ")}`);
    }
    return parts.join("\n");
  });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const selectedContact = consentedContacts.find(c => c.name === selectedContactId) ?? null;

  const handleGenerate = () => {
    if (!selectedContact) {
      setError("Selecciona un profesional destinatario.");
      return;
    }
    if (!reason.trim()) {
      setError("Indica el motivo de la derivación.");
      return;
    }

    const evaluations = (patient.pastEvaluations || []).filter(e => e.status === "pasado");

    const result = generateReferralPdf({
      patient,
      recipient: selectedContact,
      reason: reason.trim(),
      currentTreatment: currentTreatment.trim(),
      evaluations,
      generatedBy: "Profesional sanitario",
    });

    if (!result) {
      setError(
        "No se pudo generar la contraseña del documento. Asegúrate de que el paciente tiene DNI y nombre completos."
      );
      return;
    }

    // Descargar el PDF
    const url = URL.createObjectURL(result.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = result.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    // Registrar en auditoría
    localDB.addReferralAuditEntry({
      patientId: patient.id,
      patientName: patient.name,
      recipientName: selectedContact.name,
      recipientRole: selectedContact.role,
      recipientEmail: selectedContact.email,
      recipientPhone: selectedContact.phone,
      reason: reason.trim(),
      consentDate: selectedContact.consentForSharing!.date,
      pdfFilename: result.filename,
      generatedBy: "Profesional sanitario",
    });

    setSuccess(true);
    setError(null);
  };

  if (success) {
    return (
      <div className="fixed inset-0 z-55 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm overflow-y-auto animate-fadeIn">
        <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-8 w-8 text-emerald-500 shrink-0" />
            <div>
              <h2 className="font-bold text-slate-800 dark:text-white text-lg">Derivación generada</h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                El PDF se ha descargado protegido con contraseña.
              </p>
            </div>
          </div>

          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 rounded-lg border border-emerald-200 dark:border-emerald-900/40 space-y-1.5">
            <p className="text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold">
              📋 Recordatorio de contraseña
            </p>
            <p className="text-[10.5px] text-emerald-700 dark:text-emerald-400 leading-relaxed">
              {exportPasswordHint()}
            </p>
          </div>

          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 space-y-1">
            <p>
              <strong>Destinatario:</strong> {selectedContact?.name}
              {selectedContact?.role ? ` (${selectedContact.role})` : ""}
            </p>
            <p>
              <strong>Paciente:</strong> {patient.name}
            </p>
            <p>
              <strong>Fecha:</strong> {new Date().toLocaleDateString("es-ES")}
            </p>
          </div>

          <button
            onClick={onClose}
            className="w-full py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-55 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm overflow-y-auto animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl max-w-lg w-full p-5 space-y-4">
        {/* Cabecera */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-teal-600" />
            <h2 className="font-bold text-slate-800 dark:text-white text-base">
              Generar Informe de Derivación
            </h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          Genera un PDF protegido con contraseña (ADR-7) con los datos clínicos del paciente
          necesarios para la derivación. El documento queda registrado con auditoría de a quién
          se envió y cuándo.
        </p>

        {/* Consentimiento */}
        {contacts.length === 0 && (
          <div className="flex items-start gap-2 p-3 bg-amber-50 dark:bg-amber-950/20 rounded-lg border border-amber-200 dark:border-amber-900/40">
            <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
            <p className="text-[11px] text-amber-800 dark:text-amber-300">
              No hay profesionales vinculados con consentimiento. Añade un profesional y registra
              su consentimiento antes de generar una derivación.
            </p>
          </div>
        )}

        {contacts.length > 0 && consentedContacts.length === 0 && (
          <div className="flex items-start gap-2 p-3 bg-amber-50 dark:bg-amber-950/20 rounded-lg border border-amber-200 dark:border-amber-900/40">
            <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
            <p className="text-[11px] text-amber-800 dark:text-amber-300">
              Ninguno de los profesionales vinculados tiene consentimiento de compartición.
              Edita el contacto y activa el consentimiento antes de generar la derivación.
            </p>
          </div>
        )}

        <div className="space-y-3">
          {/* Profesional destinatario */}
          <div>
            <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Profesional destinatario *
            </label>
            <select
              value={selectedContactId}
              onChange={e => setSelectedContactId(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-[11px]"
            >
              <option value="">Selecciona un profesional…</option>
              {consentedContacts.map(c => (
                <option key={c.name} value={c.name}>
                  {c.name}{c.role ? ` (${c.role})` : ""}
                  {!c.consentForSharing?.granted ? " ⚠ sin consentimiento" : ""}
                </option>
              ))}
            </select>
            {selectedContact?.consentForSharing?.granted && (
              <p className="mt-0.5 text-[9px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <ShieldCheck className="h-2.5 w-2.5" />
                Consentimiento registrado el{" "}
                {new Date(selectedContact.consentForSharing.date).toLocaleDateString("es-ES")}
              </p>
            )}
          </div>

          {/* Motivo de la derivación */}
          <div>
            <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Motivo de la derivación *
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="Describe brevemente el motivo de la derivación y qué se solicita al colega…"
              className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-[11px] resize-none"
            />
          </div>

          {/* Tratamiento actual */}
          <div>
            <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Tratamiento actual (opcional)
            </label>
            <textarea
              rows={4}
              value={currentTreatment}
              onChange={e => setCurrentTreatment(e.target.value)}
              placeholder="Describe el tratamiento psicológico en curso, objetivos activos, técnicas utilizadas…"
              className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-[11px] resize-none"
            />
          </div>

          {/* Evaluaciones que se incluirán */}
          {patient.pastEvaluations && patient.pastEvaluations.filter(e => e.status === "pasado").length > 0 && (
            <div className="p-2.5 bg-slate-50 dark:bg-slate-950/40 rounded border border-slate-100 dark:border-slate-800">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Evaluaciones que se incluirán
              </span>
              <ul className="space-y-0.5">
                {patient.pastEvaluations
                  .filter(e => e.status === "pasado")
                  .map(ev => (
                    <li key={ev.id} className="text-[10.5px] text-slate-600 dark:text-slate-400">
                      • {ev.tests} — {ev.date}
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {/* Info de contraseña */}
          <div className="p-2.5 bg-blue-50 dark:bg-blue-950/20 rounded border border-blue-100 dark:border-blue-900/40">
            <p className="text-[10px] text-blue-700 dark:text-blue-300">
              <strong>Contraseña del PDF:</strong> Los 3 últimos dígitos del DNI seguidos
              de las iniciales del paciente en mayúsculas. Ej.: DNI …019A, paciente{" "}
              {patient.name || "Juan García López"} →{" "}
              <code className="bg-blue-100 dark:bg-blue-900/40 px-1 rounded font-mono">
                {deriveExportPassword(patient.dni, patient.name) || "???SMR"}
              </code>
            </p>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-start gap-2 p-3 bg-red-50 dark:bg-red-950/20 rounded-lg border border-red-200 dark:border-red-900/40">
            <AlertCircle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
            <p className="text-[11px] text-red-700 dark:text-red-300">{error}</p>
          </div>
        )}

        {/* Acciones */}
        <div className="flex gap-2 justify-end pt-1">
          <button
            onClick={onClose}
            className="px-4 py-2 text-[11px] text-slate-500 hover:text-slate-700 dark:text-slate-400 font-medium cursor-pointer"
          >
            Cancelar
          </button>
          <button
            onClick={handleGenerate}
            disabled={!selectedContact?.consentForSharing?.granted || !reason.trim()}
            className="flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-[11px] font-semibold cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Generar y descargar PDF
          </button>
        </div>
      </div>
    </div>
  );
}
