/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * IntakeView — Formulario de admisión del paciente (PSI-50).
 *
 * Página pública que recibe al paciente nuevo, le pide datos básicos
 * (teléfono, DNI, fecha nacimiento, motivo de consulta) y guarda
 * el consentimiento de notificaciones.
 */

import { useState } from "react";

interface Props {
  token: string;
}

type Step = "welcome" | "personal" | "consent" | "done";

export default function IntakeView({ token }: Props) {
  const [step, setStep] = useState<Step>("welcome");
  const [clinicName, setClinicName] = useState("tu profesional");
  const [patientName, setPatientName] = useState("");
  const [phone, setPhone] = useState("");
  const [dni, setDni] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [reason, setReason] = useState("");
  const [notificationConsent, setNotificationConsent] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function loadInfo() {
    try {
      const resp = await fetch(`/api/portal/intake/${encodeURIComponent(token)}`);
      const body = await resp.json();
      if (body.patientName) setPatientName(body.patientName);
      if (body.clinicName) setClinicName(body.clinicName);
    } catch {}
  }

  async function handleSubmit() {
    setSubmitting(true);
    setError("");
    try {
      const resp = await fetch(`/api/portal/intake/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, dni, dateOfBirth, reasonForConsultation: reason, notificationConsent }),
      });
      const body = await resp.json();
      if (body.state === "accepted") {
        setStep("done");
      } else if (body.state === "used") {
        setError("Este formulario ya ha sido enviado.");
      } else {
        setError("No se pudo enviar. Inténtalo de nuevo.");
      }
    } catch {
      setError("Error de conexión. Comprueba tu internet.");
    }
    setSubmitting(false);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-teal-100">
          <span className="text-2xl">🧠</span>
        </div>
        <h1 className="text-xl font-bold text-slate-800">
          {step === "done" ? "¡Datos recibidos!" : `Bienvenido/a a ${clinicName}`}
        </h1>
        {patientName && step !== "done" && (
          <p className="mt-1 text-sm text-slate-500">Hola, {patientName}. Completa tu perfil para comenzar.</p>
        )}
      </div>

      {/* Welcome */}
      {step === "welcome" && (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Antes de tu primera sesión, necesitamos algunos datos básicos. Este formulario
            solo tardará 2 minutos y tus datos están protegidos (RGPD).
          </p>
          <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            <p>📋 Te pediremos: teléfono, DNI, fecha de nacimiento y motivo de consulta.</p>
            <p>🔒 Tus datos solo los видит tu profesional.</p>
            <p>⏱ Puedes completarlo desde el móvil sin iniciar sesión.</p>
          </div>
          <button
            onClick={() => { loadInfo(); setStep("personal"); }}
            className="w-full rounded-lg bg-teal-600 py-3 text-sm font-semibold text-white transition hover:bg-teal-700"
          >
            Comenzar
          </button>
        </div>
      )}

      {/* Personal data */}
      {step === "personal" && (
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Teléfono</label>
            <input
              type="tel"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              placeholder="600 000 000"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">DNI / NIE (opcional)</label>
            <input
              type="text"
              value={dni}
              onChange={e => setDni(e.target.value)}
              placeholder="12345678A"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Fecha de nacimiento</label>
            <input
              type="date"
              value={dateOfBirth}
              onChange={e => setDateOfBirth(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              ¿Qué te trae a consulta? <span className="text-red-500">*</span>
            </label>
            <textarea
              value={reason}
              onChange={e => setReason(e.target.value)}
              rows={4}
              placeholder="Cuéntame brevemente qué te pasa, desde cuándo, y qué esperas de la terapia…"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
            />
          </div>
          <button
            onClick={() => setStep("consent")}
            disabled={!reason.trim()}
            className="w-full rounded-lg bg-teal-600 py-3 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"
          >
            Continuar
          </button>
        </div>
      )}

      {/* Consent */}
      {step === "consent" && (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 p-4">
            <h3 className="mb-2 text-sm font-semibold text-slate-700">Consentimiento de notificaciones</h3>
            <p className="mb-3 text-xs text-slate-500">
              ¿Autorizas recibir recordatorios de cita por SMS o WhatsApp? Puedes revocar
              este consentimiento en cualquier momento.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setNotificationConsent(true)}
                className={`flex-1 rounded-lg border py-2 text-sm font-medium transition ${
                  notificationConsent
                    ? "border-teal-600 bg-teal-50 text-teal-700"
                    : "border-slate-300 text-slate-600"
                }`}
              >
                ✅ Sí, autorizo
              </button>
              <button
                onClick={() => setNotificationConsent(false)}
                className={`flex-1 rounded-lg border py-2 text-sm font-medium transition ${
                  !notificationConsent
                    ? "border-slate-300 bg-slate-100 text-slate-500"
                    : "border-slate-300 text-slate-600"
                }`}
              >
                No, gracias
              </button>
            </div>
          </div>

          {error && (
            <p className="text-sm text-red-600">{error}</p>
          )}

          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="w-full rounded-lg bg-teal-600 py-3 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"
          >
            {submitting ? "Enviando…" : "Enviar y continuar"}
          </button>
        </div>
      )}

      {/* Done */}
      {step === "done" && (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
            <span className="text-3xl">✅</span>
          </div>
          <p className="text-sm text-slate-600">
            Tus datos han sido recibidos. Tu profesional los tendrá disponibles
            para la primera sesión.
          </p>
          <p className="text-xs text-slate-400">
            Si necesitas cambiar algo, contacta directamente con {clinicName}.
          </p>
        </div>
      )}
    </div>
  );
}
