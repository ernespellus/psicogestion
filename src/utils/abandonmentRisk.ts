/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * PSI-33 — Predicción de abandono terapéutico (ML local y explicable).
 *
 * Modelo TRANSPARENTE de puntuación ponderada en TypeScript puro.
 * Sin dependencias, sin caja negra: cada factor es auditable.
 *
 * Factores y pesos (empíricos, literatura de abandono en Psychotherapy, 2018):
 *   - Fase temprana (sesiones 1-3):        +25 pts  — máximo riesgo empírico
 *   - Cancelaciones recientes (4 sem):      +20 pts si ≥2, +10 pts si 1
 *   - Gaps entre sesiones (>21 días):       +15 pts
 *   - No-shows recientes (8 sem):           +15 pts si ≥2, +8 pts si 1
 *   - Tendencia de adherencia declining:   +15 pts
 *   - Facturas pendientes:                 +10 pts
 *
 * Umbrales:
 *   0–30   → Low  (verde)
 *   31–60  → Medium (ámbar)
 *   61–100 → High  (rojo)
 *
 * Cada score Muestra SUS factores ("2 cancelaciones en 3 semanas, adherencia ↓").
 * Alto riesgo → sugiere secuencia de reenganche (PSI-27).
 * 100% local, no necesita consentimiento extra (no sale del dispositivo).
 */

import { Appointment, Invoice } from "../types";
import { evaluateNoShowSequence } from "./messageSequences";
import type { SequenceConfig } from "../types";

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export interface AbandonmentFactor {
  /** Texto legible del factor. */
  label: string;
  /** Puntos aportados por este factor al score. */
  points: number;
  /** Indicador visual: "↑" = factor de riesgo, "↓" = mejora. */
  direction: "up" | "down" | "neutral";
  /** Advisory breve para el clínico. */
  advice?: string;
}

export interface AbandonmentRiskResult {
  /** Score 0–100. */
  score: number;
  /** Nivel de riesgo. */
  level: "low" | "medium" | "high";
  /** Factores activos (solo los que contribuyen >0). */
  factors: AbandonmentFactor[];
  /** Warnigs accionables para el clínico. */
  warnings: string[];
  /** Qué secuencia de PSI-27 sugerir (si high risk y aplica). */
  suggestedSequence?: "no_show" | "reactivation";
}

// ---------------------------------------------------------------------------
// Helper: días entre dos fechas ISO
// ---------------------------------------------------------------------------
function daysBetween(dateA: string, dateB: string): number {
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.abs(
    Math.ceil((new Date(dateA).getTime() - new Date(dateB).getTime()) / msPerDay),
  );
}

// ---------------------------------------------------------------------------
// Helper: N semanas atrás en ms desde ahora
// ---------------------------------------------------------------------------
function weeksAgoMs(weeks: number, nowMs = Date.now()): number {
  return nowMs - weeks * 7 * 24 * 3600_000;
}

// ---------------------------------------------------------------------------
// Función principal de scoring (pura, testeable)
// ---------------------------------------------------------------------------
/**
 * Calcula el riesgo de abandono terapéutico de un paciente.
 * Datos limitados → score mínimo 0 (sin datos = sin riesgo detectado).
 *
 * @param patientId         – ID del paciente.
 * @param allAppointments   – TODAS las citas del sistema (filtradas internamente).
 * @param allInvoices       – TODAS las facturas del sistema (filtradas internamente).
 * @param nowMs             – Timestamp actual (para tests deterministas).
 */
