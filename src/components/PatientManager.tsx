/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { Users, Search, PlusCircle, UserPlus, FileText, Calendar, Edit3, Trash2, Heart, MessageSquare, Check, ShieldAlert, Sliders, Save, Settings, Sparkles, TrendingUp, Bell } from "lucide-react";
import { localDB } from "../utils/localDB";
import { decryptText } from "../utils/crypto";
import { saveEncryptedNote } from "../utils/clinicalNotes";
import { toISODateLocal } from "../utils/billing";
import { isValidDNI, looksLikeDNI, findDuplicateByDNI } from "../utils/dni";
import { Patient, SessionNote } from "../types";
import InteractiveNoteWriter from "./InteractiveNoteWriter";
import PatientDetailsPage from "./PatientDetailsPage";

interface PatientManagerProps {
  cryptoKey: CryptoKey;
  masterKey: string;
  initialPatientId?: string | null;
  onClearInitialPatientId?: () => void;
}

export default function PatientManager({ cryptoKey, masterKey, initialPatientId, onClearInitialPatientId }: PatientManagerProps) {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [sessionNotes, setSessionNotes] = useState<SessionNote[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(initialPatientId || null);

  useEffect(() => {
    if (initialPatientId) {
      setSelectedPatientId(initialPatientId);
      if (onClearInitialPatientId) {
        onClearInitialPatientId();
      }
    }
  }, [initialPatientId]);
  const [showAddPatientModal, setShowAddPatientModal] = useState(false);
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [showCustomFieldsSettings, setShowCustomFieldsSettings] = useState(false);

  // Decrypted content cache for notes to avoid re-decrypting constantly during render
  const [decryptedNotes, setDecryptedNotes] = useState<Record<string, string>>({});
  const [decryptingIds, setDecryptingIds] = useState<Record<string, boolean>>({});

  // Custom Patient Template Fields (Therapist can define what fields their sheets should have!)
  // Viven en app_settings (sincronizadas entre dispositivos). Migración desde la
  // clave antigua de localStorage si existía y aún no se ha volcado a settings.
  const [customFieldKeys, setCustomFieldKeys] = useState<string[]>(() => {
    const legacyKeys = localStorage.getItem("psico_custom_field_keys");
    if (legacyKeys) {
      try {
        const parsed = JSON.parse(legacyKeys);
        localDB.saveSettings({ ...localDB.getSettings(), customFieldKeys: parsed });
        localStorage.removeItem("psico_custom_field_keys");
        return parsed;
      } catch { /* ignora clave antigua corrupta */ }
    }
    return localDB.getSettings().customFieldKeys || ["Motivo de Consulta", "Antecedentes Médicos", "Objetivos Terapéuticos", "Historial de Terapias"];
  });

  // New patient state
  const [newPatient, setNewPatient] = useState<Partial<Patient>>({
    name: "",
    email: "",
    phone: "",
    dateOfBirth: "",
    gender: "Femenino",
    status: "active",
    customFields: {},
    dni: "",
    adherence: "Alta",
    pastEvaluations: []
  });

  // New custom field setup state
  const [newCustomFieldName, setNewCustomFieldName] = useState("");

  // Error de validación del formulario de alta (DNI duplicado, etc.)
  const [patientFormError, setPatientFormError] = useState("");

  // New session state
  const [newSession, setNewSession] = useState<any>({
    title: "",
    content: "",
    date: toISODateLocal(),
    durationMinutes: 60,
    evolutionScore: 5,
    tags: "",
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = () => {
    setPatients(localDB.getPatients());
    setSessionNotes(localDB.getSessionNotes());
  };

  // Safe client-side decryption trigger
  const triggerDecryption = async (note: SessionNote) => {
    if (!note.encrypted || decryptedNotes[note.id] || decryptingIds[note.id]) return;

    setDecryptingIds(prev => ({ ...prev, [note.id]: true }));
    try {
      if (note.iv) {
        const decrypted = await decryptText(note.content, note.iv, cryptoKey);
        setDecryptedNotes(prev => ({ ...prev, [note.id]: decrypted }));
      }
    } catch (err) {
      console.error("Decryption failed for note " + note.id, err);
      setDecryptedNotes(prev => ({ ...prev, [note.id]: "[ERROR: No se pudo descifrar. Verifica tu clave maestra]" }));
    } finally {
      setDecryptingIds(prev => ({ ...prev, [note.id]: false }));
    }
  };

  // Trigger decryption of selected patient's notes
  useEffect(() => {
    if (!selectedPatientId) return;
    const selectedNotes = sessionNotes.filter(n => n.patientId === selectedPatientId);
    selectedNotes.forEach(note => {
      if (note.encrypted) {
        triggerDecryption(note);
      }
    });
  }, [selectedPatientId, sessionNotes]);

  // Handle adding custom patient template field
  const handleAddCustomField = () => {
    if (!newCustomFieldName.trim()) return;
    const trimmed = newCustomFieldName.trim();
    if (!customFieldKeys.includes(trimmed)) {
      const updated = [...customFieldKeys, trimmed];
      setCustomFieldKeys(updated);
      localDB.saveSettings({ ...localDB.getSettings(), customFieldKeys: updated });
    }
    setNewCustomFieldName("");
  };

  const handleRemoveCustomField = (field: string) => {
    const updated = customFieldKeys.filter(f => f !== field);
    setCustomFieldKeys(updated);
    localDB.saveSettings({ ...localDB.getSettings(), customFieldKeys: updated });
  };

  // Patient Saving
  const handleSavePatient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPatient.name) return;

    // Detección de expediente duplicado por documento (bloquea el alta).
    if (newPatient.dni) {
      const dup = findDuplicateByDNI(newPatient.dni, patients, newPatient.id);
      if (dup) {
        setPatientFormError(`Ya existe un expediente con ese documento: ${dup.name} (${dup.status === "active" ? "activo" : "inactivo"}). Revisa si es el mismo paciente antes de crear otro.`);
        return;
      }
    }
    setPatientFormError("");

    const patientToSave: Patient = {
      id: newPatient.id || `pat-${Date.now()}`,
      name: newPatient.name,
      email: newPatient.email || "",
      phone: newPatient.phone || "",
      dateOfBirth: newPatient.dateOfBirth || "",
      gender: newPatient.gender || "Femenino",
      createdAt: newPatient.createdAt || new Date().toISOString(),
      status: (newPatient.status as any) || "active",
      customFields: newPatient.customFields || {},
      dni: newPatient.dni || "",
      adherence: newPatient.adherence || "Alta",
      pastEvaluations: newPatient.pastEvaluations || [],
      notificationConsent: newPatient.notificationConsent ?? false,
      // Sella la fecha al otorgar consentimiento; la limpia si se revoca
      notificationConsentDate: newPatient.notificationConsent
        ? (newPatient.notificationConsentDate || new Date().toISOString())
        : undefined,
      treatmentConsent: newPatient.treatmentConsent ?? false,
      treatmentConsentDate: newPatient.treatmentConsent
        ? (newPatient.treatmentConsentDate || new Date().toISOString())
        : undefined,
    };

    localDB.savePatient(patientToSave);
    loadData();
    setSelectedPatientId(patientToSave.id);
    setShowAddPatientModal(false);
    // Reset form
    setNewPatient({
      name: "",
      email: "",
      phone: "",
      dateOfBirth: "",
      gender: "Femenino",
      status: "active",
      customFields: {},
      dni: "",
      adherence: "Alta",
      pastEvaluations: []
    });
  };

  // Session Logging
  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId || !newSession.title || !newSession.content) return;

    try {
      const sessionToSave = await saveEncryptedNote({
        patientId: selectedPatientId,
        title: newSession.title,
        content: newSession.content,
        date: newSession.date,
        durationMinutes: newSession.durationMinutes,
        evolutionScore: newSession.evolutionScore,
        tags: newSession.tags,
      }, cryptoKey);

      // Put plaintext in decryption cache directly to avoid flash of encrypted text
      setDecryptedNotes(prev => ({ ...prev, [sessionToSave.id]: newSession.content }));

      loadData();
      setShowSessionModal(false);

      // Reset
      setNewSession({
        title: "",
        content: "",
        date: toISODateLocal(),
        durationMinutes: 60,
        evolutionScore: 5,
        tags: "",
      });
    } catch (err) {
      console.error(err);
      alert("Error al cifrar y guardar la nota clínica.");
    }
  };

  // Filters
  const filteredPatients = patients.filter(
    p => p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
         p.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectedPatient = patients.find(p => p.id === selectedPatientId);
  const selectedPatientNotes = sessionNotes
    .filter(n => n.patientId === selectedPatientId)
    .sort((a, b) => b.date.localeCompare(a.date));

  // Access prompt summary of patient evolution
  const renderEvolutionChart = () => {
    const activeNotes = [...sessionNotes.filter(n => n.patientId === selectedPatientId)].sort((a, b) => a.date.localeCompare(b.date));
    if (activeNotes.length < 2) return null;

    const width = 400;
    const height = 80;
    const padding = 15;

    // Map scores to points
    const points = activeNotes.map((note, idx) => {
      const x = padding + (idx * (width - padding * 2)) / (activeNotes.length - 1);
      // Score 1-10 mapped to Y axis (height downwards, so score 10 is near top/y=15, score 1 is near bottom/y=65)
      const y = height - padding - ((note.evolutionScore - 1) * (height - padding * 2)) / 9;
      return { x, y, score: note.evolutionScore, date: note.date };
    });

    // Create polyline path
    const dPath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");

    return (
      <div className="p-2.5 bg-slate-50/25 dark:bg-teal-950/10 rounded-md flex gap-2 text-xs text-teal-800 dark:text-teal-300 border border-teal-100/40 dark:border-teal-900/20 mt-3">
        <div className="flex justify-between items-center text-[10px] w-full">
          <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1 font-display">
            <TrendingUp className="h-3 w-3 text-teal-500" />
            Evolución Clínica Histórica (Score 1-10)
          </span>
          <span className="text-[9px] text-slate-400 font-mono">Puntos registrados</span>
        </div>
        <div className="relative w-full overflow-hidden mt-1">
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
            {/* Draw grid lines */}
            <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#e2e8f0" strokeDasharray="2 2" />
            <line x1={padding} y1={padding} x2={width - padding} y2={padding} stroke="#e2e8f0" strokeDasharray="2 2" />
            
            {/* Draw evolution line */}
            <path d={dPath} fill="none" stroke="#0d9488" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            
            {/* Draw nodes */}
            {points.map((p, idx) => (
              <g key={idx} className="group cursor-pointer">
                <circle cx={p.x} cy={p.y} r="3" fill="#0d9488" className="hover:scale-150 transition-all" />
                <text x={p.x} y={p.y - 6} textAnchor="middle" fontSize="8" fontWeight="bold" fill="#0f766e" className="bg-white">
                  {p.score}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>
    );
  };

  if (selectedPatientId) {
    return (
      <PatientDetailsPage
        patientId={selectedPatientId}
        cryptoKey={cryptoKey}
        masterKey={masterKey}
        onBack={() => setSelectedPatientId(null)}
        onPatientUpdated={loadData}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 font-sans">
      
      {/* 1. Left Column: Patient Directory list */}
      <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3 h-[calc(100vh-175px)] overflow-y-auto">
        <div className="flex justify-between items-center">
          <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-1 text-sm font-display">
            <Users className="h-4.5 w-4.5 text-teal-600" />
            Expedientes Clínicos
          </h2>
          <button
            onClick={() => setShowAddPatientModal(true)}
            className="p-1 text-teal-600 hover:text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 rounded cursor-pointer transition-colors"
            title="Añadir paciente"
          >
            <UserPlus className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por nombre o correo..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-[11px] border border-slate-200 dark:border-slate-800 rounded-md focus:ring-2 focus:ring-teal-500 bg-slate-50 dark:bg-slate-950/50 text-slate-900 dark:text-white"
          />
        </div>

        {/* Customizable template button shortcut */}
        <button
          onClick={() => setShowCustomFieldsSettings(!showCustomFieldsSettings)}
          className="w-full flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-950/40 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-md text-[11px] text-slate-600 dark:text-slate-300 transition-all cursor-pointer font-medium"
        >
          <span className="flex items-center gap-1">
            <Sliders className="h-3.5 w-3.5 text-slate-400" />
            Personalizar Ficha Clínica
          </span>
          <Settings className="h-3 w-3" />
        </button>

        {/* Customizable Form Builder Panel (In-place dropdown style) */}
        {showCustomFieldsSettings && (
          <div className="p-2.5 bg-teal-50/25 dark:bg-teal-950/10 border border-teal-100/40 dark:border-teal-900/20 rounded-md space-y-2">
            <span className="text-[10px] font-bold text-teal-800 dark:text-teal-200 block uppercase">Campos en Ficha del Paciente:</span>
            <div className="flex flex-wrap gap-1">
              {customFieldKeys.map(f => (
                <span key={f} className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded text-[9px] text-slate-700 dark:text-slate-300 font-sans">
                  {f}
                  <button onClick={() => handleRemoveCustomField(f)} className="text-red-500 hover:text-red-700 font-bold ml-0.5 cursor-pointer">×</button>
                </span>
              ))}
            </div>
            <div className="flex gap-1">
              <input
                type="text"
                placeholder="Ej: Historial Familiar..."
                value={newCustomFieldName}
                onChange={(e) => setNewCustomFieldName(e.target.value)}
                className="flex-1 px-2 py-1 border border-slate-200 dark:border-slate-800 rounded-md text-[11px] bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none"
              />
              <button 
                onClick={handleAddCustomField}
                className="px-2 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-md text-[11px] font-semibold cursor-pointer transition-colors"
              >
                Añadir
              </button>
            </div>
          </div>
        )}

        {/* Directory List */}
        <div className="space-y-1.5">
          {filteredPatients.length === 0 ? (
            <p className="text-[11px] text-slate-400 italic text-center py-6">No se encontraron expedientes.</p>
          ) : (
            filteredPatients.map((p) => (
              <div
                key={p.id}
                onClick={() => setSelectedPatientId(p.id)}
                className={`p-2.5 rounded-md border cursor-pointer transition-all ${
                  selectedPatientId === p.id
                    ? "bg-teal-50/60 border-teal-200 dark:bg-teal-950/30 dark:border-teal-900"
                    : "bg-white border-slate-150 hover:bg-slate-50 dark:bg-slate-900/40 dark:border-slate-800/80 dark:hover:bg-slate-800"
                }`}
              >
                <div className="flex justify-between items-start">
                  <div className="space-y-0.5">
                    <h3 className="font-bold text-slate-900 dark:text-white text-[11px]">{p.name}</h3>
                    <p className="text-[10px] text-slate-400 font-mono">{p.email || "Sin email"}</p>
                  </div>
                  <span className={`px-1 py-0.2 rounded-sm text-[8px] uppercase tracking-wider font-bold ${
                    p.status === "active" 
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300" 
                      : "bg-slate-100 text-slate-600"
                  }`}>
                    {p.status === "active" ? "Activo" : "Inactivo"}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 2. Central & Right Columns: Selected Patient File details, custom templates, and E2EE session records */}
      <div className="lg:col-span-2 space-y-4">
        {selectedPatient ? (
          <div className="space-y-4">
            
            {/* Header profile info */}
            <div className="bg-white dark:bg-slate-900 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
              <div>
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Historial Clínico</span>
                <h1 className="text-base font-bold text-slate-900 dark:text-white leading-tight font-display mt-0.5">{selectedPatient.name}</h1>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5 text-[11px] text-slate-500 font-mono">
                  <span>Nacimiento: {selectedPatient.dateOfBirth ? new Date(selectedPatient.dateOfBirth).toLocaleDateString("es-ES") : "N/D"}</span>
                  <span>Género: {selectedPatient.gender}</span>
                  <span>Contacto: {selectedPatient.phone || "N/A"}</span>
                </div>
                {/* Consentimiento de notificaciones — togglable (no afecta a las notas) */}
                <button
                  type="button"
                  onClick={() => {
                    const granted = !selectedPatient.notificationConsent;
                    localDB.savePatient({
                      ...selectedPatient,
                      notificationConsent: granted,
                      notificationConsentDate: granted ? new Date().toISOString() : undefined,
                    });
                    loadData();
                  }}
                  title="Consentimiento para recordatorios por email/WhatsApp"
                  className={`mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border cursor-pointer transition-all ${
                    selectedPatient.notificationConsent
                      ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/50"
                      : "bg-slate-50 dark:bg-slate-950 text-slate-400 border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <Bell className="h-3 w-3" />
                  {selectedPatient.notificationConsent ? "Notificaciones autorizadas" : "Sin consentimiento de avisos"}
                </button>
              </div>
              <button
                onClick={() => setShowSessionModal(true)}
                className="w-full md:w-auto px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-md text-xs font-semibold shadow-xs active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-1"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Registrar Sesión y Evolución</span>
              </button>
            </div>

            {/* Quick Stat Evolution graph inside detail */}
            {renderEvolutionChart()}

            {/* Ficha Clínica Personalizable */}
            <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3">
              <h3 className="font-bold text-slate-800 dark:text-white text-xs flex items-center gap-1.5 pb-1.5 border-b border-slate-100 dark:border-slate-800/60 font-display">
                <FileText className="h-4 w-4 text-teal-600" />
                Ficha de Evaluación y Antecedentes (Personalizable)
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {customFieldKeys.map((field) => (
                  <div key={field} className="space-y-0.5 bg-slate-50/50 dark:bg-slate-950/20 p-2.5 rounded-md border border-slate-200 dark:border-slate-850">
                    <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">{field}</span>
                    <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed font-sans whitespace-pre-wrap">
                      {selectedPatient.customFields[field] || <span className="text-slate-400 italic">No registrado</span>}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* E2EE Session Logs list */}
            <div className="space-y-3">
              <h3 className="font-bold text-slate-800 dark:text-white text-sm font-display pb-0.5">
                Historial de Sesiones Clínicas (Cifradas)
              </h3>

              {selectedPatientNotes.length === 0 ? (
                <div className="p-8 text-center bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  <MessageSquare className="h-6 w-6 mx-auto text-slate-300" />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 italic mt-1.5">No se han registrado sesiones clínicas para este paciente todavía.</p>
                </div>
              ) : (
                selectedPatientNotes.map((note) => {
                  const content = note.encrypted 
                    ? decryptedNotes[note.id] || "..." 
                    : note.content;

                  return (
                    <div 
                      key={note.id} 
                      className="bg-white dark:bg-slate-900 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-2.5"
                    >
                      <div className="flex justify-between items-start">
                        <div className="space-y-0.5">
                          <h4 className="font-bold text-slate-900 dark:text-white text-xs">{note.title}</h4>
                          <span className="text-[10px] text-slate-400 block font-mono">
                            Fecha: {new Date(note.date).toLocaleDateString("es-ES")} • Duración: {note.durationMinutes} min
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 bg-teal-50 dark:bg-teal-950/20 text-teal-700 dark:text-teal-400 border border-teal-100/60 dark:border-teal-900/30 rounded-sm text-[9px] font-bold font-mono">
                            Mejora: {note.evolutionScore}/10
                          </span>
                        </div>
                      </div>

                      {/* Decrypted text */}
                      <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed font-sans whitespace-pre-wrap">
                        {content}
                      </p>

                      {/* Tags */}
                      {note.tags && note.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {note.tags.map(t => (
                            <span key={t} className="px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-sm text-[8px] font-bold">
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

          </div>
        ) : (
          <div className="h-[calc(100vh-175px)] bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col justify-center items-center text-center p-6">
            <Users className="h-10 w-10 text-slate-300 mb-1.5 animate-bounce" />
            <h3 className="font-bold text-slate-700 dark:text-white text-xs font-display">No hay Paciente Seleccionado</h3>
            <p className="text-[11px] text-slate-400 mt-0.5 max-w-sm leading-normal">Selecciona un expediente clínico de la lista izquierda para visualizar su ficha personalizable e historiales cifrados.</p>
          </div>
        )}
      </div>

      {/* --- 3. Modales y Ventanas flotantes --- */}
      
      {/* A. Modal para añadir paciente con ficha personalizable */}
      {showAddPatientModal && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center p-4 z-50 overflow-y-auto backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-lg p-4.5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3.5 max-h-[90vh] overflow-y-auto">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Añadir Nuevo Expediente Clínico</h3>
            
            <form onSubmit={handleSavePatient} className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Nombre Completo</label>
                  <input
                    type="text"
                    required
                    value={newPatient.name}
                    onChange={(e) => setNewPatient({ ...newPatient, name: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
                    placeholder="Ej. Sofía Martínez..."
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Género</label>
                  <select
                    value={newPatient.gender}
                    onChange={(e) => setNewPatient({ ...newPatient, gender: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
                  >
                    <option value="Femenino">Femenino</option>
                    <option value="Masculino">Masculino</option>
                    <option value="No Binario">No Binario</option>
                    <option value="Otro">Otro</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Email de Contacto</label>
                  <input
                    type="email"
                    value={newPatient.email}
                    onChange={(e) => setNewPatient({ ...newPatient, email: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
                    placeholder="sofia@correo.com"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Teléfono</label>
                  <input
                    type="text"
                    value={newPatient.phone}
                    onChange={(e) => setNewPatient({ ...newPatient, phone: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
                    placeholder="+34 600..."
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Fecha de Nacimiento</label>
                  <input
                    type="date"
                    value={newPatient.dateOfBirth}
                    onChange={(e) => setNewPatient({ ...newPatient, dateOfBirth: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">DNI / Documento</label>
                  <input
                    type="text"
                    value={newPatient.dni || ""}
                    onChange={(e) => { setNewPatient({ ...newPatient, dni: e.target.value }); setPatientFormError(""); }}
                    placeholder="Ej. 48392019A"
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500 font-mono"
                  />
                  {newPatient.dni && looksLikeDNI(newPatient.dni) && !isValidDNI(newPatient.dni) && (
                    <p className="text-[9px] text-amber-600 dark:text-amber-400 mt-0.5 font-semibold">
                      ⚠ La letra de control del DNI/NIE no coincide. Revisa el documento (afecta a la contraseña de los exportes).
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Nivel Adherencia</label>
                  <select
                    value={newPatient.adherence || "Alta"}
                    onChange={(e) => setNewPatient({ ...newPatient, adherence: e.target.value as any })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
                  >
                    <option value="Alta">Alta</option>
                    <option value="Media">Media</option>
                    <option value="Baja">Baja</option>
                  </select>
                </div>
              </div>

              {/* Custom fields (Dynamic sheet form!) */}
              <div className="space-y-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-800">
                <span className="text-[10px] font-bold text-slate-750 dark:text-slate-350 block uppercase">Campos Personalizados de Consulta:</span>
                {customFieldKeys.map((field) => (
                  <div key={field} className="space-y-0.5">
                    <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">{field}</label>
                    <textarea
                      rows={2}
                      value={newPatient.customFields?.[field] || ""}
                      onChange={(e) => {
                        const updatedFields = { ...newPatient.customFields, [field]: e.target.value };
                        setNewPatient({ ...newPatient, customFields: updatedFields });
                      }}
                      className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500 font-sans"
                      placeholder={`Introduce ${field.toLowerCase()}...`}
                    />
                  </div>
                ))}
              </div>

              {/* Consentimiento informado de TRATAMIENTO (obligatorio, distinto de notificaciones/IA) */}
              <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800">
                <label className="flex items-start gap-2 cursor-pointer p-2.5 rounded-md bg-teal-50/60 dark:bg-teal-950/20 border border-teal-200/70 dark:border-teal-900/40">
                  <input
                    type="checkbox"
                    checked={newPatient.treatmentConsent ?? false}
                    onChange={(e) => setNewPatient({
                      ...newPatient,
                      treatmentConsent: e.target.checked,
                      treatmentConsentDate: e.target.checked ? new Date().toISOString() : undefined,
                    })}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
                  />
                  <span className="text-[11px] leading-snug text-slate-700 dark:text-slate-300">
                    <span className="font-semibold block">Consentimiento informado de tratamiento</span>
                    El paciente ha sido informado y consiente el tratamiento psicológico (Ley 41/2002, Código Deontológico art. 25).
                    {newPatient.treatmentConsent && newPatient.treatmentConsentDate && (
                      <span className="block mt-1 text-[9px] text-emerald-600 dark:text-emerald-400 font-mono">
                        Otorgado: {new Date(newPatient.treatmentConsentDate).toLocaleString("es-ES")}
                      </span>
                    )}
                  </span>
                </label>
              </div>

              {/* Consentimiento de notificaciones (RGPD) — NO bloquea notas */}
              <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800">
                <label className="flex items-start gap-2 cursor-pointer p-2.5 rounded-md bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40">
                  <input
                    type="checkbox"
                    checked={newPatient.notificationConsent ?? false}
                    onChange={(e) => setNewPatient({
                      ...newPatient,
                      notificationConsent: e.target.checked,
                      notificationConsentDate: e.target.checked ? new Date().toISOString() : undefined,
                    })}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
                  />
                  <span className="text-[11px] leading-snug text-slate-700 dark:text-slate-300">
                    <span className="font-semibold block">Consentimiento para recordatorios</span>
                    El paciente autoriza el envío de recordatorios de cita por <strong>email y WhatsApp</strong>.
                    Sin esta casilla no se enviará ninguna notificación (los datos clínicos y las notas no se ven afectados).
                    {newPatient.notificationConsent && newPatient.notificationConsentDate && (
                      <span className="block mt-1 text-[9px] text-emerald-600 dark:text-emerald-400 font-mono">
                        Otorgado: {new Date(newPatient.notificationConsentDate).toLocaleString("es-ES")}
                      </span>
                    )}
                  </span>
                </label>
              </div>

              {/* Error de validación del alta (p. ej. documento duplicado) */}
              {patientFormError && (
                <div className="p-2.5 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-md text-[11px] text-red-700 dark:text-red-300 leading-snug">
                  {patientFormError}
                </div>
              )}

              {/* Actions */}
              <div className="flex justify-end gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => { setShowAddPatientModal(false); setPatientFormError(""); }}
                  className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-950 cursor-pointer transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-md text-xs font-semibold cursor-pointer transition-colors"
                >
                  Guardar Expediente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* B. Modal para registrar Sesión con el Note Writer predictivo */}
      {showSessionModal && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center p-4 z-50 overflow-y-auto backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-2xl p-4.5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3.5 max-h-[95vh] overflow-y-auto">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1 font-display">
              <Sparkles className="h-4.5 w-4.5 text-teal-600" />
              Registrar Nueva Sesión Clínica y Evolución
            </h3>
            <p className="text-[11px] text-slate-500 leading-normal">
              Registra las anotaciones clínicas. El teclado inteligente se familiarizará dinámicamente con tu vocabulario y proporcionará completaciones predictivas.
            </p>

            <form onSubmit={handleSaveSession} className="space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Título de la Sesión</label>
                  <input
                    type="text"
                    required
                    value={newSession.title}
                    onChange={(e) => setNewSession({ ...newSession, title: e.target.value })}
                    placeholder="Ej. Sesión 3: Reestructuración de rumiación..."
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Duración (minutos)</label>
                  <input
                    type="number"
                    value={newSession.durationMinutes}
                    onChange={(e) => setNewSession({ ...newSession, durationMinutes: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Fecha de la Sesión</label>
                  <input
                    type="date"
                    required
                    value={newSession.date}
                    onChange={(e) => setNewSession({ ...newSession, date: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500 font-mono"
                  />
                </div>
              </div>

              {/* Interactive Autocomplete Text Area */}
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Notas Clínicas (Cifradas E2EE)</label>
                <InteractiveNoteWriter
                  value={newSession.content || ""}
                  onChange={(text) => setNewSession({ ...newSession, content: text })}
                  placeholder="Comienza a escribir la evolución, estado psicopatológico, hipótesis diagnósticas o intervenciones aplicadas..."
                  aiConsent={patients.find(p => p.id === selectedPatientId)?.aiProcessingConsent === true}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1.5">
                {/* Evolution Slider */}
                <div className="space-y-1 bg-slate-50 dark:bg-slate-950/40 p-2 border border-slate-200 dark:border-slate-850 rounded-md">
                  <div className="flex justify-between items-center">
                    <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Puntuación de Evolución Clínica</label>
                    <span className="text-[10px] font-bold text-teal-600 bg-teal-50 dark:bg-teal-950/40 px-1.5 py-0.2 rounded-sm font-mono">
                      {newSession.evolutionScore || 5}/10
                    </span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="10"
                    value={newSession.evolutionScore || 5}
                    onChange={(e) => setNewSession({ ...newSession, evolutionScore: Number(e.target.value) })}
                    className="w-full accent-teal-600 h-1 bg-slate-250 dark:bg-slate-800 rounded-full cursor-pointer"
                  />
                  <div className="flex justify-between text-[9px] text-slate-400 font-medium">
                    <span>Desmejora severa</span>
                    <span>Progreso / Alta</span>
                  </div>
                </div>

                {/* Tags input */}
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Palabras clave / Etiquetas (Separar por comas)</label>
                  <input
                    type="text"
                    value={newSession.tags || ""}
                    onChange={(e) => setNewSession({ ...newSession, tags: e.target.value })}
                    placeholder="Ej: Ansiedad, CBT, Hipótesis, Duelo..."
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowSessionModal(false)}
                  className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-950 cursor-pointer transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-md text-xs font-semibold cursor-pointer transition-colors"
                >
                  Cifrar y Guardar Sesión
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
