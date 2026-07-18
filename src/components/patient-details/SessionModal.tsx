import React, { useState } from "react";
import { Sparkles, Book, AlertTriangle, X } from "lucide-react";
import { localDB } from "../../utils/localDB";
import { saveEncryptedNote } from "../../utils/clinicalNotes";
import { toISODateLocal } from "../../utils/billing";
import { calculateAdherence } from "../../utils/scheduling";
import { createInvoiceForCompletedAppointment } from "../../utils/billing";
import { getPassedInstrumentDetails } from "../../utils/evaluations";
import { searchCIE11, CIE11_DIAGNOSES } from "../../utils/cie11";
import { Patient, SessionNote, Appointment, PatientDiagnosis } from "../../types";
import InteractiveNoteWriter from "../InteractiveNoteWriter";

interface SessionModalProps {
  patient: Patient;
  cryptoKey: CryptoKey;
  activeAppForNote: Appointment | null;
  onClose: () => void;
  onPatientUpdated: (p: Patient) => void;
  onSessionNoteAdded?: (note: SessionNote) => void;
}

export default function SessionModal({
  patient,
  cryptoKey,
  activeAppForNote,
  onClose,
  onPatientUpdated,
  onSessionNoteAdded,
}: SessionModalProps) {
  const [newSession, setNewSession] = useState({
    title: activeAppForNote
      ? `Notas de Sesión: ${activeAppForNote.notes || "Psicoterapia Individual"} (${activeAppForNote.date})`
      : "",
    content: "",
    date: activeAppForNote?.date || toISODateLocal(),
    durationMinutes: activeAppForNote?.durationMinutes || 60,
    evolutionScore: 5,
    tags: ""
  });

  const [addDiagnosis, setAddDiagnosis] = useState(false);
  const [diagnosticSearch, setDiagnosticSearch] = useState("");
  const [diagnosticCode, setDiagnosticCode] = useState("");
  const [diagnosticName, setDiagnosticName] = useState("");
  const [validatedWithTests, setValidatedWithTests] = useState(false);
  const [selectedTests, setSelectedTests] = useState<string[]>([]);
  const [diagnosticError, setDiagnosticError] = useState("");
  const [saving, setSaving] = useState(false);

  const getPatientPassedInstrumentDetails = () => {
    if (!patient.pastEvaluations) return [];
    return getPassedInstrumentDetails(patient.pastEvaluations);
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSession.title || !newSession.content) return;

    if (addDiagnosis) {
      if (!diagnosticCode) {
        setDiagnosticError("Por favor, selecciona un diagnóstico CIE-11 de la lista o introduce un código oficial.");
        return;
      }

      const matchingDiag = CIE11_DIAGNOSES.find(
        d => d.code.toLowerCase() === diagnosticCode.toLowerCase().trim()
      );

      if (!matchingDiag) {
        const suggestions = searchCIE11(diagnosticCode);
        const sugList = suggestions.map(s => `'${s.code}' (${s.name})`).slice(0, 2).join(" o ");
        const suggestionText = sugList ? `. ¿Quisiste decir ${sugList}?` : "";
        setDiagnosticError(`El código de diagnóstico "${diagnosticCode}" no es un código oficial CIE-11 reconocido${suggestionText}. Por favor, selecciona una sugerencia o introduce un código oficial.`);
        return;
      }

      if (validatedWithTests && selectedTests.length === 0) {
        setDiagnosticError("Has marcado que el diagnóstico se ha validado con pruebas. Por favor, selecciona al menos una de las pruebas que se han administrado.");
        return;
      }
    }

    setSaving(true);
    try {
      const sessionToSave = await saveEncryptedNote({
        patientId: patient.id,
        title: newSession.title,
        content: newSession.content,
        date: newSession.date,
        durationMinutes: newSession.durationMinutes,
        evolutionScore: newSession.evolutionScore,
        tags: newSession.tags,
      }, cryptoKey);

      if (onSessionNoteAdded) {
        onSessionNoteAdded(sessionToSave);
      }

      // Save diagnosis to patient if applicable
      if (addDiagnosis) {
        const matchingDiag = CIE11_DIAGNOSES.find(
          d => d.code.toLowerCase() === diagnosticCode.toLowerCase().trim()
        )!;

        const newDiag: PatientDiagnosis = {
          id: `diag-${Date.now()}`,
          code: matchingDiag.code,
          name: matchingDiag.name,
          validatedWithTests: validatedWithTests,
          testsAdministered: validatedWithTests ? selectedTests : [],
          date: toISODateLocal(),
          status: "activo",
          sessionNoteId: sessionToSave.id
        };

        const updatedPatient: Patient = {
          ...patient,
          diagnoses: [...(patient.diagnoses || []), newDiag]
        };
        localDB.savePatient(updatedPatient);
        onPatientUpdated(updatedPatient);
      }

      if (activeAppForNote) {
        const updatedApp: Appointment = {
          ...activeAppForNote,
          status: "completed",
          clinicalNoteId: sessionToSave.id
        };
        localDB.saveAppointment(updatedApp);
        createInvoiceForCompletedAppointment(updatedApp);

        const adherence = calculateAdherence(patient.id, localDB.getAppointments());
        if (adherence && !patient.adherenceManual && patient.adherence !== adherence) {
          localDB.savePatient({ ...patient, adherence });
        }

        localDB.addAuditLog({
          patientId: patient.id,
          patientName: patient.name,
          action: "nota_guardada",
          details: `Nota clínica redactada y cifrada (E2EE) vinculada a la sesión: ${newSession.title}${addDiagnosis ? ` con diagnóstico CIE-11 ${diagnosticCode}` : ""}`
        });

        const pendingNotif = localDB.getNotifications().find(n => n.id === `notif-pending-${activeAppForNote.id}`);
        if (pendingNotif) {
          localDB.saveNotification({ ...pendingNotif, status: "sent", message: `[COMPLETADA] ${pendingNotif.message}` });
        }
      } else {
        localDB.addAuditLog({
          patientId: patient.id,
          patientName: patient.name,
          action: "nota_guardada",
          details: `Nota clínica manual registrada y cifrada (E2EE): ${newSession.title}${addDiagnosis ? ` con diagnóstico CIE-11 ${diagnosticCode}` : ""}`
        });
      }

      onClose();
    } catch (err) {
      console.error(err);
      alert("Error al cifrar y guardar la nota clínica.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-modal-title"
      className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm"
    >
      <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-2xl p-4.5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3.5 max-h-[95vh] overflow-y-auto">
        <h3 id="session-modal-title" className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1 font-display">
          <Sparkles className="h-4.5 w-4.5 text-teal-600" />
          Registrar Nueva Sesión Clínica y Evolución (Cifrado E2EE)
        </h3>

        <form onSubmit={handleSaveSession} className="space-y-3.5">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2">
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Título de la Sesión</label>
              <input
                type="text"
                required
                value={newSession.title}
                onChange={(e) => setNewSession({ ...newSession, title: e.target.value })}
                placeholder="Ej. Sesión 4: Intervención en asertividad..."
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

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Notas Clínicas (Cifradas client-side)</label>
            <InteractiveNoteWriter
              value={newSession.content}
              onChange={(text) => setNewSession({ ...newSession, content: text })}
              placeholder="Comienza a redactar las notas de la evolución clínica..."
              aiConsent={patient?.aiProcessingConsent === true}
              patientId={patient.id}
            />
          </div>

          {/* Sección de Diagnóstico CIE-11 */}
          <div className="p-3 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Book className="h-4 w-4 text-indigo-500" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">¿Asociar Diagnóstico CIE-11 a esta sesión?</span>
              </div>
              <input
                type="checkbox"
                checked={addDiagnosis}
                onChange={(e) => {
                  setAddDiagnosis(e.target.checked);
                  if (!e.target.checked) {
                    setDiagnosticCode("");
                    setDiagnosticName("");
                    setDiagnosticSearch("");
                    setValidatedWithTests(false);
                    setSelectedTests([]);
                    setDiagnosticError("");
                  }
                }}
                className="h-4 w-4 text-teal-600 focus:ring-teal-500 border-slate-300 rounded cursor-pointer"
              />
            </div>

            {addDiagnosis && (
              <div className="space-y-3 pt-2 border-t border-slate-150 dark:border-slate-800">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <div className="md:col-span-2 relative">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Buscar o Introducir Código/Nombre</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={diagnosticSearch}
                        onChange={(e) => {
                          setDiagnosticSearch(e.target.value);
                          setDiagnosticCode(e.target.value);
                          setDiagnosticError("");
                        }}
                        placeholder="Ej: Ansiedad, Depresión, 6B00..."
                        className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-sans"
                      />
                      {diagnosticSearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setDiagnosticSearch("");
                            setDiagnosticCode("");
                            setDiagnosticName("");
                          }}
                          className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    {/* Dropdown with live search matches */}
                    {diagnosticSearch && !CIE11_DIAGNOSES.some(d => d.code.toLowerCase() === diagnosticCode.toLowerCase().trim()) && (
                      <div className="absolute left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md shadow-lg max-h-40 overflow-y-auto z-40 text-xs">
                        {searchCIE11(diagnosticSearch).slice(0, 5).map((diag) => (
                          <button
                            key={diag.code}
                            type="button"
                            onClick={() => {
                              setDiagnosticCode(diag.code);
                              setDiagnosticName(diag.name);
                              setDiagnosticSearch(`[${diag.code}] ${diag.name}`);
                              setDiagnosticError("");
                            }}
                            className="w-full text-left px-2.5 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 text-slate-700 dark:text-slate-300 flex items-center justify-between cursor-pointer border-b border-slate-100 dark:border-slate-850 last:border-b-0"
                          >
                            <span><strong className="font-mono">{diag.code}</strong> - {diag.name}</span>
                            <span className="text-[9px] text-slate-400 shrink-0">{diag.chapter}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Código Seleccionado</label>
                    <input
                      type="text"
                      disabled
                      value={diagnosticCode || "Ninguno"}
                      className="w-full px-2.5 py-1.5 border border-slate-150 dark:border-slate-800 rounded text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono font-bold"
                    />
                  </div>
                </div>

                {diagnosticError && (
                  <div className="p-2 bg-amber-50 dark:bg-amber-950/20 border border-amber-250 dark:border-amber-900/30 rounded text-[10px] text-amber-700 dark:text-amber-400 flex items-start gap-1.5 leading-normal">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                    <div className="w-full">
                      <p className="font-bold">Sugerencia de Búsqueda / Advertencia</p>
                      <p>{diagnosticError}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {searchCIE11(diagnosticSearch || "ansiedad").slice(0, 3).map((diag) => (
                          <button
                            key={`sug-${diag.code}`}
                            type="button"
                            onClick={() => {
                              setDiagnosticCode(diag.code);
                              setDiagnosticName(diag.name);
                              setDiagnosticSearch(`[${diag.code}] ${diag.name}`);
                              setDiagnosticError("");
                            }}
                            className="px-1.5 py-0.5 bg-white dark:bg-slate-850 border border-amber-200 dark:border-amber-800/65 rounded text-[9px] text-amber-800 dark:text-amber-300 font-bold hover:bg-amber-100 cursor-pointer"
                          >
                            Usar {diag.code}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Validated with tests SÍ / NO Selector */}
                <div className="space-y-1 bg-slate-100/50 dark:bg-slate-900/30 p-2 border border-slate-150 dark:border-slate-800 rounded">
                  <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                    ¿Se ha validado el diagnóstico con pruebas clínicas y tests psicológicos?
                  </label>
                  <div className="flex gap-4 text-xs font-semibold pt-0.5">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="validatedWithTests"
                        checked={validatedWithTests === true}
                        onChange={() => setValidatedWithTests(true)}
                        className="h-3.5 w-3.5 text-teal-600 focus:ring-teal-500 border-slate-300"
                      />
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">Sí, validado con pruebas</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="validatedWithTests"
                        checked={validatedWithTests === false}
                        onChange={() => {
                          setValidatedWithTests(false);
                          setSelectedTests([]);
                        }}
                        className="h-3.5 w-3.5 text-teal-600 focus:ring-teal-500 border-slate-300"
                      />
                      <span className="text-amber-600 dark:text-amber-400 font-bold">No (Diagnóstico pendiente de validar)</span>
                    </label>
                  </div>
                </div>

                {/* If validated, select tests administered */}
                {validatedWithTests && (
                  <div className="space-y-2 bg-slate-100/55 dark:bg-slate-900/35 p-2.5 border border-slate-150 dark:border-slate-800 rounded">
                    <span className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                      Pruebas y Tests Administrados (Selecciona al menos uno)
                    </span>
                    {getPatientPassedInstrumentDetails().length === 0 ? (
                      <div className="p-2.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-250 dark:border-amber-900/40 rounded text-[9.5px] text-amber-800 dark:text-amber-300 space-y-1">
                        <p className="font-bold flex items-center gap-1">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                          <span>Sin evaluaciones pasadas registradas</span>
                        </p>
                        <p className="leading-normal">
                          No se han encontrado pruebas o baremos marcados como <strong>"Pasado / Aplicado"</strong> en el historial clínico de este paciente.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] max-h-56 overflow-y-auto pr-1">
                        {getPatientPassedInstrumentDetails().map((testDetail) => {
                          const isChecked = selectedTests.includes(testDetail.name);
                          return (
                            <label key={`modal-${testDetail.name}`} className="flex items-start gap-1.5 p-2 border border-slate-200 dark:border-slate-800 rounded bg-white dark:bg-slate-900/40 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedTests([...selectedTests, testDetail.name]);
                                  } else {
                                    setSelectedTests(selectedTests.filter(t => t !== testDetail.name));
                                  }
                                }}
                                className="h-3.5 w-3.5 text-indigo-600 focus:ring-indigo-500 border-slate-350 rounded mt-0.5 shrink-0"
                              />
                              <div className="leading-tight">
                                <span className="font-semibold text-slate-850 dark:text-slate-200 block text-[10px]">
                                  {testDetail.name}
                                </span>
                                <div className="text-[8.5px] text-slate-400 flex flex-col gap-0.5 mt-0.5 font-mono">
                                  <span>Aplicado: {new Date(testDetail.date).toLocaleDateString("es-ES")}</span>
                                  {testDetail.scores && (
                                    <span className="text-teal-600 dark:text-teal-400 font-bold">Baremos: {testDetail.scores}</span>
                                  )}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1 bg-slate-50 dark:bg-slate-950/40 p-2 border border-slate-200 dark:border-slate-850 rounded">
              <div className="flex justify-between items-center">
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Puntuación de Evolución</label>
                <span className="text-[10px] font-bold text-teal-600 bg-teal-50 dark:bg-teal-950/40 px-1.5 py-0.2 rounded font-mono">
                  {newSession.evolutionScore}/10
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="10"
                value={newSession.evolutionScore}
                onChange={(e) => setNewSession({ ...newSession, evolutionScore: Number(e.target.value) })}
                className="w-full accent-teal-600 h-1 bg-slate-200 dark:bg-slate-850 rounded-full cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Etiquetas (Separadas por comas)</label>
              <input
                type="text"
                value={newSession.tags}
                onChange={(e) => setNewSession({ ...newSession, tags: e.target.value })}
                placeholder="Ansiedad, Autoestima, TCC"
                className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-1.5 pt-2 border-t border-slate-250 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded text-xs text-slate-600 hover:bg-slate-55"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white rounded text-xs font-semibold cursor-pointer"
            >
              {saving ? "Guardando…" : "Cifrar y Guardar Sesión"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