export function calculateAbandonmentRisk(
  patientId: string,
  allAppointments: Appointment[],
  allInvoices: Invoice[],
  nowMs = Date.now(),
): AbandonmentRiskResult {
  const patientAppointments = allAppointments.filter(a => a.patientId === patientId);
  const patientInvoices = allInvoices.filter(i => i.patientId === patientId);

  const factors: AbandonmentFactor[] = [];
  let score = 0;

  // Citas cerradas (completed + no_show): para calcular fase y tendencias.
  const closed = patientAppointments
    .filter(a => a.status === "completed" || a.status === "no_show")
    .sort((a, b) => a.date.localeCompare(b.date)); // cronológico

  const completed = patientAppointments.filter(a => a.status === "completed");
  const completedCount = completed.length;

  // ===== FACTOR 1: Fase temprana del tratamiento (sesiones 1–3) =====
  // Empiricamente, las sesiones 1-3 tienen la mayor tasa de abandono.
  if (completedCount >= 1 && completedCount <= 3) {
    const pts = completedCount === 1 ? 25 : completedCount === 2 ? 20 : 15;
    factors.push({
      label: `Fase temprana: sesión ${completedCount}/3`,
      points: pts,
      direction: "up",
      advice: `El paciente está en las primeras sesiones — máximo riesgo de abandono.`,
    });
    score += pts;
  }

  // ===== FACTOR 2: Cancelaciones recientes (últimas 4 semanas) =====
  const fourWeeksAgo = new Date(weeksAgoMs(4, nowMs));
  const fourWeeksAgoStr = fourWeeksAgo.toISOString().split("T")[0];
  const recentCancellations = patientAppointments.filter(
    a =>
      (a.status === "canceled" || a.status === "no_show") &&
      a.date >= fourWeeksAgoStr,
  );
  if (recentCancellations.length >= 2) {
    factors.push({
      label: `${recentCancellations.length} cancelaciones en 4 semanas`,
      points: 20,
      direction: "up",
      advice: "Patrón de abandonos recientes. Considera contactar.",
    });
    score += 20;
  } else if (recentCancellations.length === 1) {
    factors.push({
      label: `1 cancelación en 4 semanas`,
      points: 10,
      direction: "up",
    });
    score += 10;
  }

  // ===== FACTOR 3: Gaps entre sesiones =====
  // Un gap >21 días entre sesiones consecutivas = señal de abandono incipiente.
  if (closed.length >= 2) {
    const gaps: { from: string; to: string; days: number }[] = [];
    for (let i = 1; i < closed.length; i++) {
      const days = daysBetween(closed[i - 1].date, closed[i].date);
      if (days > 21) {
        gaps.push({ from: closed[i - 1].date, to: closed[i].date, days });
      }
    }
    if (gaps.length >= 2) {
      factors.push({
        label: `${gaps.length} gaps >21 días entre sesiones`,
        points: 15,
        direction: "up",
        advice: "Sesiones demasiado espaciadas dificultan la continuidad terapéutica.",
      });
      score += 15;
    } else if (gaps.length === 1) {
      factors.push({
        label: `1 gap de ${gaps[0].days} días entre sesiones`,
        points: 8,
        direction: "up",
      });
      score += 8;
    }
  }

  // ===== FACTOR 4: No-shows recientes (últimas 8 semanas) =====
  const eightWeeksAgo = new Date(weeksAgoMs(8, nowMs));
  const eightWeeksAgoStr = eightWeeksAgo.toISOString().split("T")[0];
  const recentNoShows = patientAppointments.filter(
    a => a.status === "no_show" && a.date >= eightWeeksAgoStr,
  );
  if (recentNoShows.length >= 2) {
    factors.push({
      label: `${recentNoShows.length} no-shows en 8 semanas`,
      points: 15,
      direction: "up",
      advice: "Paciente con abandonos de sesión. Revisar alianza terapéutica.",
    });
    score += 15;
  } else if (recentNoShows.length === 1) {
    factors.push({
      label: `1 no-show en 8 semanas`,
      points: 8,
      direction: "up",
    });
    score += 8;
  }

  // ===== FACTOR 5: Tendencia de adherencia =====
  // Compara tasa de asistencia de los últimos 3 meses vs. anteriores.
  // Si la tendencia es descendente (cae >15%), flag.
  if (closed.length >= 4) {
    const threeMonthsAgo = new Date(nowMs - 90 * 24 * 3600_000)
      .toISOString()
      .split("T")[0];

    const recent = closed.filter(a => a.date >= threeMonthsAgo);
    const older = closed.filter(a => a.date < threeMonthsAgo);

    if (recent.length >= 2 && older.length >= 2) {
      const recentRate =
        recent.filter(a => a.status === "completed").length / recent.length;
      const olderRate =
        older.filter(a => a.status === "completed").length / older.length;
      const drop = olderRate - recentRate;

      if (drop >= 0.15) {
        factors.push({
          label: `Adherencia en caída (${Math.round(drop * 100)}% menos)`,
          points: 15,
          direction: "down",
          advice: "La asistencia está empeorando. Abordar barreras.",
        });
        score += 15;
      } else if (drop >= 0.08) {
        factors.push({
          label: `Leve descenso de adherencia (${Math.round(drop * 100)}%)`,
          points: 8,
          direction: "down",
        });
        score += 8;
      }
    }
  }

  // ===== FACTOR 6: Facturas pendientes =====
  const unpaid = patientInvoices.filter(
    i => i.status === "unpaid" || i.status === "overdue",
  );
  if (unpaid.length >= 3) {
    factors.push({
      label: `${unpaid.length} facturas pendientes`,
      points: 10,
      direction: "up",
      advice: "Los impagos pueden ser barrera al tratamiento.",
    });
    score += 10;
  } else if (unpaid.length >= 1) {
    factors.push({
      label: `${unpaid.length} factura pendiente`,
      points: 5,
      direction: "up",
    });
    score += 5;
  }

  // ===== Clamp y nivel =====
  score = Math.min(100, score);
  const level: AbandonmentRiskResult["level"] =
    score <= 30 ? "low" : score <= 60 ? "medium" : "high";

  // ===== Warnings =====
  const warnings: string[] = factors.map(f => f.label);
  if (level === "high" && completedCount >= 1 && completedCount <= 3) {
    warnings.push("⚠️ Paciente en fase crítica (sesiones 1-3) con múltiples factores de riesgo.");
  }

  // ===== Sugerencia de secuencia (PSI-27) =====
  let suggestedSequence: AbandonmentRiskResult["suggestedSequence"] | undefined;
  if (level === "high") {
    // Si hay un no-show reciente → sugerir secuencia no-show reengagement.
    if (recentNoShows.length >= 1) {
      suggestedSequence = "no_show";
    } else if (patientAppointments.some(a => a.status === "canceled" || a.status === "no_show")) {
      // Cancelaciones sin no-shows → reactivación.
      suggestedSequence = "reactivation";
    }
  }

  return { score, level, factors, warnings, suggestedSequence };
}

