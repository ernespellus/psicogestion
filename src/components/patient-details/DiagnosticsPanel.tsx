import React, { useState } from "react";
import { ShieldCheck, AlertTriangle, Check, Star, Lightbulb } from "lucide-react";
import { localDB } from "../../utils/localDB";
import { toISODateLocal } from "../../utils/billing";
import { getPassedInstrumentDetails } from "../../utils/evaluations";
import { Patient, PatientDiagnosis } from "../../types";
import InterventionsModal from "./InterventionsModal";

interface DiagnosticsPanelProps {
  patient: Patient;
  onPatientUpdated: (p: Patient) => void;
}

export default function DiagnosticsPanel({ patient, onPatientUpdated }: DiagnosticsPanelProps) {
  const [validatingDiagId, setValidatingDiagId] = useState<string | null>(null);
  const [inlineSelectedTests, setInlineSelectedTests] = useState<string[]>([]);
  const [interventionsModalOpen, setInterventionsModalOpen] = useState(false);
  const [interventionsDiagFilter, setInterventionsDiagFilter] = useState<PatientDiagnosis[]>([]);

  const getPatientPassedInstrumentDetails = () => {
    if (!patient.pastEvaluations) return [];
    return getPassedInstrumentDetails(patient.pastEvaluations);
  };

  const handleInlineValidate = (diagId: string) => {
    if (inlineSelectedTests.length === 0) {
      alert("Por favor, selecciona al menos una de las pruebas administradas para validar el diagnóstico.");
      return;
    }

    const updatedDiagnoses = patient.diagnoses?.map(d => {
      if (d.id === diagId) {
        return {
          ...d,
          validatedWithTests: true,
          testsAdministered: inlineSelectedTests
        };
      }
      return d;
    });

    const updatedPatient: Patient = {
      ...patient,
      diagnoses: updatedDiagnoses
    };

    localDB.savePatient(updatedPatient);
    onPatientUpdated(updatedPatient);
    setValidatingDiagId(null);
    setInlineSelectedTests([]);
  };

  const handleSetDiagnosisStatus = (diagId: string, status: "activo" | "remision" | "resuelto") => {
    const diag = patient.diagnoses?.find(d => d.id === diagId);
    if (!diag) return;
    const updatedPatient: Patient = {
      ...patient,
      diagnoses: patient.diagnoses?.map(d => d.id === diagId
        ? { ...d, status, closedDate: status === "activo" ? undefined : toISODateLocal() }
        : d),
    };
    localDB.savePatient(updatedPatient);
    onPatientUpdated(updatedPatient);
  };

  const handleTogglePrimaryDiagnosis = (diagId: string) => {
    const willBePrimary = !patient.diagnoses?.find(d => d.id === diagId)?.isPrimary;
    const updatedPatient: Patient = {
      ...patient,
      diagnoses: patient.diagnoses?.map(d => ({ ...d, isPrimary: d.id === diagId ? willBePrimary : false })),
    };
    localDB.savePatient(updatedPatient);
    onPatientUpdated(updatedPatient);
  };

  const diagnoses = patient.diagnoses || [];

  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3">
      <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800/60">
        <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5 font-display">
          <ShieldCheck className="h-4 w-4 text-indigo-600" />
          Diagnósticos CIE-11
        </h3>
      </div>

      <div className="space-y-2.5">
        {diagnoses.length === 0 ? (
          <p className="text-[11px] text-slate-400 italic">
            No hay diagnósticos registrados para este paciente. Puedes asociar un diagnóstico CIE-11 al registrar una sesión clínica.
          </p>
        ) : (
          diagnoses.map((diag) => {
            const isPending = !diag.validatedWithTests;
            const isInlineValidating = validatingDiagId === diag.id;
            const lifecycleStatus = diag.status || "activo";

            return (
              <div key={diag.id} className="p-2.5 rounded border border-slate-150 dark:border-slate-850 bg-slate-50/50 dark:bg-slate-950/20 space-y-2">
                <div className="flex items-start justify-between gap-1.5">
                  <div className="w-full">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleTogglePrimaryDiagnosis(diag.id)}
                        title={diag.isPrimary ? "Diagnóstico principal (clic para desmarcar)" : "Marcar como diagnóstico principal"}
                        className="cursor-pointer shrink-0"
                      >
                        <Star className={`h-3.5 w-3.5 ${diag.isPrimary ? "fill-amber-400 text-amber-500" : "text-slate-300 dark:text-slate-700"}`} />
                      </button>
                      <span className="text-[10px] font-mono font-bold bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 px-1.5 py-0.2 rounded shrink-0">
                        {diag.code}
                      </span>
                      <h4 className="font-bold text-slate-800 dark:text-slate-100 text-[11px] leading-tight">
                        {diag.name}
                      </h4>
                      <select
                        value={lifecycleStatus}
                        onChange={(e) => handleSetDiagnosisStatus(diag.id, e.target.value as any)}
                        className={`ml-auto text-[9px] font-bold px-1.5 py-0.5 rounded border cursor-pointer ${
                          lifecycleStatus === "activo"
                            ? "bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900/40"
                            : lifecycleStatus === "remision"
                              ? "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900/40"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        <option value="activo">Activo</option>
                        <option value="remision">En remisión</option>
                        <option value="resuelto">Resuelto</option>
                      </select>
                    </div>
                    <span className="text-[9px] text-slate-400 block mt-0.5 font-mono">
                      Registrado el {new Date(diag.date).toLocaleDateString("es-ES")}
                      {diag.closedDate && ` • Cerrado el ${new Date(diag.closedDate).toLocaleDateString("es-ES")}`}
                    </span>
                  </div>
                </div>

                {/* Status Badge */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-850/60">
                  {isPending ? (
                    <div className="flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-bold bg-amber-50 dark:bg-amber-950/30 px-1.5 py-0.5 rounded">
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      <span>Diagnóstico pendiente de validar</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/30 px-1.5 py-0.5 rounded">
                      <Check className="h-3 w-3 shrink-0" />
                      <span>Validado con pruebas</span>
                    </div>
                  )}

                  {isPending && !isInlineValidating && (
                    <button
                      type="button"
                      onClick={() => {
                        setValidatingDiagId(diag.id);
                        setInlineSelectedTests([]);
                      }}
                      className="text-[10px] text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 font-bold underline cursor-pointer"
                    >
                      Validar ahora
                    </button>
                  )}
                </div>

                {/* Inline Validation form */}
                {isInlineValidating && (
                  <div className="pt-2 border-t border-indigo-100 dark:border-indigo-950/40 space-y-2">
                    <span className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                      Selecciona las pruebas administradas:
                    </span>
                    {getPatientPassedInstrumentDetails().length === 0 ? (
                      <div className="p-2.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-250 dark:border-amber-900/40 rounded text-[9.5px] text-amber-800 dark:text-amber-300 space-y-1">
                        <p className="font-bold flex items-center gap-1 text-[9.5px]">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                          <span>Sin evaluaciones pasadas registradas</span>
                        </p>
                        <p className="leading-normal">
                          No se han encontrado pruebas o baremos marcados como <strong>"Pasado / Aplicado"</strong> en el historial clínico de este paciente.
                        </p>
                        <p className="leading-normal font-medium text-slate-500 dark:text-slate-400">
                          Primero debes registrar una evaluación como "Pasado" en la pestaña de Evaluaciones para poder validar el diagnóstico con esas pruebas.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-1.5 text-[10px] max-h-48 overflow-y-auto pr-1">
                        {getPatientPassedInstrumentDetails().map((testDetail) => {
                          const isChecked = inlineSelectedTests.includes(testDetail.name);
                          return (
                            <label key={`inline-${testDetail.name}`} className="flex items-start gap-1.5 p-1.5 border border-slate-100 dark:border-slate-800 rounded bg-white dark:bg-slate-900/40 cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setInlineSelectedTests([...inlineSelectedTests, testDetail.name]);
                                  } else {
                                    setInlineSelectedTests(inlineSelectedTests.filter(t => t !== testDetail.name));
                                  }
                                }}
                                className="h-3.5 w-3.5 text-indigo-600 focus:ring-indigo-500 border-slate-300 rounded mt-0.5 shrink-0"
                              />
                              <div className="leading-tight">
                                <span className="font-semibold text-slate-850 dark:text-slate-200">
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

                    <div className="flex justify-end gap-1.5 pt-1.5">
                      <button
                        type="button"
                        onClick={() => setValidatingDiagId(null)}
                        className="px-2 py-1 border border-slate-200 dark:border-slate-800 rounded text-[9px] text-slate-500"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={getPatientPassedInstrumentDetails().length === 0}
                        onClick={() => handleInlineValidate(diag.id)}
                        className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded text-[9px] font-bold"
                      >
                        Confirmar
                      </button>
                    </div>
                  </div>
                )}

                {/* Render tests administered if validated */}
                {!isPending && diag.testsAdministered && diag.testsAdministered.length > 0 && (
                  <div className="mt-1 bg-white dark:bg-slate-900/40 p-1.5 rounded border border-slate-100 dark:border-slate-850">
                    <span className="text-[9px] font-bold text-slate-400 block uppercase tracking-wider">
                      Pruebas Administradas:
                    </span>
                    <ul className="list-disc list-inside text-[9.5px] text-slate-600 dark:text-slate-300 space-y-0.5 mt-0.5 font-sans leading-tight pl-0.5">
                      {diag.testsAdministered.map((test, index) => (
                        <li key={index} className="truncate" title={test}>
                          {test}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* Chip: Ver intervenciones con evidencia — visible cuando hay diagnósticos activos */}
        {diagnoses.filter(d => d.status === "activo" || !d.status).length > 0 && (
          <button
            type="button"
            onClick={() => {
              setInterventionsDiagFilter(diagnoses.filter(d => d.status === "activo" || !d.status));
              setInterventionsModalOpen(true);
            }}
            className="w-full mt-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded border-2 border-dashed border-teal-300 dark:border-teal-700 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 cursor-pointer transition-colors text-[11px] font-bold"
          >
            <Lightbulb className="h-4 w-4" />
            Ver intervenciones con evidencia empírica
          </button>
        )}
      </div>

      {interventionsModalOpen && interventionsDiagFilter.length > 0 && (
        <InterventionsModal
          patient={patient}
          diagnoses={interventionsDiagFilter}
          onClose={() => setInterventionsModalOpen(false)}
          onPatientUpdated={onPatientUpdated}
        />
      )}
    </div>
  );
}
