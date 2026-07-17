/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Vista del portal para `purpose:"assessment"` (PSI-26): responder una escala
// autoadministrable (PHQ-9/GAD-7) enviada por el profesional, sin login. Igual
// que `AppointmentView.tsx`: `fetch` plano, sin cliente Supabase, sin cabecera
// de autorización — el token ES la autorización.
//
// Invariante de seguridad clínica: esta vista NUNCA muestra la puntuación ni
// la severidad al paciente (evita auto-diagnóstico no supervisado, crítico con
// el ítem 9 de ideación). El servidor tampoco la incluye en la respuesta del
// POST — ver `server.ts` (endpoint `/api/portal/assessment/:token`).

import { useEffect, useState } from "react";

type InstrumentItem = { id: string; text: string };
type InstrumentOption = { value: number; label: string };
type InstrumentScale = { preamble: string; options: InstrumentOption[] };
type InstrumentPayload = { acronym: string; name: string; scale: InstrumentScale; items: InstrumentItem[] };

type LoadState =
  | { kind: "loading" }
  | { kind: "unavailable" } // used / expired / not_found / 503 / error de red: mensaje único amable
  | { kind: "ready"; firstName: string; instrument: InstrumentPayload }
  | { kind: "done"; firstName: string };

export default function AssessmentView({ token }: { token: string }) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!token) {
        setState({ kind: "unavailable" });
        return;
      }
      try {
        const resp = await fetch(`/api/portal/assessment/${encodeURIComponent(token)}`);
        const body = await resp.json().catch(() => ({}));
        if (cancelled) return;
        if (resp.ok && body.state === "valid" && body.instrument) {
          setState({ kind: "ready", firstName: body.firstName || "", instrument: body.instrument });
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
    setSubmitting(true);
    try {
      const values = state.instrument.items.map(i => answers[i.id]);
      const resp = await fetch(`/api/portal/assessment/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: values }),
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
      <p className="text-slate-600">
        Este enlace ya no está disponible. Contacta con tu profesional.
      </p>
    );
  }

  if (state.kind === "done") {
    return (
      <p className="text-slate-700">
        Gracias, {state.firstName}. Tu profesional ha recibido tus respuestas.
      </p>
    );
  }

  // state.kind === "ready"
  const { instrument, firstName } = state;
  const allAnswered = instrument.items.every(i => answers[i.id] !== undefined);

  return (
    <div>
      <h1 className="text-xl font-semibold text-slate-800 mb-2">{instrument.name}</h1>
      {firstName && <p className="text-slate-600 mb-4">Hola {firstName}.</p>}
      <p className="text-sm text-slate-500 mb-4">{instrument.scale.preamble}</p>

      <div className="flex flex-col gap-4">
        {instrument.items.map((item, idx) => (
          <fieldset key={item.id} className="border border-slate-200 rounded-lg p-3">
            <legend className="text-sm text-slate-700 font-medium px-1">
              {idx + 1}. {item.text}
            </legend>
            <div className="flex flex-col gap-1.5 mt-2">
              {instrument.scale.options.map(opt => (
                <label key={opt.value} className="flex items-center gap-2 text-sm text-slate-600">
                  <input
                    type="radio"
                    name={item.id}
                    value={opt.value}
                    checked={answers[item.id] === opt.value}
                    onChange={() => setAnswers(prev => ({ ...prev, [item.id]: opt.value }))}
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      <button
        type="button"
        disabled={!allAnswered || submitting}
        onClick={submit}
        className="w-full mt-5 bg-teal-600 text-white rounded-lg py-2 font-medium disabled:opacity-50"
      >
        Enviar
      </button>

      <hr className="my-6 border-slate-200" />

      <p className="text-xs text-slate-400 leading-relaxed">
        <strong>Aviso de privacidad.</strong> Este enlace solo muestra tu nombre de pila y
        las preguntas de este cuestionario; no accede a tus notas clínicas, diagnósticos ni
        a otras evaluaciones. No necesitas iniciar sesión: el enlace es personal y de un
        solo uso. Tus respuestas se enviarán a tu profesional, responsable del tratamiento
        de tus datos; esta página no te mostrará ninguna puntuación.
      </p>
    </div>
  );
}
