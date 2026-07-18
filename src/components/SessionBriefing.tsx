/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Modal "Preparar sesión" (PSI-29): briefing pre-sesión calculado al abrir,
// SIN persistencia. Este componente solo llama a `buildBriefing` (lógica pura
// en `src/utils/briefing.ts`) y pinta el resultado — cero lógica de negocio
// aquí. El contenido descifrado de la última nota vive solo en el estado de
// este componente y se descarta al cerrar el modal (nunca se guarda).

import React, { useEffect, useState } from "react";
import {
  X,
  FileText,
  TrendingUp,
  TrendingDown,
  Minus,
  Target,
  ClipboardList,
  AlertTriangle,
  Loader2,
  ShieldAlert,
  BookOpen,
} from "lucide-react";
import { localDB } from "../utils/localDB";
import { decryptText } from "../utils/crypto";
import { toISODateLocal } from "../utils/billing";
import { buildBriefing, Briefing } from "../utils/briefing";

interface SessionBriefingProps {
  patientId: string;
  cryptoKey: CryptoKey | null;
  onClose: () => void;
}

const TREND_LABEL: Record<NonNullable<Briefing["evolution"]["trend"]>, string> = {
  mejora: "Mejora",
  empeora: "Empeora",
  estable: "Estable",
};

export default function SessionBriefing({ patientId, cryptoKey, onClose }: SessionBriefingProps) {
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [decrypting, setDecrypting] = useState(false);
  const [decryptError, setDecryptError] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const patient = localDB.getPatients().find(p => p.id === patientId);
      if (!patient) {
        if (!cancelled) setLoaded(true);
        return;
      }

      const notes = localDB.getSessionNotes().filter(n => n.patientId === patientId);
      const invoices = localDB.getInvoices().filter(i => i.patientId === patientId);
      const todayISO = toISODateLocal(new Date());
      const lastNote = [...notes].sort((a, b) => b.date.localeCompare(a.date))[0];
      const emaEntries = localDB.getEmaEntries(patientId);

      let decryptedLastNoteContent: string | null = null;
      if (lastNote) {
        if (!lastNote.encrypted) {
          decryptedLastNoteContent = lastNote.content;
        } else if (cryptoKey && lastNote.iv) {
          setDecrypting(true);
          try {
            decryptedLastNoteContent = await decryptText(lastNote.content, lastNote.iv, cryptoKey);
          } catch {
            if (!cancelled) setDecryptError(true);
          } finally {
            if (!cancelled) setDecrypting(false);
          }
        }
      }

      if (cancelled) return;
      setBriefing(buildBriefing({
        patient,
        notes,
        invoices,
        decryptedLastNoteContent,
        todayISO,
        emaEntries,
        emaConfig: patient.emaConfig,
      }));
      setLoaded(true);
    }

    load();
    return () => { cancelled = true; };
    // El contenido descifrado NUNCA se persiste: vive solo en este estado y
    // se descarta al desmontar el modal (cierre) o al cambiar de paciente.
  }, [patientId, cryptoKey]);

  const trendIcon = (trend: Briefing["evolution"]["trend"]) => {
    if (trend === "mejora") return <TrendingUp className="h-4 w-4 text-emerald-500" />;
    if (trend === "empeora") return <TrendingDown className="h-4 w-4 text-red-500" />;
    if (trend === "estable") return <Minus className="h-4 w-4 text-slate-400" />;
    return null;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-fadeIn">
      <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border border-white/30 dark:border-slate-700/50 p-6 rounded-3xl shadow-2xl w-full max-w-lg animate-scaleIn max-h-[92vh] overflow-y-auto space-y-5">
        <div className="flex justify-between items-start gap-3">
          <div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">Preparar sesión</h3>
            <p className="text-sm text-slate-500">{briefing?.patientName || "Cargando..."}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
            title="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!loaded || !briefing ? (
          <div className="py-10 flex items-center justify-center text-slate-400 gap-2">
            <Loader2 className="h-5 w-5 animate-spin" /> Cargando briefing...
          </div>
        ) : (
          <>
            {/* Última nota */}
            <section className="p-4 bg-slate-50/70 dark:bg-slate-800/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/40 space-y-2">
              <h4 className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5" /> Última nota
              </h4>
              {!briefing.lastNote ? (
                <p className="text-[11px] text-slate-400 italic">Sin notas previas registradas.</p>
              ) : (
                <div className="space-y-1">
                  <p className="text-xs text-slate-500">
                    {new Date(briefing.lastNote.date).toLocaleDateString("es-ES")} · {briefing.lastNote.title} · Evolución {briefing.lastNote.evolutionScore}/10
                  </p>
                  {decrypting ? (
                    <p className="text-[11px] text-slate-400 italic flex items-center gap-1.5"><Loader2 className="h-3 w-3 animate-spin" /> Descifrando...</p>
                  ) : decryptError ? (
                    <p className="text-[11px] text-red-500 italic">No se pudo descifrar la nota (clave maestra incorrecta).</p>
                  ) : briefing.lastNote.summary === null ? (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 italic">Desbloquea la consulta con la clave maestra para ver el contenido cifrado.</p>
                  ) : (
                    <p className="text-sm text-slate-700 dark:text-slate-200 leading-snug whitespace-pre-wrap">{briefing.lastNote.summary}</p>
                  )}
                </div>
              )}
            </section>

            {/* Evolución reciente */}
            <section className="p-4 bg-slate-50/70 dark:bg-slate-800/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/40 space-y-2">
              <h4 className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5" /> Evolución reciente
              </h4>
              {briefing.evolution.recentScores.length === 0 ? (
                <p className="text-[11px] text-slate-400 italic">Sin puntuaciones de evolución registradas.</p>
              ) : (
                <div className="flex items-center gap-3">
                  <span className="text-sm text-slate-700 dark:text-slate-200">
                    {briefing.evolution.recentScores.join(" → ")}
                  </span>
                  {briefing.evolution.trend ? (
                    <span className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {trendIcon(briefing.evolution.trend)}
                      {TREND_LABEL[briefing.evolution.trend]} ({briefing.evolution.delta! > 0 ? "+" : ""}{briefing.evolution.delta})
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400 italic">Historial insuficiente para calcular tendencia.</span>
                  )}
                </div>
              )}
            </section>

            {/* Objetivos del plan */}
            <section className="p-4 bg-slate-50/70 dark:bg-slate-800/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/40 space-y-2">
              <h4 className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Target className="h-3.5 w-3.5" /> Objetivos del plan
              </h4>
              {briefing.objectives.items.length === 0 ? (
                <p className="text-[11px] text-slate-400 italic">Sin objetivos de tratamiento registrados.</p>
              ) : (
                <>
                  <p className="text-xs text-slate-500">
                    {briefing.objectives.achieved}/{briefing.objectives.items.length} logrados · {briefing.objectives.inProgress} en curso · {briefing.objectives.pending} pendientes
                  </p>
                  <ul className="space-y-1">
                    {briefing.objectives.items.map(o => (
                      <li key={o.id} className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          o.status === "logrado" ? "bg-emerald-500" : o.status === "en_curso" ? "bg-amber-500" : "bg-slate-300"
                        }`} />
                        {o.text}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            {/* Evaluaciones pendientes / vencidas */}
            <section className="p-4 bg-slate-50/70 dark:bg-slate-800/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/40 space-y-2">
              <h4 className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <ClipboardList className="h-3.5 w-3.5" /> Evaluaciones pendientes
              </h4>
              {briefing.evaluations.overdue.length === 0 && briefing.evaluations.upcoming.length === 0 ? (
                <p className="text-[11px] text-slate-400 italic">Sin evaluaciones pendientes.</p>
              ) : (
                <ul className="space-y-1">
                  {briefing.evaluations.overdue.map(e => (
                    <li key={e.id} className="text-xs text-red-600 dark:text-red-400 font-semibold flex items-center gap-2">
                      <AlertTriangle className="h-3 w-3 shrink-0" /> Vencida ({new Date(e.date).toLocaleDateString("es-ES")}) — {e.tests}
                    </li>
                  ))}
                  {briefing.evaluations.upcoming.map(e => (
                    <li key={e.id} className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                      Programada ({new Date(e.date).toLocaleDateString("es-ES")}) — {e.tests}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* EMA: diario entre sesiones (PSI-34) */}
            {briefing.ema.weekEntries.length > 0 && (
              <section className="p-4 bg-slate-50/70 dark:bg-slate-800/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/40 space-y-2">
                <h4 className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5" /> EMA — Semana
                  {briefing.ema.hasAlert && (
                    <span className="ml-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-red-100 text-red-600 text-[10px] font-semibold">
                      <AlertTriangle className="h-3 w-3" />
                      {briefing.ema.streakDays} días bajo umbral
                    </span>
                  )}
                </h4>
                <div className="flex items-center gap-3">
                  <div className="flex gap-1">
                    {briefing.ema.weekEntries.map(e => {
                      const isBad = e.mood <= 4;
                      return (
                        <div
                          key={e.date}
                          className={`w-6 h-6 rounded text-[10px] font-bold flex items-center justify-center ${
                            isBad ? "bg-red-100 text-red-600" : "bg-emerald-100 text-emerald-600"
                          }`}
                          title={`${e.date}: ánimo ${e.mood}/10${e.anxiety !== undefined ? `, ansiedad ${e.anxiety}/10` : ""}`}
                        >
                          {e.mood}
                        </div>
                      );
                    })}
                  </div>
                  {briefing.ema.moodAvg !== null && (
                    <span className="text-xs text-slate-500">
                      Media: <strong>{briefing.ema.moodAvg}</strong>/10
                    </span>
                  )}
                </div>
                {briefing.ema.hasAlert && (
                  <p className="text-[11px] text-red-600 dark:text-red-400 italic">
                    El paciente acumula {briefing.ema.streakDays} días consecutivos por debajo del umbral.
                  </p>
                )}
              </section>
            )}

            {/* Avisos */}
            <section className="p-4 bg-slate-50/70 dark:bg-slate-800/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/40 space-y-2">
              <h4 className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5" /> Avisos
              </h4>
              {!briefing.alerts.clinicalDecline && briefing.alerts.unpaidInvoices.length === 0 ? (
                <p className="text-[11px] text-slate-400 italic">Sin avisos.</p>
              ) : (
                <ul className="space-y-1">
                  {briefing.alerts.clinicalDecline && (
                    <li className="text-xs text-red-600 dark:text-red-400 font-semibold flex items-center gap-2">
                      <AlertTriangle className="h-3 w-3 shrink-0" /> Deterioro clínico: caída de evolución ≥3 puntos respecto a la sesión anterior.
                    </li>
                  )}
                  {briefing.alerts.unpaidInvoices.map(i => (
                    <li key={i.id} className="text-xs text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-2">
                      <AlertTriangle className="h-3 w-3 shrink-0" /> Factura {i.invoiceNumber} {i.status === "overdue" ? "vencida" : "pendiente de pago"} ({i.total.toFixed(2)}€).
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        <button onClick={onClose} className="w-full text-sm font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer">
          Cerrar
        </button>
      </div>
    </div>
  );
}