// ---------------------------------------------------------------------------
// Wrapper: evalúa si corresponde sugerir una secuencia PSI-27
// ---------------------------------------------------------------------------
/**
 * Dado un resultado de riesgo, construye la entrada de secuencia PSI-27
 * si corresponde. Devuelve null si no hay riesgo alto o no aplica ninguna.
 */
export function buildSuggestedSequenceFromRisk(
  risk: AbandonmentRiskResult,
  patientId: string,
  patientName: string,
  patientEmail: string | undefined,
  patientPhone: string | undefined,
  lastAppointmentDate: string,
  lastAppointmentTime: string,
  sequenceConfig: SequenceConfig,
  existingNotifIds: Set<string>,
  portalLink?: string,
  clinicName?: string,
): ReturnType<typeof evaluateNoShowSequence> extends infer T
  ? T
  : never {
  if (risk.level !== "high" || !risk.suggestedSequence) return null as never;

  if (risk.suggestedSequence === "no_show") {
    return evaluateNoShowSequence(
      {
        appointmentId: `abandonment-risk-${patientId}`,
        appointmentDate: lastAppointmentDate,
        appointmentTime: lastAppointmentTime,
        patientId,
        patientName,
        patientEmail,
        patientPhone,
        notificationConsent: true, // verificación RGPD se hace en el scheduler
        existingNotifIds,
        config: sequenceConfig,
        portalLink,
        clinicName,
      },
      Date.now(),
    );
  }

  // Para reactivation se usaría evaluateReactivationSequence (PSI-27)
  // con el owner_id y la fecha de baja; por ahora nil para este caso.
  return null as never;
}
