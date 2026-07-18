import React from "react";
import { User, Phone, ShieldCheck } from "lucide-react";
import { Patient, LinkedContact, RISK_FLAGS } from "../../types";
import { MotivoConsultaTriage } from "../../features/evaluaciones";
import { TriageResult } from "../../types";
import { localDB } from "../../utils/localDB";

interface ProfileCardProps {
  patient: Patient;
  isEditingPatient: boolean;
  editName: string;
  editDni: string;
  editDob: string;
  editPhone: string;
  editEmail: string;
  editAdherence: "Alta" | "Media" | "Baja";
  editAdherenceManual: boolean;
  editMotivo: string;
  editEmergency: LinkedContact;
  editGuardian: LinkedContact;
  onSetEditing: (v: boolean) => void;
  onEditName: (v: string) => void;
  onEditDni: (v: string) => void;
  onEditDob: (v: string) => void;
  onEditPhone: (v: string) => void;
  onEditEmail: (v: string) => void;
  onEditAdherence: (v: "Alta" | "Media" | "Baja") => void;
  onEditAdherenceManual: (v: boolean) => void;
  onEditMotivo: (v: string) => void;
  onEditEmergency: (v: LinkedContact) => void;
  onEditGuardian: (v: LinkedContact) => void;
  onSave: () => void;
  looksLikeDNI: (dni: string) => boolean;
  isValidDNI: (dni: string) => boolean;
  findDuplicateByDNI: (dni: string, patients: Patient[], excludeId: string) => Patient | undefined;
  onPatientUpdated: (p: Patient) => void;
  getAge: (dob: string) => number | null;
  onOpenFlow: (flowId: string, triage: TriageResult) => void;
  handleToggleRiskFlag: (flag: string) => void;
}

