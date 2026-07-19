/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Cliente del endpoint autenticado `POST /api/portal/assessment` (PSI-26): el
// profesional pide un enlace de portal para que el paciente responda una
// escala autoadministrable. Mismo patrón que `src/lib/triageApi.ts`.

import { apiFetch } from "./api";

export interface CreateAssessmentLinkResult {
  ok: boolean;
  link?: string;
  expiresAt?: string;
  error?: string;
}

export async function createAssessmentLink(
  patientId: string,
  evaluationId: string,
  instrument: string,
): Promise<CreateAssessmentLinkResult> {
  try {
    const response = await apiFetch("/api/portal/assessment", {
      method: "POST",
      body: JSON.stringify({ patientId, evaluationId, instrument }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { ok: false, error: body.error || "No se pudo generar el enlace." };
    }
    return { ok: true, link: body.link, expiresAt: body.expiresAt };
  } catch {
    return { ok: false, error: "Fallo de red al generar el enlace." };
  }
}

export interface SendIntakeResult {
  ok: boolean;
  link?: string;
  status?: string;
  error?: string;
}

export async function sendIntakeLink(
  patientId: string,
  channel?: string,
): Promise<SendIntakeResult> {
  try {
    const response = await apiFetch("/api/portal/intake", {
      method: "POST",
      body: JSON.stringify({ patientId, channel }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { ok: false, error: body.error || "No se pudo enviar el formulario." };
    }
    return { ok: true, link: body.link, status: body.status };
  } catch {
    return { ok: false, error: "Fallo de red al enviar el formulario." };
  }
}
