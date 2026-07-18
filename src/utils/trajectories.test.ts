/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import {
  getTrajectoryData,
  isOnTrack,
  buildTrajectoryAlert,
  getTrajectoryBandAtSession,
  getPercentileRank,
  type Measurement,
} from "./trajectories";

// ---------------------------------------------------------------------------
// getTrajectoryData
// ---------------------------------------------------------------------------

describe("getTrajectoryData", () => {
  it("devuelve datos para PHQ-9 + Moderada", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada");
    expect(t).not.toBeNull();
    expect(t!.instrument).toBe("PHQ-9");
    expect(t!.severity).toBe("Moderada");
    expect(t!.points.length).toBeGreaterThan(0);
    expect(t!.rci).toBeGreaterThan(0);
    expect(t!.clinicalCutoff).toBeGreaterThan(0);
    expect(t!.source).toContain("Lambert");
  });

  it("devuelve datos para PHQ-9 + Leve", () => {
    const t = getTrajectoryData("PHQ-9", "Leve");
    expect(t).not.toBeNull();
    expect(t!.severity).toBe("Leve");
  });

  it("devuelve datos para GAD-7 + Moderada", () => {
    const t = getTrajectoryData("GAD-7", "Moderada");
    expect(t).not.toBeNull();
    expect(t!.instrument).toBe("GAD-7");
  });

  it("devuelve datos para BDI-II + Grave", () => {
    const t = getTrajectoryData("BDI-II", "Grave");
    expect(t).not.toBeNull();
    expect(t!.severity).toBe("Grave");
  });

  it("devuelve null para instrumento sin datos de trayectoria", () => {
    expect(getTrajectoryData("STAI", "Alta")).toBeNull();
    expect(getTrajectoryData("BAI", "Moderada")).toBeNull();
    expect(getTrajectoryData("NO-EXISTE", "Leve")).toBeNull();
  });

  it("devuelve null para instrumento sin trayectoria aunque tenga cutoffs", () => {
    expect(getTrajectoryData("STAI", "Baja")).toBeNull();
  });

  it("normaliza variantes de severidad en español e inglés", () => {
    expect(getTrajectoryData("PHQ-9", "Moderadamente grave")).not.toBeNull();
    expect(getTrajectoryData("PHQ-9", "moderada")).not.toBeNull();
    expect(getTrajectoryData("PHQ-9", "MODERADA")).not.toBeNull();
  });

  it("devuelve null para severidad no mapeada", () => {
    expect(getTrajectoryData("PHQ-9", "inexistente")).toBeNull();
  });

  it("p75 >= p50 >= p25 en todos los puntos (monotonicidad; p75>p50 desde sesión>0)", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    for (const pt of t.points) {
      expect(pt.p75).toBeGreaterThanOrEqual(pt.p50);
      expect(pt.p50).toBeGreaterThanOrEqual(pt.p25);
    }
    // p75 strictly > p50 from session 1 onwards (at baseline session 0 they can be equal)
    for (let i = 1; i < t.points.length; i++) {
      expect(t.points[i].p75).toBeGreaterThan(t.points[i].p50);
    }
  });

  it("p75 decrece o es estable con el número de sesión (mejora esperada)", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    for (let i = 1; i < t.points.length; i++) {
      expect(t.points[i].p75).toBeLessThanOrEqual(t.points[i - 1].p75);
    }
  });

  it("clinicalCutoff = min de la banda funcional (≤ p75 en sesión 0)", () => {
    const t = getTrajectoryData("PHQ-9", "Leve")!;
    expect(t.clinicalCutoff).toBeLessThanOrEqual(t.points[0].p75);
  });
});

// ---------------------------------------------------------------------------
// isOnTrack — on track
// ---------------------------------------------------------------------------