export default function ProfileCard({
  patient,
  isEditingPatient,
  editName,
  editDni,
  editDob,
  editPhone,
  editEmail,
  editAdherence,
  editAdherenceManual,
  editMotivo,
  editEmergency,
  editGuardian,
  onSetEditing,
  onEditName,
  onEditDni,
  onEditDob,
  onEditPhone,
  onEditEmail,
  onEditAdherence,
  onEditAdherenceManual,
  onEditMotivo,
  onEditEmergency,
  onEditGuardian,
  onSave,
  looksLikeDNI,
  isValidDNI,
  findDuplicateByDNI,
  onPatientUpdated,
  getAge,
  onOpenFlow,
  handleToggleRiskFlag,
}: ProfileCardProps) {
  const handleConsentToggle = (field: "treatmentConsent" | "notificationConsent" | "aiProcessingConsent") => {
    const granted = !patient[field as keyof Patient];
    const updated = { ...patient, [field]: granted, [`${field}Date`]: granted ? new Date().toISOString() : undefined } as Patient;
    localDB.savePatient(updated);
    onPatientUpdated(updated);
  };

  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3">
      <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800/60">
        <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5 font-display">
          <User className="h-4 w-4 text-teal-600" />
          Ficha de Filiación
        </h3>

        {!isEditingPatient ? (
          <button
            onClick={() => onSetEditing(true)}
            className="text-[10px] text-teal-600 hover:text-teal-700 dark:text-teal-400 font-bold hover:underline cursor-pointer"
          >
            Editar Ficha
          </button>
        ) : (
          <div className="flex gap-1.5">
            <button
              onClick={() => onSetEditing(false)}
              className="text-[10px] text-slate-400 font-bold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              onClick={onSave}
              className="text-[10px] text-teal-600 font-bold font-sans cursor-pointer"
            >
              Guardar
            </button>
          </div>
        )}
      </div>

      {!isEditingPatient ? (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-slate-50/50 dark:bg-slate-950/20 p-2 rounded border border-slate-100 dark:border-slate-850">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">DNI / Documento</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                {patient.dni || <span className="text-slate-400 italic font-sans text-[10px]">No asignado</span>}
              </span>
            </div>

            <div className="bg-slate-50/50 dark:bg-slate-950/20 p-2 rounded border border-slate-100 dark:border-slate-850">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">F. Nacimiento</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                {patient.dateOfBirth ? new Date(patient.dateOfBirth).toLocaleDateString("es-ES") : "No asignado"}
              </span>
            </div>
          </div>

          <div className="bg-slate-50/50 dark:bg-slate-950/20 p-2.5 rounded border border-slate-100 dark:border-slate-850 space-y-1">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Nivel de Adherencia</span>
            <span className="font-bold text-slate-800 dark:text-slate-200">
              {patient.adherence || "Alta"}
            </span>
            <span className="text-[9px] text-slate-400 italic block">
              {patient.adherenceManual ? "Fijada manualmente" : "Calculada automáticamente según asistencia"}
            </span>
          </div>

          <div className="bg-slate-50/50 dark:bg-slate-950/20 p-2.5 rounded border border-slate-100 dark:border-slate-850 space-y-1">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Motivo de Consulta</span>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed text-[11px] whitespace-pre-wrap">
              {patient.customFields?.["Motivo de Consulta"] || <span className="text-slate-400 italic">Sin registrar</span>}
            </p>
          </div>

          <MotivoConsultaTriage
            patient={patient}
            onOpenFlow={onOpenFlow}
          />

          <div className="border-t border-slate-100 dark:border-slate-800/65 pt-2.5 space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-400">Contacto Teléfono:</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">{patient.phone || "Sin teléfono"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Correo Electrónico:</span>
              <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[150px]">{patient.email || "Sin email"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Género Registrado:</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">{patient.gender}</span>
            </div>
          </div>

          {/* Consentimientos */}
          <div className="border-t border-slate-100 dark:border-slate-800/65 pt-2.5 space-y-1.5">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Consentimientos</span>
            <button
              type="button"
              onClick={() => handleConsentToggle("treatmentConsent")}
              className={`w-full flex items-center justify-between px-2 py-1 rounded text-[10px] font-semibold cursor-pointer transition-colors ${
                patient.treatmentConsent
                  ? "bg-emerald-50 dark:bg-emerald-950/25 text-emerald-700 dark:text-emerald-400"
                  : "bg-red-50 dark:bg-red-950/25 text-red-700 dark:text-red-400"
              }`}
            >
              <span>Consentimiento de tratamiento</span>
              <span>{patient.treatmentConsent ? "Otorgado" : "Falta"}</span>
            </button>
            <button
              type="button"
              onClick={() => handleConsentToggle("notificationConsent")}
              className={`w-full flex items-center justify-between px-2 py-1 rounded text-[10px] font-semibold cursor-pointer transition-colors ${
                patient.notificationConsent
                  ? "bg-emerald-50 dark:bg-emerald-950/25 text-emerald-700 dark:text-emerald-400"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-500"
              }`}
            >
              <span>Notificaciones (email/WhatsApp)</span>
              <span>{patient.notificationConsent ? "Otorgado" : "Sin consentimiento"}</span>
            </button>
            <button
              type="button"
              onClick={() => handleConsentToggle("aiProcessingConsent")}
              className={`w-full flex items-center justify-between px-2 py-1 rounded text-[10px] font-semibold cursor-pointer transition-colors ${
                patient.aiProcessingConsent
                  ? "bg-emerald-50 dark:bg-emerald-950/25 text-emerald-700 dark:text-emerald-400"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-500"
              }`}
            >
              <span>Procesamiento con IA (Gemini)</span>
              <span>{patient.aiProcessingConsent ? "Otorgado" : "Sin consentimiento"}</span>
            </button>
          </div>

          {/* Contacto de emergencia y tutor legal */}
          <div className="border-t border-slate-100 dark:border-slate-800/65 pt-2.5 space-y-1.5">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Contactos vinculados</span>
            <div className="flex items-start gap-1.5 text-[10.5px]">
              <Phone className="h-3 w-3 text-slate-400 mt-0.5 shrink-0" />
              <div>
                <span className="text-slate-400 block text-[9px] uppercase font-bold">Contacto de emergencia</span>
                {patient.emergencyContact?.name ? (
                  <span className="text-slate-700 dark:text-slate-300 font-medium">
                    {patient.emergencyContact.name}
                    {patient.emergencyContact.relationship && ` (${patient.emergencyContact.relationship})`}
                    {patient.emergencyContact.phone && ` · ${patient.emergencyContact.phone}`}
                  </span>
                ) : (
                  <span className="text-slate-400 italic">No registrado</span>
                )}
              </div>
            </div>
            <div className="flex items-start gap-1.5 text-[10.5px]">
              <ShieldCheck className="h-3 w-3 text-slate-400 mt-0.5 shrink-0" />
              <div>
                <span className="text-slate-400 block text-[9px] uppercase font-bold">Tutor legal (menores)</span>
                {patient.legalGuardian?.name ? (
                  <span className="text-slate-700 dark:text-slate-300 font-medium">
                    {patient.legalGuardian.name}
                    {patient.legalGuardian.relationship && ` (${patient.legalGuardian.relationship})`}
                    {patient.legalGuardian.phone && ` · ${patient.legalGuardian.phone}`}
                  </span>
                ) : (
                  <span className="text-slate-400 italic">No registrado</span>
                )}
              </div>
            </div>
          </div>

          {/* Alertas de riesgo clínico */}
          <div className="border-t border-slate-100 dark:border-slate-800/65 pt-2.5 space-y-1.5">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Alertas de riesgo</span>
            <div className="flex flex-wrap gap-1.5">
              {RISK_FLAGS.map(flag => {
                const active = (patient.riskFlags || []).includes(flag);
                return (
                  <button
                    key={flag}
                    type="button"
                    onClick={() => handleToggleRiskFlag(flag)}
                    className={`px-2 py-1 rounded text-[9px] font-bold uppercase tracking-wide border cursor-pointer transition-colors ${
                      active
                        ? "bg-red-600 text-white border-red-700"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-400 border-slate-200 dark:border-slate-800 hover:border-red-300"
                    }`}
                  >
                    {flag}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5 text-xs">
          <div>
            <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Nombre Completo</label>
            <input
              type="text"
              value={editName}
              onChange={(e) => onEditName(e.target.value)}
              className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">DNI</label>
              <input
                type="text"
                value={editDni}
                onChange={(e) => onEditDni(e.target.value)}
                className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                placeholder="Ej: 12345678A"
              />
              {editDni && looksLikeDNI(editDni) && !isValidDNI(editDni) && (
                <p className="text-[8.5px] text-amber-600 dark:text-amber-400 mt-0.5 font-semibold">
                  ⚠ Letra de control no válida
                </p>
              )}
              {editDni && findDuplicateByDNI(editDni, localDB.getPatients(), patient.id) && (
                <p className="text-[8.5px] text-red-600 dark:text-red-400 mt-0.5 font-semibold">
                  ⚠ Otro expediente ya usa este documento
                </p>
              )}
            </div>

            <div>
              <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">F. Nacimiento</label>
              <input
                type="date"
                value={editDob}
                onChange={(e) => onEditDob(e.target.value)}
                className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-0.5">
              <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Nivel de Adherencia</label>
              <label className="flex items-center gap-1 text-[9px] text-slate-500 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editAdherenceManual}
                  onChange={(e) => onEditAdherenceManual(e.target.checked)}
                  className="h-3 w-3 rounded"
                />
                Fijar manualmente
              </label>
            </div>
            <select
              value={editAdherence}
              disabled={!editAdherenceManual}
              onChange={(e) => onEditAdherence(e.target.value as "Alta" | "Media" | "Baja")}
              className="w-full px-1.5 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <option value="Alta">Alta</option>
              <option value="Media">Media</option>
              <option value="Baja">Baja</option>
            </select>
            {!editAdherenceManual && (
              <p className="text-[8.5px] text-slate-400 italic mt-0.5">Se recalcula automáticamente según la asistencia registrada en la Agenda.</p>
            )}
          </div>

          <div>
            <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Motivo de Consulta</label>
            <textarea
              rows={3}
              value={editMotivo}
              onChange={(e) => onEditMotivo(e.target.value)}
              className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-sans"
              placeholder="Registra el motivo o problemática del paciente..."
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Teléfono</label>
              <input
                type="text"
                value={editPhone}
                onChange={(e) => onEditPhone(e.target.value)}
                className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Email</label>
              <input
                type="text"
                value={editEmail}
                onChange={(e) => onEditEmail(e.target.value)}
                className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Contacto de emergencia */}
          <div className="border-t border-slate-100 dark:border-slate-800/65 pt-2 space-y-1.5">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Contacto de Emergencia</span>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="text"
                value={editEmergency.name}
                onChange={(e) => onEditEmergency({ ...editEmergency, name: e.target.value })}
                placeholder="Nombre"
                className="col-span-2 w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={editEmergency.phone}
                onChange={(e) => onEditEmergency({ ...editEmergency, phone: e.target.value })}
                placeholder="Teléfono"
                className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
              />
              <input
                type="text"
                value={editEmergency.relationship || ""}
                onChange={(e) => onEditEmergency({ ...editEmergency, relationship: e.target.value })}
                placeholder="Relación (madre, cónyuge…)"
                className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Tutor legal (menores) */}
          <div className="border-t border-slate-100 dark:border-slate-800/65 pt-2 space-y-1.5">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Tutor Legal (menores)</span>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="text"
                value={editGuardian.name}
                onChange={(e) => onEditGuardian({ ...editGuardian, name: e.target.value })}
                placeholder="Nombre"
                className="col-span-2 w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={editGuardian.phone}
                onChange={(e) => onEditGuardian({ ...editGuardian, phone: e.target.value })}
                placeholder="Teléfono"
                className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
              />
              <input
                type="text"
                value={editGuardian.relationship || ""}
                onChange={(e) => onEditGuardian({ ...editGuardian, relationship: e.target.value })}
                placeholder="Relación (padre, madre…)"
                className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onSave}
            className="w-full py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded text-xs font-semibold cursor-pointer"
          >
            Guardar Ficha Filiación
          </button>
        </div>
      )}
    </div>
  );
}
