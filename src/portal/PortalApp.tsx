/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Página pública del portal mínimo del paciente. Router por `purpose` del
// token (PSI-26): resuelve primero `GET /api/portal/token/:token` (sin
// exponer más que el estado y el propósito) y renderiza `AppointmentView`
// (confirmar/cancelar cita, PSI-25) o `AssessmentView` (responder una escala
// autoadministrable, PSI-26) según corresponda. Aislada del shell autenticado:
// sin cliente Supabase, sin cabecera de autorización — el token ES la
// autorización.

import { useEffect, useState } from "react";
import AppointmentView from "./AppointmentView";
import AssessmentView from "./AssessmentView";
import EmaView from "./EmaView";
import IntakeView from "./IntakeView";

type RouteState =
  | { kind: "loading" }
  | { kind: "unavailable" } // used / expired / not_found / 503 / error de red: mensaje único amable
  | { kind: "appointment" }
  | { kind: "assessment" }
  | { kind: "ema" }
  | { kind: "intake" };

function getTokenFromPath(): string {
  // Espera rutas /p/:token
  const parts = window.location.pathname.split("/").filter(Boolean);
  const idx = parts.indexOf("p");
  return idx >= 0 && parts[idx + 1] ? decodeURIComponent(parts[idx + 1]) : "";
}

export default function PortalApp() {
  const [token] = useState(getTokenFromPath);
  const [route, setRoute] = useState<RouteState>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    async function resolve() {
      if (!token) {
        setRoute({ kind: "unavailable" });
        return;
      }
      try {
        const resp = await fetch(`/api/portal/token/${encodeURIComponent(token)}`);
        const body = await resp.json().catch(() => ({}));
        if (cancelled) return;
        if (resp.ok && body.state === "valid" && body.purpose === "assessment") {
          setRoute({ kind: "assessment" });
        } else if (resp.ok && body.state === "valid" && body.purpose === "appointment_confirm") {
          setRoute({ kind: "appointment" });
        } else if (resp.ok && body.state === "valid" && body.purpose === "ema") {
          setRoute({ kind: "ema" });
        } else if (resp.ok && body.state === "valid" && body.purpose === "intake") {
          setRoute({ kind: "intake" });
        } else {
          setRoute({ kind: "unavailable" });
        }
      } catch {
        if (!cancelled) setRoute({ kind: "unavailable" });
      }
    }
    resolve();
    return () => { cancelled = true; };
  }, [token]);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        {route.kind === "loading" && <p className="text-slate-500">Cargando...</p>}

        {route.kind === "unavailable" && (
          <>
            <h1 className="text-xl font-semibold text-slate-800 mb-4">Enlace no disponible</h1>
            <p className="text-slate-600">
              Este enlace ya no está disponible. Contacta con tu profesional.
            </p>
          </>
        )}

        {route.kind === "appointment" && <AppointmentView token={token} />}
        {route.kind === "assessment" && <AssessmentView token={token} />}
        {route.kind === "ema" && <EmaView token={token} />}
        {route.kind === "intake" && <IntakeView token={token} />}
      </div>
    </div>
  );
}
