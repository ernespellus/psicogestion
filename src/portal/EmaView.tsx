/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Vista del portal para `purpose:"ema"` (PSI-34): check-in diario del paciente,
// sin login. Mismo patrón que `AssessmentView.tsx`: fetch plano, sin cliente
// Supabase, sin cabecera de autorización — el token ES la autorización.
//
// Seguridad RGPD: esta vista NUNCA muestra datos clínicos al paciente.
// El free_text se envía al profesional y NUNCA se refleja en la respuesta.

import { useEffect, useState } from "react";

type EmaItem = {
  id: string;
  type: "mood" | "sleep" | "anxiety" | "free_text";
  label: string;
  min?: number;
  max?: number;
  required?: boolean;
};

type LoadState =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "ready"; firstName: string; items: EmaItem[]; moodThreshold: number; anxietyThreshold: number }
  | { kind: "done"; firstName: string };

function getTodayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function EmaView({ token }: { token: string }) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [mood, setMood] = useState<number | null>(null);
  const [sleep, setSleep] = useState<string>("");
  const [anxiety, setAnxiety] = useState<number | null>(null);
  const [freeText, setFreeText] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!token) {
        setState({ kind: "unavailable" });
        return;
      }
      try {
        const resp = await fetch(`/api/portal/ema/${encodeURIComponent(token)}`);
        const body = await resp.json().catch(() => ({}));
        if (cancelled) return;
        if (resp.ok && body.state === "valid" && body.items) {
          setState({
            kind: "ready",
            firstName: body.firstName || "",
            items: body.items,
            moodThreshold: body.moodThreshold ?? 4,
            anxietyThreshold: body.anxietyThreshold ?? 7,
          });
        } else {
          setState({ kind: "unavailable" });
        }
      } catch {
        if (!cancelled) setState({ kind: "unavailable" });
      }
    }
    load();
    return () => { cancelled = true; };
  }, [token]);

  async function submit() {
    if (state.kind !== "ready" || submitting) return;
    if (mood === null) return;
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        mood,
        date: getTodayISO(),
      };
      if (sleep !== "") payload.sleep = parseFloat(sleep) || 0;
      if (anxiety !== null) payload.anxiety = anxiety;
      if (freeText.trim()) payload.freeText = freeText.trim().slice(0, 500);

      const resp = await fetch(`/api/portal/ema/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await resp.json().catch(() => ({}));
      if (resp.ok && body.state === "ok") {
        setState({ kind: "done", firstName: state.firstName });
      } else {
        setState({ kind: "unavailable" });
      }
    } catch {
      setState({ kind: "unavailable" });
    } finally {
      setSubmitting(false);
    }
  }

  if (state.kind === "loading") {
    return <p className="text-slate-500">Cargando...</p>;
  }

  if (state.kind === "unavailable") {
    return (
      <div>
        <h1 className="text-xl font-semibold text-slate-800 mb-4">Diario no disponible</h1>
        <p className="text-slate-600">
          Este enlace ya no está disponible. Contacta con tu profesional.
        </p>
      </div>
    );
  }

  if (state.kind === "done") {
    return (
      <div className="text-center py-6">
        <div className="text-4xl mb-3">✅</div>
        <h1 className="text-xl font-semibold text-slate-800 mb-2">¡Registrado!</h1>
        <p className="text-slate-600">
          Gracias{state.firstName ? `, ${state.firstName}` : ""}. Tu profesional ha recibido tu check-in.
        </p>
      </div>
    );
  }

  // state.kind === "ready"
  const { firstName, items, moodThreshold, anxietyThreshold } = state;

  const moodItem = items.find(i => i.type === "mood");
  const sleepItem = items.find(i => i.type === "sleep");
  const anxietyItem = items.find(i => i.type === "anxiety");
  const freeTextItem = items.find(i => i.type === "free_text");

  const canSubmit = mood !== null;

  return (
    <div>
      <h1 className="text-xl font-semibold text-slate-800 mb-1">Mi diario de hoy</h1>
      {firstName && <p className="text-slate-600 mb-4">Hola {firstName}.</p>}
      <p className="text-sm text-slate-500 mb-5">
        Responde estas preguntas en 30 segundos. Tu profesional lo verá antes de la próxima sesión.
      </p>

      <div className="flex flex-col gap-5">
        {/* ÁNIMO */}
        {moodItem && (
          <fieldset className="border border-slate-200 rounded-xl p-4">
            <legend className="text-sm font-semibold text-slate-700 px-1">
              {moodItem.label}
            </legend>
            <p className="text-xs text-slate-400 mb-3">1 = muy mal · 10 = muy bien</p>
            <div className="flex justify-between gap-1">
              {Array.from({ length: 10 }, (_, i) => i + 1).map(v => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setMood(v)}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
                    mood === v
                      ? v <= moodThreshold
                        ? "bg-red-100 text-red-700 border-2 border-red-400"
                        : "bg-emerald-100 text-emerald-700 border-2 border-emerald-400"
                      : "bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {/* SUEÑO */}
        {sleepItem && (
          <fieldset className="border border-slate-200 rounded-xl p-4">
            <legend className="text-sm font-semibold text-slate-700 px-1">
              {sleepItem.label}
            </legend>
            <input
              type="number"
              min={0}
              max={24}
              step={0.5}
              placeholder="p. ej. 7.5"
              value={sleep}
              onChange={e => setSleep(e.target.value)}
              className="mt-2 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </fieldset>
        )}

        {/* ANSIEDAD */}
        {anxietyItem && (
          <fieldset className="border border-slate-200 rounded-xl p-4">
            <legend className="text-sm font-semibold text-slate-700 px-1">
              {anxietyItem.label}
            </legend>
            <p className="text-xs text-slate-400 mb-3">1 = nada · 10 = máxima</p>
            <div className="flex justify-between gap-1">
              {Array.from({ length: 10 }, (_, i) => i + 1).map(v => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setAnxiety(v)}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
                    anxiety === v
                      ? v >= anxietyThreshold
                        ? "bg-red-100 text-red-700 border-2 border-red-400"
                        : "bg-amber-100 text-amber-700 border-2 border-amber-400"
                      : "bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {/* CAMPO LIBRE */}
        {freeTextItem && (
          <fieldset className="border border-slate-200 rounded-xl p-4">
            <legend className="text-sm font-semibold text-slate-700 px-1">
              {freeTextItem.label}
            </legend>
            <textarea
              rows={3}
              maxLength={500}
              placeholder="¿Algo más que quieras contar? (opcional)"
              value={freeText}
              onChange={e => setFreeText(e.target.value)}
              className="mt-2 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500 resize-none"
            />
            <p className="text-xs text-slate-400 mt-1 text-right">{freeText.length}/500</p>
          </fieldset>
        )}
      </div>

      <button
        type="button"
        disabled={!canSubmit || submitting}
        onClick={submit}
        className="w-full mt-5 bg-teal-600 text-white rounded-xl py-3 font-semibold text-base disabled:opacity-50 hover:bg-teal-700 transition-colors"
      >
        {submitting ? "Enviando..." : "Enviar mi check-in"}
      </button>

      <hr className="my-6 border-slate-200" />

      <p className="text-xs text-slate-400 leading-relaxed">
        <strong>Aviso de privacidad.</strong> Este enlace solo muestra tu nombre de pila y
        las preguntas de este cuestionario; no accede a tus notas clínicas, diagnósticos ni
        a otras evaluaciones. No necesitas iniciar sesión: el enlace es personal y de un
        solo uso. Se te volverá a enviar un nuevo enlace mañana. Tus respuestas se enviarán
        a tu profesional, responsable del tratamiento de tus datos.
      </p>
    </div>
  );
}
