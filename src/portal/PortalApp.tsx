/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Página pública del portal mínimo del paciente (PSI-25): confirmar/cancelar/
// pedir cambio de UNA cita concreta con el token del recordatorio, sin login.
// Aislada del shell autenticado: `fetch` plano, sin cliente Supabase, sin
// cabecera de autorización. El servidor nunca expone más que fecha/hora/
// duración de ESA cita (ver `src/utils/portal.ts#toPortalView`).

import { useEffect, useState } from "react";

type PortalView = { firstName: string; date: string; time: string; durationMinutes: number; clinicName?: string };
type LoadState =
  | { kind: "loading" }
  | { kind: "valid"; data: PortalView }
  | { kind: "unavailable" } // used / expired / not_found / 503 / error de red: mensaje único amable
  | { kind: "action_done"; action: "confirm" | "cancel" | "reschedule" };

function getTokenFromPath(): string {
  // Espera rutas /p/:token
  const parts = window.location.pathname.split("/").filter(Boolean);
  const idx = parts.indexOf("p");
  return idx >= 0 && parts[idx + 1] ? decodeURIComponent(parts[idx + 1]) : "";
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("es-ES");
  } catch {
    return iso;
  }
}

export default function PortalApp() {
  const [token] = useState(getTokenFromPath);
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!token) {
        setState({ kind: "unavailable" });
        return;
      }
      try {
        const resp = await fetch(`/api/portal/appointment/${encodeURIComponent(token)}`);
        const body = await resp.json().catch(() => ({}));
        if (cancelled) return;
        if (resp.ok && body.state === "valid" && body.data) {
          setState({ kind: "valid", data: body.data });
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

  async function submitAction(action: "confirm" | "cancel" | "reschedule") {
    if (submitting) return;
    setSubmitting(true);
    try {
      const resp = await fetch(`/api/portal/appointment/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = await resp.json().catch(() => ({}));
      if (resp.ok && (body.state === "ok" || body.info === "already_resolved")) {
        setState({ kind: "action_done", action });
      } else {
        setState({ kind: "unavailable" });
      }
    } catch {
      setState({ kind: "unavailable" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        <h1 className="text-xl font-semibold text-slate-800 mb-4">Gestiona tu cita</h1>

        {state.kind === "loading" && (
          <p className="text-slate-500">Cargando...</p>
        )}

        {state.kind === "unavailable" && (
          <p className="text-slate-600">
            Este enlace ya no está disponible. Contacta con tu profesional.
          </p>
        )}

        {state.kind === "valid" && (
          <div>
            {state.data.clinicName && (
              <p className="text-sm text-slate-500 mb-2">{state.data.clinicName}</p>
            )}
            <p className="text-slate-700 mb-1">Hola {state.data.firstName},</p>
            <p className="text-slate-700 mb-4">
              Tu próxima cita es el <strong>{formatDate(state.data.date)}</strong> a las{" "}
              <strong>{state.data.time}</strong> ({state.data.durationMinutes} min).
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitAction("confirm")}
                className="w-full bg-emerald-600 text-white rounded-lg py-2 font-medium disabled:opacity-50"
              >
                Confirmar asistencia
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitAction("cancel")}
                className="w-full bg-red-600 text-white rounded-lg py-2 font-medium disabled:opacity-50"
              >
                Cancelar cita
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitAction("reschedule")}
                className="w-full bg-slate-100 text-slate-700 rounded-lg py-2 font-medium disabled:opacity-50"
              >
                Solicitar cambio de hora
              </button>
            </div>
          </div>
        )}

        {state.kind === "action_done" && (
          <p className="text-slate-700">Hemos avisado a tu profesional.</p>
        )}

        <hr className="my-6 border-slate-200" />

        <p className="text-xs text-slate-400 leading-relaxed">
          <strong>Aviso de privacidad.</strong> Este enlace solo muestra la fecha, hora y
          duración de esta cita; no accede a notas clínicas, diagnósticos ni a otros datos
          o citas. No necesitas iniciar sesión: el enlace es personal y de un solo uso. La
          acción que realices aquí quedará registrada para tu profesional, responsable del
          tratamiento de tus datos.
        </p>
      </div>
    </div>
  );
}