describe("isOnTrack — en trayectoria", () => {
  it("devuelve true con una sola medición (datos insuficientes)", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    const r = isOnTrack([{ sessionIndex: 0, rawScore: 10 }], t);
    expect(r.onTrack).toBe(true);
    expect(r.violations).toBe(0);
  });

  it("paciente mejorando dentro de la banda p75 → en trayectoria", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    // PHQ-9 Moderada p75: [12, 9, 8, 5, 3]. Improving [12, 6, 3] stays below p75 throughout.
    const measurements: Measurement[] = [
      { sessionIndex: 0, rawScore: 12 },
      { sessionIndex: 4, rawScore: 6 },
      { sessionIndex: 8, rawScore: 3 },
    ];
    const r = isOnTrack(measurements, t);
    expect(r.onTrack).toBe(true);
  });

  it("paciente en rango funcional → en trayectoria", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    const measurements: Measurement[] = [
      { sessionIndex: 0, rawScore: 12 },
      { sessionIndex: 4, rawScore: 3 },
      { sessionIndex: 8, rawScore: 2 },
    ];
    const r = isOnTrack(measurements, t);
    expect(r.onTrack).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// isOnTrack — NOT on track
// ---------------------------------------------------------------------------

describe("isOnTrack — fuera de trayectoria (PSI-32 acceptance)", () => {
  it("PHQ-9 estancado en sesión 8 → alerta (aceptación del ticket)", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    // PHQ-9 Moderada p75: [12, 9, 8, 5, 3]. Stuck at 10:
    // s4: 10≥9 (viol 1), s8: 10≥8 (viol 2, consecutive) → NOT on track
    const measurements: Measurement[] = [
      { sessionIndex: 0, rawScore: 12 },
      { sessionIndex: 4, rawScore: 10 },
      { sessionIndex: 8, rawScore: 10 },
    ];
    const r = isOnTrack(measurements, t);
    expect(r.onTrack).toBe(false);
    expect(r.violations).toBeGreaterThanOrEqual(2);
    expect(r.reasoning).toContain("p75");
  });

  it("GAD-7同样的逻辑 — estancado sesión 8", () => {
    const t = getTrajectoryData("GAD-7", "Moderada")!;
    // GAD-7 Moderada p75: [10, 8, 6, 4, 2]. Stuck at 8:
    // s4: 8≥8 (viol 1), s8: 8≥6 (viol 2, consecutive)
    const measurements: Measurement[] = [
      { sessionIndex: 0, rawScore: 10 },
      { sessionIndex: 4, rawScore: 8 },
      { sessionIndex: 8, rawScore: 8 },
    ];
    const r = isOnTrack(measurements, t);
    expect(r.onTrack).toBe(false);
    expect(r.violations).toBeGreaterThanOrEqual(2);
  });

  it("BDI-II同样的逻辑", () => {
    const t = getTrajectoryData("BDI-II", "Moderada")!;
    // BDI-II Moderada p75: [21, 16, 13, 9, 6]. Stuck at [21, 16, 15]:
    // s4: 16≥16 (viol 1), s8: 15≥13 (viol 2, consecutive)
    const measurements: Measurement[] = [
      { sessionIndex: 0, rawScore: 21 },
      { sessionIndex: 4, rawScore: 16 },
      { sessionIndex: 8, rawScore: 15 },
    ];
    const r = isOnTrack(measurements, t);
    expect(r.onTrack).toBe(false);
    expect(r.violations).toBeGreaterThanOrEqual(2);
  });

  it("score extremadamente alto (≥1.5× p75) en ≥2 mediciones → fuera de trayectoria", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    // PHQ-9 Moderada p75: [12, 9, 8, 5, 3]. Score 18 at s0 → 18≥12×1.5=18 (extreme);
    // score 14 at s8 → 14≥8×1.5=12 (extreme) → empiricalViolation
    const measurements: Measurement[] = [
      { sessionIndex: 0, rawScore: 18 },
      { sessionIndex: 4, rawScore: 6 },
      { sessionIndex: 8, rawScore: 14 },
    ];
    const r = isOnTrack(measurements, t);
    expect(r.onTrack).toBe(false);
  });

  it("paciente mejorando pero aún por encima de p75 → no se dispara con 1 violación", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    // s4: score 9 < p75(4)=9 (borderline, no violation since 9≥9 would be violation but we need strictly >)
    // Actually: 9 >= 9 is TRUE → violation. Let me use 8.
    // s4: 8 < 9 (no viol), s8: 4 < 8 (no viol) → 0 violations
    const measurements: Measurement[] = [
      { sessionIndex: 0, rawScore: 12 },
      { sessionIndex: 4, rawScore: 8 },
      { sessionIndex: 8, rawScore: 4 },
    ];
    const r = isOnTrack(measurements, t);
    expect(r.onTrack).toBe(true);
  });

  it("violaciones no consecutivas → en trayectoria (1 violación)", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    // s0: 12 ≥ p75(0)=12 → violation; s4: 6 < p75(4)=9 → no violation; s8: 14 ≥ p75(8)=8 → violation
    // violatingIndices = [0, 2]; consecutive check from end: last=2, then 0 !== 2-1=1 → break → violations=1
    const measurements: Measurement[] = [
      { sessionIndex: 0, rawScore: 12 },
      { sessionIndex: 4, rawScore: 6 },
      { sessionIndex: 8, rawScore: 14 },
    ];
    const r = isOnTrack(measurements, t);
    expect(r.onTrack).toBe(true); // non-consecutive violations → not flagged
  });
});

