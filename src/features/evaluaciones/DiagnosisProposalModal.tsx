/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Propuesta de diagnóstico CIE-11 desde la evaluación guiada (cierre del proceso).
// El código viene prefijado por la hipótesis (`cie11Code` declarado en knowledge/,
// validado en compilación — ADR-18) pero el clínico SIEMPRE confirma o lo cambia:
// el registro nunca es automático. Reutiliza la misma validación contra el catálogo
// `CIE11_DIAGNOSES` que el modal de sesión de PatientDetailsPage.

import React, { useState } from "react";
import { Stethoscope, X } from "lucide-react";
import { Patient, PatientDiagnosis } from "../../types";
import { CIE11_DIAGNOSES, searchCIE11 } from "../../utils/cie11";
import { toISODateLocal } from "../../utils/billing";
import { localDB } from "../../utils/localDB";

export interface DiagnosisProposalPrefill {
  /** Código CIE-11 sugerido (puede faltar si la hipótesis no declara `cie11Code`). */
  code?: string;
  hypothesisLabel: string;
  score: number;
  /** Instrumentos administrados en el recorrido, preseleccionados como validación. */
  testsAdministered: string[];
}

interface DiagnosisProposalModalProps {
  patient: Patient;
  prefill: DiagnosisProposalPrefill;
  onSaved: (patient: Patient) => void;
  onClose: () => void;
}

export default function DiagnosisProposalModal({ patient, prefill, onSaved, onClose }: DiagnosisProposalModalProps) {
  const [code, setCode] = useState(prefill.code ?? "");
  const [selectedTests, setSelectedTests] = useState<string[]>(prefill.testsAdministered);
  const [error, setError] = useState<string | null>(null);

  const matching = CIE11_DIAGNOSES.find(d => d.code.toLowerCase() === code.toLowerCase().trim());

  const handleSave = () => {
    if (!matching) {
      const suggestions = searchCIE11(code).slice(0, 2).map(s => `'${s.code}' (${s.name})`).join(" o ");
      setError(`El código "${code}" no es un código CIE-11 del catálogo${suggestions ? `. ¿Quisiste decir ${suggestions}?` : "."}`);
      return;
    }

    const newDiag: PatientDiagnosis = {
      id: `diag-${Date.now()}`,
      code: matching.code,
      name: matching.name,
      validatedWithTests: selectedTests.length > 0,
      testsAdministered: selectedTests,
      date: toISODateLocal(),
      status: "activo",
    };

    const updated: Patient = { ...patient, diagnoses: [...(patient.diagnoses || []), newDiag] };
    localDB.savePatient(updated);

    // Auditoría sin datos clínicos libres: código + hipótesis de origen + score.
    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "diagnostico_registrado_desde_evaluacion",
      details: `Diagnóstico CIE-11 ${matching.code} (${matching.name}) registrado desde evaluación guiada — hipótesis "${prefill.hypothesisLabel}" (${prefill.score}%), validado con: ${selectedTests.join(", ") || "sin pruebas"}.`,
    });

    onSaved(updated);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[60] backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-md p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3.5">
        <div className="flex justify-between items-center pb-2.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1.5">
            <Stethoscope className="h-4.5 w-4.5 text-teal-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Registrar diagnóstico CIE-11</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
          Propuesta derivada de la hipótesis <strong>{prefill.hypothesisLabel}</strong> ({prefill.score}%).
          El sistema sugiere; la decisión clínica final es tuya — revisa o cambia el código antes de guardar.
        </p>

        <div className="space-y-1">
          <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Código CIE-11</label>
          <input
            type="text"
            value={code}
            onChange={e => { setCode(e.target.value); setError(null); }}
            placeholder="Ej. 6A70"
            className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500 font-mono"
          />
          {matching ? (
            <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">{matching.code} — {matching.name}</p>
          ) : code.trim() !== "" ? (
            <p className="text-[10px] text-amber-600 dark:text-amber-400">Código no reconocido en el catálogo.</p>
          ) : null}
        </div>

        {prefill.testsAdministered.length > 0 && (
          <div className="space-y-1">
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
              Validado con pruebas administradas
            </label>
            <div className="flex flex-wrap gap-1.5">
              {prefill.testsAdministered.map(test => {
                const active = selectedTests.includes(test);
                return (
                  <button
                    key={test}
                    type="button"
                    onClick={() => setSelectedTests(prev => active ? prev.filter(t => t !== test) : [...prev, test])}
                    className={`px-2.5 py-1 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                      active
                        ? "bg-teal-600 text-white border-teal-600"
                        : "bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {test}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {error && (
          <p className="text-[10px] text-red-600 dark:text-red-400 font-semibold leading-snug">{error}</p>
        )}

        <div className="flex justify-end gap-2 pt-2.5 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 border border-slate-200 dark:border-slate-850 rounded text-xs text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-950 cursor-pointer"
          >
            Ahora no
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={code.trim() === ""}
            className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white rounded text-xs font-semibold cursor-pointer"
          >
            Registrar diagnóstico
          </button>
        </div>
      </div>
    </div>
  );
}
