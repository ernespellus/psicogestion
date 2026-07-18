/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { Users, Plus, Trash2, Edit3, Check, X, ShieldCheck, Mail, Phone, FileText } from "lucide-react";
import { Patient, LinkedContact } from "../../types";
import { localDB } from "../../utils/localDB";

interface LinkedContactsManagerProps {
  patient: Patient;
  onPatientUpdated: (p: Patient) => void;
  onGenerateReferral: () => void;
}

const EMPTY_CONTACT = (): LinkedContact => ({
  name: "",
  phone: "",
  relationship: "",
  role: "",
  email: "",
  consentForSharing: undefined,
});

const PROFESSIONAL_ROLES = [
  "Psiquiatra",
  "Médico de cabecera",
  "Pediatra",
  "Neuropediatra",
  "Tutor legal",
  "Centro educativo",
  "Servicios sociales",
  "Otro",
];

export default function LinkedContactsManager({ patient, onPatientUpdated, onGenerateReferral }: LinkedContactsManagerProps) {
  const [contacts, setContacts] = useState<LinkedContact[]>(patient.linkedContacts || []);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [newContact, setNewContact] = useState<LinkedContact | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editDraft, setEditDraft] = useState<LinkedContact>(EMPTY_CONTACT());

  const saveContacts = (updated: LinkedContact[]) => {
    const updatedPatient = { ...patient, linkedContacts: updated };
    localDB.savePatient(updatedPatient);
    setContacts(updated);
    onPatientUpdated(updatedPatient);
  };

  const handleEditStart = (idx: number) => {
    setEditingIndex(idx);
    setEditDraft({ ...contacts[idx] });
  };

  const handleEditSave = () => {
    if (!editDraft.name.trim()) return;
    const updated = [...contacts];
    updated[editingIndex!] = editDraft;
    saveContacts(updated);
    setEditingIndex(null);
  };

  const handleEditCancel = () => {
    setEditingIndex(null);
    setEditDraft(EMPTY_CONTACT());
  };

  const handleAddStart = () => {
    setShowForm(true);
    setNewContact(EMPTY_CONTACT());
  };

  const handleAddSave = () => {
    if (!newContact || !newContact.name.trim()) return;
    const updated = [...contacts, newContact];
    saveContacts(updated);
    setShowForm(false);
    setNewContact(null);
  };

  const handleAddCancel = () => {
    setShowForm(false);
    setNewContact(null);
  };

  const handleDelete = (idx: number) => {
    if (!confirm("¿Eliminar este contacto vinculado?")) return;
    const updated = contacts.filter((_, i) => i !== idx);
    saveContacts(updated);
  };

  const handleToggleConsent = (idx: number) => {
    const contact = contacts[idx];
    const updated = [...contacts];
    if (contact.consentForSharing?.granted) {
      updated[idx] = { ...contact, consentForSharing: { granted: false, date: new Date().toISOString() } };
    } else {
      updated[idx] = {
        ...contact,
        consentForSharing: { granted: true, date: new Date().toISOString() },
      };
    }
    saveContacts(updated);
  };

  const consentedContacts = contacts.filter(c => c.consentForSharing?.granted);

  const setDraft = (patch: Partial<LinkedContact>) =>
    setEditDraft(prev => ({ ...prev, ...patch }));

  const setNew = (patch: Partial<LinkedContact>) =>
    setNewContact(prev => prev ? ({ ...prev, ...patch }) : prev);

  const hasContacts = contacts.length > 0;
  const pendingTasks = localDB.getPendingContactTasks().filter(t => t.patientId === patient.id);

  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3">
      <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800/60">
        <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5 font-display">
          <Users className="h-4 w-4 text-teal-600" />
          Profesionales Vinculados
        </h3>
        <div className="flex gap-1.5">
          {consentedContacts.length > 0 && !showForm && editingIndex === null && (
            <button
              onClick={onGenerateReferral}
              className="flex items-center gap-1 text-[10px] text-teal-600 hover:text-teal-700 dark:text-teal-400 font-bold hover:underline cursor-pointer"
              title="Generar informe de derivación"
            >
              <FileText className="h-3 w-3" />
              Derivar
            </button>
          )}
          {!showForm && editingIndex === null && (
            <button
              onClick={handleAddStart}
              className="flex items-center gap-1 text-[10px] text-teal-600 hover:text-teal-700 dark:text-teal-400 font-bold hover:underline cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              Añadir
            </button>
          )}
        </div>
      </div>

      {/* Tareas pendientes de contacto */}
      {pendingTasks.length > 0 && (
        <div className="p-2.5 bg-red-50 dark:bg-red-950/20 rounded border border-red-200 dark:border-red-900/40 space-y-1">
          <span className="text-[9px] font-bold text-red-600 dark:text-red-400 uppercase tracking-wider block">
            ⚠ Tareas de contacto pendientes
          </span>
          {pendingTasks.map(task => (
            <div key={task.id} className="flex items-center gap-1.5 text-[10.5px] text-red-700 dark:text-red-300">
              <span className="font-semibold">{task.linkedContactName}</span>
              <span className="text-red-500">·</span>
              <span className="capitalize">
                {task.reason === "phq9_item9" ? "PHQ-9 ítem 9+" :
                 task.reason === "psychometric_decline" ? "Deterioro psicométrico" :
                 "Alerta clínica"}
              </span>
              {task.linkedContactPhone && (
                <>
                  <span className="text-red-500">·</span>
                  <a href={`tel:${task.linkedContactPhone}`} className="underline hover:no-underline">
                    {task.linkedContactPhone}
                  </a>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Lista de contactos */}
      {!hasContacts && !showForm && (
        <p className="text-[11px] text-slate-400 italic text-center py-2">
          Sin profesionales vinculados. Añade psiquiatras, médicos u otros profesionales.
        </p>
      )}

      {contacts.map((contact, idx) => (
        <div key={idx} className="border border-slate-100 dark:border-slate-800 rounded p-2.5 space-y-1.5">
          {editingIndex === idx ? (
            // Modo edición
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={editDraft.name}
                  onChange={e => setDraft({ name: e.target.value })}
                  placeholder="Nombre completo"
                  className="col-span-2 w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-[11px]"
                />
                <input
                  type="text"
                  value={editDraft.role || ""}
                  onChange={e => setDraft({ role: e.target.value })}
                  placeholder="Cargo (psiquiatra…)"
                  list="professional-roles"
                  className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-[11px]"
                />
                <input
                  type="text"
                  value={editDraft.relationship || ""}
                  onChange={e => setDraft({ relationship: e.target.value })}
                  placeholder="Relación"
                  className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-[11px]"
                />
                <input
                  type="tel"
                  value={editDraft.phone || ""}
                  onChange={e => setDraft({ phone: e.target.value })}
                  placeholder="Teléfono"
                  className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-[11px]"
                />
                <input
                  type="email"
                  value={editDraft.email || ""}
                  onChange={e => setDraft({ email: e.target.value })}
                  placeholder="Email"
                  className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-[11px]"
                />
              </div>

              {/* Consentimiento */}
              <label className="flex items-center gap-2 p-2 bg-slate-50 dark:bg-slate-950 rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={editDraft.consentForSharing?.granted ?? false}
                  onChange={e =>
                    setDraft({
                      consentForSharing: {
                        granted: e.target.checked,
                        date: e.target.checked ? new Date().toISOString() : editDraft.consentForSharing?.date ?? "",
                      },
                    })
                  }
                  className="h-3 w-3 rounded"
                />
                <div className="flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3 text-teal-600" />
                  <span className="text-[10.5px] text-slate-700 dark:text-slate-300 font-medium">
                    Consentimiento para compartir datos con {editDraft.name || "este contacto"}
                  </span>
                </div>
              </label>

              <div className="flex gap-2 justify-end">
                <button onClick={handleEditCancel} className="flex items-center gap-1 px-2 py-1 text-[10px] text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="h-3 w-3" /> Cancelar
                </button>
                <button onClick={handleEditSave} className="flex items-center gap-1 px-2 py-1 text-[10px] text-teal-600 hover:text-teal-700 font-bold cursor-pointer">
                  <Check className="h-3 w-3" /> Guardar
                </button>
              </div>
            </div>
          ) : (
            // Modo visualización
            <div className="flex justify-between items-start">
              <div className="flex items-start gap-1.5">
                <Users className="h-3.5 w-3.5 text-slate-400 mt-0.5 shrink-0" />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-[11px] text-slate-800 dark:text-slate-200">
                      {contact.name}
                    </span>
                    {contact.role && (
                      <span className="text-[9px] px-1.5 py-0.5 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 rounded font-medium">
                        {contact.role}
                      </span>
                    )}
                    {contact.relationship && (
                      <span className="text-[9px] text-slate-500 dark:text-slate-400 italic">
                        ({contact.relationship})
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                    {contact.phone && (
                      <span className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                        <Phone className="h-2.5 w-2.5" />
                        {contact.phone}
                      </span>
                    )}
                    {contact.email && (
                      <span className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                        <Mail className="h-2.5 w-2.5" />
                        {contact.email}
                      </span>
                    )}
                  </div>
                  {contact.consentForSharing?.granted && (
                    <div className="flex items-center gap-1 mt-1">
                      <ShieldCheck className="h-2.5 w-2.5 text-emerald-500" />
                      <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-medium">
                        Consentimiento: {new Date(contact.consentForSharing.date).toLocaleDateString("es-ES")}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                {!contact.consentForSharing?.granted && (
                  <button
                    onClick={() => handleToggleConsent(idx)}
                    className="p-1 text-[9px] text-slate-400 hover:text-teal-600 cursor-pointer"
                    title="Registrar consentimiento"
                  >
                    <ShieldCheck className="h-3 w-3" />
                  </button>
                )}
                <button
                  onClick={() => handleEditStart(idx)}
                  className="p-1 text-slate-400 hover:text-teal-600 cursor-pointer"
                  title="Editar"
                >
                  <Edit3 className="h-3 w-3" />
                </button>
                <button
                  onClick={() => handleDelete(idx)}
                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                  title="Eliminar"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}
        </div>
      ))}

      {/* Formulario nuevo contacto */}
      {showForm && newContact && (
        <div className="border border-teal-200 dark:border-teal-800/60 rounded p-2.5 space-y-2 bg-teal-50/30 dark:bg-teal-950/10">
          <span className="text-[9px] font-bold text-teal-600 dark:text-teal-400 uppercase tracking-wider block">
            Nuevo profesional vinculado
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={newContact.name}
              onChange={e => setNew({ name: e.target.value })}
              placeholder="Nombre completo *"
              className="col-span-2 w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-[11px]"
              autoFocus
            />
            <input
              type="text"
              value={newContact.role || ""}
              onChange={e => setNew({ role: e.target.value })}
              placeholder="Cargo (psiquiatra…)"
              list="professional-roles"
              className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-[11px]"
            />
            <input
              type="text"
              value={newContact.relationship || ""}
              onChange={e => setNew({ relationship: e.target.value })}
              placeholder="Relación"
              className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-[11px]"
            />
            <input
              type="tel"
              value={newContact.phone || ""}
              onChange={e => setNew({ phone: e.target.value })}
              placeholder="Teléfono"
              className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-[11px]"
            />
            <input
              type="email"
              value={newContact.email || ""}
              onChange={e => setNew({ email: e.target.value })}
              placeholder="Email"
              className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-[11px]"
            />
          </div>

          <label className="flex items-center gap-2 p-2 bg-white dark:bg-slate-950 rounded cursor-pointer border border-slate-200 dark:border-slate-800">
            <input
              type="checkbox"
              checked={newContact.consentForSharing?.granted ?? false}
              onChange={e =>
                setNew({
                  consentForSharing: {
                    granted: e.target.checked,
                    date: e.target.checked ? new Date().toISOString() : "",
                  },
                })
              }
              className="h-3 w-3 rounded"
            />
            <div className="flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-teal-600" />
              <span className="text-[10.5px] text-slate-700 dark:text-slate-300">
                El paciente consiente compartir datos con este profesional
              </span>
            </div>
          </label>

          <div className="flex gap-2 justify-end">
            <button onClick={handleAddCancel} className="flex items-center gap-1 px-2 py-1 text-[10px] text-slate-400 hover:text-slate-600 cursor-pointer">
              <X className="h-3 w-3" /> Cancelar
            </button>
            <button
              onClick={handleAddSave}
              disabled={!newContact.name.trim()}
              className="flex items-center gap-1 px-2 py-1 text-[10px] text-teal-600 hover:text-teal-700 font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Check className="h-3 w-3" /> Añadir
            </button>
          </div>
        </div>
      )}

      {/* Datalist para roles profesionales */}
      <datalist id="professional-roles">
        {PROFESSIONAL_ROLES.map(r => (
          <option key={r} value={r} />
        ))}
      </datalist>
    </div>
  );
}