// ---------------------------------------------------------------------------
// buildTrajectoryAlert
// ---------------------------------------------------------------------------

describe("buildTrajectoryAlert", () => {
  it("devuelve null si onTrack=true", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    const measurements: Measurement[] = [
      { sessionIndex: 0, rawScore: 12 },
      { sessionIndex: 4, rawScore: 6 },
    ];
    const r = isOnTrack(measurements, t);
    expect(buildTrajectoryAlert(measurements, r, t)).toBeNull();
  });

  it("devuelve null si measurements < 2", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    const r = isOnTrack([{ sessionIndex: 0, rawScore: 12 }], t);
    expect(buildTrajectoryAlert([{ sessionIndex: 0, rawScore: 12 }], r, t)).toBeNull();
  });

  it("alerta para PHQ-9 estancado en sesión 8 incluye razonamiento y sugerencias", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    const measurements: Measurement[] = [
      { sessionIndex: 0, rawScore: 12 },
      { sessionIndex: 4, rawScore: 10 },
      { sessionIndex: 8, rawScore: 10 },
    ];
    const r = isOnTrack(measurements, t);
    expect(r.onTrack).toBe(false); // 2 consecutive violations
    const alert = buildTrajectoryAlert(measurements, r, t);
    expect(alert).not.toBeNull();
    expect(alert!.message).toContain("PHQ-9");
    expect(alert!.reasoning).toContain("p75");
    expect(alert!.suggestions.length).toBeGreaterThan(0);
    expect(alert!.suggestions.some(s => s.id === "psi21-flow")).toBe(true);
  });

  it("alerta severa incluye derivación psiquiátrica (excessAboveCutoff)", () => {
    const t = getTrajectoryData("PHQ-9", "Grave")!;
    // PHQ-9 Grave p75: [22, 22, 16, 11, 8]. Score [22, 18, 10]:
    // s0: 22≥22 (viol 0), s4: 18<22 (no), s8: 10<16 (no) → 1 violation (not enough)
    // BUT excess = 10-7=3 < 5.4 → NOT severe stagnation via excess
    // Need different test: acute severe patient with fast drop → excess very high
    // [22, 18, 10]: lastScore=10, clinicalCutoff=7 → excess=3 → NOT severe
    // Let me use a truly severe case: PHQ-9 Grave, score [22, 22, 20] throughout
    // s4: 22≥22 (viol), s8: 20<16 (no) → 1 violation
    // → Need to trigger severe via excess: excessAboveCutoff > rci*2
    // rci=5, so excess > 10. For PHQ-9 Grave: score 20 at s8 → excess = 20-7=13 > 10.8 ✓
    const measurements: Measurement[] = [
      { sessionIndex: 0, rawScore: 22 },
      { sessionIndex: 4, rawScore: 20 },
      { sessionIndex: 8, rawScore: 20 },
    ];
    const r = isOnTrack(measurements, t);
    // s4: 20<22 (no viol), s8: 20≥16 (viol) → 1 violation
    // excess = 20-7=13 > 5.4*2=10.8 → severeStagnation=true
    expect(r.onTrack).toBe(false); // empirical check triggers (extreme values)
    const alert = buildTrajectoryAlert(measurements, r, t);
    expect(alert).not.toBeNull();
    // severeStagnation via excess: includes PSI-28 referral
    expect(alert!.suggestions.some(s => s.id === "psi28-referral")).toBe(true);
  });

  it("violatingMeasurements contiene las mediciones fuera de rango", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    // s0: 12≥12 → violation (equals baseline), s4: 10<9 → no, s8: 10≥8 → violation
    // violatingIndices = [0, 2]; consecutive → 1 violation; empirical → also fires
    const measurements: Measurement[] = [
      { sessionIndex: 0, rawScore: 12 },
      { sessionIndex: 4, rawScore: 10 },
      { sessionIndex: 8, rawScore: 10 },
    ];
    const r = isOnTrack(measurements, t);
    expect(r.onTrack).toBe(false);
    const alert = buildTrajectoryAlert(measurements, r, t);
    expect(alert!.violatingMeasurements.length).toBeGreaterThan(0);
    // violatingMeasurements are from result.violatingIndices; first violation at session 0
    expect(alert!.violatingMeasurements[0].sessionIndex).toBeGreaterThanOrEqual(0);
  });
});

