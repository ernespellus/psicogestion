import React from "react";
import { AlertTriangle } from "lucide-react";
import { localDB } from "../../utils/localDB";
import { findDiagnosesValidatedByEvaluation } from "../../utils/evaluations";
import { Patient, PastEvaluation, PatientDiagnosis } from "../../types";

interface DeleteEvaluationModalProps {
  deletingEvaluation: PastEvaluation;
  patient: Patient;
  onClose: () => void;
  onConfirmed: () => void;
}

export default function DeleteEvaluationModal({ deletingEvaluation, patient, onClose, onConfirmed }: DeleteEvaluationModalProps) {
  const linkedDiagnoses = findDiagnosesValidatedByEvaluation(deletingEvaluation, patient.diagnoses || []);

  const handleConfirm = () => {
    const updatedPatient: Patient = {
      ...patient,
      pastEvaluations: (patient.pastEvaluations || []).filter(e => e.id !== deletingEvaluation.id)
    };

    localDB.savePatient(updatedPatient);

    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "evaluacion_eliminada",
      details: `Evaluación eliminada (${deletingEvaluation.status}) del ${deletingEvaluation.date}: ${deletingEvaluation.tests}.`,
    });

    onConfirmed();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-md p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3.5">
        <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
          <AlertTriangle className="h-5 w-5" />
          <h3 className="text-sm font-bold">Eliminar evaluación</h3>
        </div>
        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          Vas a eliminar la evaluación del <strong>{new Date(deletingEvaluation.date).toLocaleDateString("es-ES")}</strong>
          {" "}({deletingEvaluation.tests || "sin instrumentos"}).
        </p>

        {linkedDiagnoses.length > 0 && (
          <div className="p-2.5 bg-red-50/80 dark:bg-red-950/25 border border-red-200 dark:border-red-900/40 rounded-md text-[10.5px] text-red-800 dark:text-red-300 space-y-1">
            <p className="font-bold">⚠ Hay diagnósticos validados con pruebas de esta evaluación:</p>
            <ul className="list-disc pl-4 space-y-0.5">
              {linkedDiagnoses.map(d => (
                <li key={d.id}><span className="font-mono font-bold">{d.code}</span> — {d.name}</li>
              ))}
            </ul>
            <p>Su validación quedará apuntando a pruebas que ya no constan en el expediente.</p>
          </div>
        )}

        <div className="flex justify-end gap-1.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-950 cursor-pointer transition-all"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-md text-xs font-semibold cursor-pointer transition-colors"
          >
            Eliminar evaluación
          </button>
        </div>
      </div>
    </div>
  );
}
