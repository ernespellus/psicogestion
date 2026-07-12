import React, { useState, useEffect } from "react";
import { Sparkles, Brain, Check, Calendar, ArrowLeft, ArrowRight, AlertCircle, Award, Plus, Trash2 } from "lucide-react";
import { PastEvaluation, EvaluationResult } from "../types";
import { toISODateLocal } from "../utils/billing";
import { buildEvaluationSavePayload, buildRetestEvaluation } from "../utils/evaluations";
import { INSTRUMENTS, scoreToSeverity } from "../utils/instruments";

interface EvaluationWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (evaluation: Partial<PastEvaluation>) => void;
  initialEvaluation?: PastEvaluation | null;
  // "Marcar como aplicada" (PSI-19): initialStep=3 abre directo en resultados
  // con estado "pasado" y fecha de hoy, sin recorrer los pasos previos.
  initialStep?: number;
}

// Presets de instrumentos del catálogo único (PSI-17): sustituye a la lista
// propia que había aquí y a la divergente de PatientDetailsPage.tsx.
const COMMON_TESTS = Object.values(INSTRUMENTS).map(i => `${i.acronym} (${i.name})`);
const INSTRUMENT_ACRONYMS = Object.keys(INSTRUMENTS);

export default function EvaluationWizard({ isOpen, onClose, onSave, initialEvaluation, initialStep }: EvaluationWizardProps) {
  const [step, setStep] = useState(1);
  const [tests, setTests] = useState("");
  const [status, setStatus] = useState<"pendiente" | "pasado">("pendiente");
  const [observations, setObservations] = useState("");
  const [description, setDescription] = useState("");
  const [scores, setScores] = useState("");
  const [results, setResults] = useState<EvaluationResult[]>([]);
  const [date, setDate] = useState(() => toISODateLocal());
  // Vaciar resultados previos al volver a "pendiente" requiere opt-in explícito.
  const [clearResults, setClearResults] = useState(false);
  // Oferta de re-test tras guardar una "pasada" (PSI-19): guarda la fecha e
  // instrumentos de la evaluación recién aplicada mientras se muestra el diálogo.
  const [retestSource, setRetestSource] = useState<{ date: string; tests: string; patientId?: string } | null>(null);

  // ¿La evaluación cargada tenía ya resultados registrados? (protección contra
  // la pérdida silenciosa de datos al cambiar el estado a "pendiente").
  const hadResults = !!(initialEvaluation && (initialEvaluation.observations || initialEvaluation.description || initialEvaluation.scores || (initialEvaluation.results && initialEvaluation.results.length > 0)));

  useEffect(() => {
    if (initialEvaluation) {
      setTests(initialEvaluation.tests || "");
      setStatus(initialEvaluation.status || "pendiente");
      setObservations(initialEvaluation.observations || "");
      setDescription(initialEvaluation.description || "");
      setScores(initialEvaluation.scores || "");
      setResults(initialEvaluation.results || []);
      setDate(initialEvaluation.date || toISODateLocal());
      // If editing completed, default to step 1 but load values
      setStep(1);
      // "Marcar como aplicada" (PSI-19): directo al paso de resultados como
      // "pasado" y con fecha de hoy (misma regla que el botón "Pasado" del paso 2).
      if (initialStep === 3) {
        setStep(3);
        setStatus("pasado");
        setDate(toISODateLocal());
      }
    } else {
      // Reset
      setStep(1);
      setTests("");
      setStatus("pendiente");
      setObservations("");
      setDescription("");
      setScores("");
      setResults([]);
      setDate(toISODateLocal());
    }
    setClearResults(false);
    setRetestSource(null);
  }, [initialEvaluation, initialStep, isOpen]);

  if (!isOpen) return null;

  // Diálogo post-guardado "¿Programar re-test?" (PSI-19): la evaluación ya se
  // guardó; aquí solo se decide si se crea la pendiente futura.
  if (retestSource) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
        <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-md p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-1.5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
            <Calendar className="h-4.5 w-4.5 text-teal-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
              ¿Programar re-test?
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-350">
            Evaluación guardada. Puedes programar ahora la re-aplicación de los mismos
            instrumentos (<span className="font-semibold">{retestSource.tests}</span>) como
            una nueva evaluación pendiente.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {([4, 8, 12] as const).map(weeks => (
              <button
                key={weeks}
                type="button"
                onClick={() => handleScheduleRetest(weeks)}
                className="p-2.5 border border-slate-200 dark:border-slate-800 rounded-md text-center hover:bg-teal-50/55 hover:border-teal-300 dark:hover:bg-teal-950/20 dark:hover:border-teal-900 cursor-pointer transition-all"
              >
                <span className="font-bold text-[13px] block text-slate-800 dark:text-slate-200">{weeks} sem.</span>
                <span className="text-[9px] text-slate-400 font-mono">
                  {new Date(buildRetestEvaluation(retestSource, weeks).date + "T00:00:00").toLocaleDateString("es-ES")}
                </span>
              </button>
            ))}
          </div>
          <div className="flex justify-end pt-2.5 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 border border-slate-200 dark:border-slate-850 rounded text-xs text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-950"
            >
              No, cerrar
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleNext = () => {
    if (step === 1 && !tests.trim()) {
      return; // Require tests
    }
    if (step === 2 && status === "pendiente") {
      // If pending, we can save right away since observations/scores aren't needed!
      handleFinish();
      return;
    }
    setStep(prev => prev + 1);
  };

  const handleBack = () => {
    setStep(prev => Math.max(1, prev - 1));
  };

  const handleFinish = () => {
    // Conserva los resultados previos al volver a "pendiente", salvo vaciado explícito.
    const payload = buildEvaluationSavePayload(
      { date, tests, status, observations, description, scores, results },
      { hadResults, clearResults },
    );
    onSave({ id: initialEvaluation?.id, ...payload });
    // Ofrecer re-test (PSI-19) solo cuando la evaluación TRANSICIONA a "pasado"
    // (alta nueva aplicada o pendiente→pasado): re-guardar una ya aplicada no
    // debe re-preguntar ni permitir re-tests con fecha base antigua (ya vencidos).
    if (payload.status === "pasado" && initialEvaluation?.status !== "pasado") {
      setRetestSource({ date: payload.date, tests: payload.tests, patientId: initialEvaluation?.patientId });
      return;
    }
    onClose();
  };

  // Re-test programado (PSI-19): crea la pendiente futura con los mismos
  // instrumentos (nunca los resultados) y cierra el wizard.
  const handleScheduleRetest = (weeks: 4 | 8 | 12) => {
    if (!retestSource) return;
    onSave(buildRetestEvaluation(retestSource, weeks));
    onClose();
  };

  const selectTestPreset = (preset: string) => {
    if (tests.includes(preset)) return;
    setTests(prev => prev ? `${prev}, ${preset}` : preset);
  };

  const addResultRow = () => {
    setResults(prev => [...prev, { instrument: INSTRUMENT_ACRONYMS[0], rawScore: 0 }]);
  };

  const updateResultRow = (index: number, patch: Partial<EvaluationResult>) => {
    setResults(prev => prev.map((r, i) => {
      if (i !== index) return r;
      const updated = { ...r, ...patch };
      updated.severity = scoreToSeverity(updated.instrument, updated.rawScore);
      updated.maxScore = INSTRUMENTS[updated.instrument]?.maxScore;
      return updated;
    }));
  };

  const removeResultRow = (index: number) => {
    setResults(prev => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-lg p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 max-h-[90vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex justify-between items-center pb-2.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1.5">
            <Brain className="h-4.5 w-4.5 text-teal-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
              {initialEvaluation ? "Editar Evaluación Clínica" : "Nueva Evaluación Clínica (Wizard)"}
            </h3>
          </div>
          <span className="text-[10px] font-mono text-slate-400">
            Paso {step} de 3{status === "pendiente" && step === 2 ? " (el 3º se omite si queda pendiente)" : ""}
          </span>
        </div>

        {/* Progress Bar (3 pasos fijos; el 3º se omite en evaluaciones pendientes) */}
        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1 rounded-full overflow-hidden">
          <div
            className="bg-teal-600 h-1 transition-all duration-300"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>

        {/* Wizard Steps */}
        <div className="py-2 min-h-[180px]">
          {step === 1 && (
            <div className="space-y-3 animate-fade-in">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Fecha de Programación / Aplicación
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500 font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">
                  Pruebas o Instrumentos de Medida *
                </label>
                <textarea
                  required
                  rows={2}
                  value={tests}
                  onChange={(e) => setTests(e.target.value)}
                  placeholder="Ej. BDI-II, Entrevista Diagnóstica, SCL-90-R..."
                  className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500 font-sans"
                />
              </div>

              {/* Quick Preset Badges */}
              <div className="space-y-1">
                <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Baremos e Instrumentos comunes:</span>
                <div className="flex flex-wrap gap-1">
                  {COMMON_TESTS.map(t => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => selectTestPreset(t)}
                      className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-[9px] hover:bg-teal-50 hover:text-teal-600 dark:hover:bg-teal-950/40 rounded transition-colors"
                    >
                      + {t.split(" ")[0]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3.5 animate-fade-in">
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                Estado Actual de la Evaluación
              </label>
              
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setStatus("pendiente")}
                  className={`p-3.5 border rounded-md flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer transition-all ${
                    status === "pendiente"
                      ? "bg-teal-50/55 border-teal-300 text-teal-700 dark:bg-teal-950/20 dark:border-teal-900 dark:text-teal-300"
                      : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-600 dark:text-slate-350"
                  }`}
                >
                  <Calendar className="h-5 w-5 text-slate-400" />
                  <div className="space-y-0.5">
                    <span className="font-bold text-[11px] block">Pendiente</span>
                    <span className="text-[9px] text-slate-400">Programada para el futuro</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatus("pasado");
                    // Al aplicar una evaluación que estaba programada, la fecha por
                    // defecto pasa a ser la de aplicación real (hoy), no la programada.
                    if (initialEvaluation?.status === "pendiente") setDate(toISODateLocal());
                  }}
                  className={`p-3.5 border rounded-md flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer transition-all ${
                    status === "pasado"
                      ? "bg-teal-50/55 border-teal-300 text-teal-700 dark:bg-teal-950/20 dark:border-teal-900 dark:text-teal-300"
                      : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-600 dark:text-slate-350"
                  }`}
                >
                  <Award className="h-5 w-5 text-teal-600" />
                  <div className="space-y-0.5">
                    <span className="font-bold text-[11px] block">Pasado / Aplicado</span>
                    <span className="text-[9px] text-slate-400">Ya realizada, añadir datos</span>
                  </div>
                </button>
              </div>

              {status === "pendiente" && !hadResults && (
                <div className="p-2.5 bg-amber-55/10 dark:bg-amber-950/10 border border-amber-100 dark:border-amber-900/30 rounded-md text-[10px] text-amber-800 dark:text-amber-300 flex gap-1.5">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Si se guarda como Pendiente, la evaluación aparecerá como planificada y se omitirán observaciones y puntuaciones hasta que se realice.</span>
                </div>
              )}

              {/* Protección contra pérdida de datos: la evaluación ya tenía resultados */}
              {status === "pendiente" && hadResults && (
                <div className="p-2.5 bg-red-50/70 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 rounded-md text-[10px] text-red-800 dark:text-red-300 space-y-1.5">
                  <div className="flex gap-1.5">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      Esta evaluación <strong>ya tiene resultados registrados</strong> (observaciones, descripción o puntuaciones).
                      Al volver a "Pendiente" se <strong>conservarán</strong> salvo que marques lo contrario.
                    </span>
                  </div>
                  <label className="flex items-center gap-1.5 pl-5.5 cursor-pointer font-semibold">
                    <input
                      type="checkbox"
                      checked={clearResults}
                      onChange={(e) => setClearResults(e.target.checked)}
                      className="h-3 w-3 rounded accent-red-600"
                    />
                    <span>Vaciar también los resultados registrados (irreversible)</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {step === 3 && status === "pasado" && (
            <div className="space-y-3 animate-fade-in">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">
                  Fecha Real de Aplicación
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500 font-mono"
                />
                {initialEvaluation?.status === "pendiente" && (
                  <p className="text-[9px] text-slate-400 mt-0.5 italic">
                    Estaba programada para el {new Date(initialEvaluation.date).toLocaleDateString("es-ES")}; ajusta la fecha en la que se aplicó realmente.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">
                  Descripción General de la Evaluación
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ej. Evaluación de descarte ansioso-depresivo tras alta laboral."
                  className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">
                  Observaciones Clínicas y Conclusiones
                </label>
                <textarea
                  rows={2}
                  value={observations}
                  onChange={(e) => setObservations(e.target.value)}
                  placeholder="Ej. El paciente se muestra colaborador. Respuestas consistentes con clínica adaptativa..."
                  className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500 font-sans"
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">
                  Puntuaciones y Percentiles Obtenidos (texto libre)
                </label>
                <input
                  type="text"
                  value={scores}
                  onChange={(e) => setScores(e.target.value)}
                  placeholder="Ej. BAI: 18 (Ansiedad moderada), BDI-II: 12 (Normal)"
                  className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500 font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                    Resultados Estructurados (severidad automática)
                  </label>
                  <button
                    type="button"
                    onClick={addResultRow}
                    className="flex items-center gap-1 text-[10px] font-semibold text-teal-600 hover:text-teal-700"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Añadir resultado</span>
                  </button>
                </div>

                {results.length === 0 && (
                  <p className="text-[9px] text-slate-400 italic">Sin resultados estructurados. Opcional: complementa la severidad automática de las gráficas y alertas.</p>
                )}

                {results.map((r, index) => {
                  const severity = scoreToSeverity(r.instrument, r.rawScore);
                  const maxScore = INSTRUMENTS[r.instrument]?.maxScore;
                  return (
                    <div key={index} className="flex items-center gap-1.5">
                      <select
                        value={r.instrument}
                        onChange={(e) => updateResultRow(index, { instrument: e.target.value })}
                        className="flex-1 px-2 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-[10px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
                      >
                        {INSTRUMENT_ACRONYMS.map(acr => (
                          <option key={acr} value={acr}>{acr}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        max={maxScore}
                        value={r.rawScore}
                        onChange={(e) => updateResultRow(index, { rawScore: Number(e.target.value) })}
                        className="w-16 px-2 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-[10px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500 font-mono"
                      />
                      <span className="text-[9px] text-slate-400 w-8 shrink-0">/{maxScore}</span>
                      <span className={`text-[9px] font-semibold w-28 shrink-0 ${severity ? "text-teal-600" : "text-slate-400"}`}>
                        {severity || "—"}
                      </span>
                      <button type="button" onClick={() => removeResultRow(index)} className="text-slate-300 hover:text-red-500 shrink-0">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex justify-between items-center pt-2.5 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 border border-slate-200 dark:border-slate-850 rounded text-xs text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-950"
          >
            Cancelar
          </button>

          <div className="flex gap-1.5">
            {step > 1 && (
              <button
                type="button"
                onClick={handleBack}
                className="px-2.5 py-1.5 border border-slate-250 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-950 text-slate-700 dark:text-slate-300 rounded text-xs flex items-center gap-1 font-medium"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>Atrás</span>
              </button>
            )}

            {step < (status === "pasado" ? 3 : 2) ? (
              <button
                type="button"
                onClick={handleNext}
                disabled={step === 1 && !tests.trim()}
                className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white rounded text-xs flex items-center gap-1 font-semibold"
              >
                <span>Siguiente</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded text-xs flex items-center gap-1 font-semibold"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Finalizar y Guardar</span>
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