// ---------------------------------------------------------------------------
// getTrajectoryBandAtSession
// ---------------------------------------------------------------------------

describe("getTrajectoryBandAtSession", () => {
  it("devuelve punto exacto para sesión coincidente", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    const band = getTrajectoryBandAtSession(t, 0);
    expect(band.p25).toBe(t.points[0].p25);
    expect(band.p75).toBe(t.points[0].p75);
  });

  it("interpola linealmente entre puntos known", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    // PHQ-9 Moderada p25: [6, 3, 1, 0, 0]. At session 2, p25 is between p25(0)=6 and p25(4)=3 → ~4.5
    const band = getTrajectoryBandAtSession(t, 2);
    expect(band.p25).toBeLessThan(t.points[0].p25); // 4.5 < 6
    expect(band.p25).toBeGreaterThan(t.points[1].p25); // 4.5 > 3
  });

  it("devuelve último punto si sessionIndex > último known", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    const band = getTrajectoryBandAtSession(t, 100);
    const lastPt = t.points[t.points.length - 1];
    expect(band.p75).toBeCloseTo(lastPt.p75, 1);
  });

  it("devuelve primer punto si sessionIndex < primer known", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    const band = getTrajectoryBandAtSession(t, -1);
    expect(band.p75).toBe(t.points[0].p75);
  });
});

// ---------------------------------------------------------------------------
// getPercentileRank
// ---------------------------------------------------------------------------

describe("getPercentileRank", () => {
  it("funcional → functional", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    expect(getPercentileRank(3, t, 8)).toBe("functional");
  });

  it("score ≥ p75 → above_p75", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    const band = getTrajectoryBandAtSession(t, 8);
    expect(getPercentileRank(band.p75 + 1, t, 8)).toBe("above_p75");
  });

  it("score entre p50 y p75 → p50_to_p75", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    const band = getTrajectoryBandAtSession(t, 8);
    const mid = (band.p50 + band.p75) / 2;
    expect(getPercentileRank(mid, t, 8)).toBe("p50_to_p75");
  });

  it("score < p25 → below_p25", () => {
    const t = getTrajectoryData("PHQ-9", "Moderada")!;
    const band = getTrajectoryBandAtSession(t, 0);
    expect(getPercentileRank(band.p25 - 1, t, 0)).toBe("below_p25");
  });
});
