/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from "vitest";
import {
  isBadDay,
  countBadStreak,
  buildEmaStreakAlert,
  getWeekEntries,
  getEmaEventMarkers,
  buildDefaultEmaItems,
  DEFAULT_EMA_CONFIG,
} from "./ema";
import type { EmaEntry, EmaConfig, Appointment } from "../types";

const makeConfig = (overrides: Partial<EmaConfig> = {}): EmaConfig => ({
  ...DEFAULT_EMA_CONFIG,
  enabled: true,
  moodThreshold: 4,
  anxietyThreshold: 7,
  streakDays: 3,
  ...overrides,
});

const entry = (date: string, mood: number, anxiety?: number): EmaEntry => ({
  id: `e-${date}`,
  patientId: "p1",
  date,
  mood,
  anxiety,
  createdAt: `${date}T10:00:00.000Z`,
});

describe("isBadDay", () => {
  it("returns true when mood <= moodThreshold", () => {
    const cfg = makeConfig({ moodThreshold: 4 });
    expect(isBadDay(entry("2026-07-10", 3), cfg)).toBe(true);
    expect(isBadDay(entry("2026-07-10", 4), cfg)).toBe(true);
    expect(isBadDay(entry("2026-07-10", 5), cfg)).toBe(false);
  });

  it("returns true when anxiety >= anxietyThreshold", () => {
    const cfg = makeConfig({ anxietyThreshold: 7 });
    expect(isBadDay(entry("2026-07-10", 6, 8), cfg)).toBe(true);
    expect(isBadDay(entry("2026-07-10", 6, 7), cfg)).toBe(true);
    expect(isBadDay(entry("2026-07-10", 6, 6), cfg)).toBe(false);
  });

  it("returns true if either mood or anxiety triggers bad day", () => {
    const cfg = makeConfig({ moodThreshold: 4, anxietyThreshold: 7 });
    // high anxiety alone
    expect(isBadDay(entry("2026-07-10", 6, 8), cfg)).toBe(true);
    // low mood alone
    expect(isBadDay(entry("2026-07-10", 3, 3), cfg)).toBe(true);
    // neither
    expect(isBadDay(entry("2026-07-10", 6, 5), cfg)).toBe(false);
  });
});

describe("countBadStreak", () => {
  it("returns 0 when last entry is not a bad day", () => {
    const cfg = makeConfig({ moodThreshold: 4 });
    const entries = [entry("2026-07-12", 5), entry("2026-07-11", 3), entry("2026-07-10", 2)];
    expect(countBadStreak(entries, cfg)).toBe(0);
  });

  it("counts consecutive bad days from most recent", () => {
    const cfg = makeConfig({ moodThreshold: 4 });
    // Most recent day (07-14) is bad → streak counts 3 consecutive bad days
    const entries = [
      entry("2026-07-14", 3), // bad
      entry("2026-07-13", 3), // bad
      entry("2026-07-12", 3), // bad
      entry("2026-07-11", 7), // good — breaks streak
      entry("2026-07-10", 3), // bad (before the good day)
    ];
    expect(countBadStreak(entries, cfg)).toBe(3);
  });

  it("stops counting when a good day is encountered", () => {
    const cfg = makeConfig({ moodThreshold: 4 });
    const entries = [
      entry("2026-07-14", 3), // bad
      entry("2026-07-13", 3), // bad
      entry("2026-07-12", 5), // good — breaks streak
      entry("2026-07-11", 3), // bad
    ];
    expect(countBadStreak(entries, cfg)).toBe(2);
  });

  it("returns 0 for empty entries", () => {
    expect(countBadStreak([], makeConfig())).toBe(0);
  });
});

describe("buildEmaStreakAlert", () => {
  it("returns null when streak < streakDays", () => {
    // streakDays=4 but only 3 consecutive bad days → no alert
    const cfg = makeConfig({ streakDays: 4 });
    const entries = [entry("2026-07-12", 3), entry("2026-07-11", 3), entry("2026-07-10", 3)];
    expect(buildEmaStreakAlert(entries, cfg, "Carlos")).toBeNull();
  });

  it("returns alert when streak >= streakDays", () => {
    const cfg = makeConfig({ streakDays: 3 });
    const entries = [
      entry("2026-07-14", 3),
      entry("2026-07-13", 3),
      entry("2026-07-12", 3),
    ];
    const alert = buildEmaStreakAlert(entries, cfg, "Carlos");
    expect(alert).not.toBeNull();
    expect(alert!.streak).toBe(3);
    expect(alert!.type).toBe("mood");
    expect(alert!.threshold).toBe(4);
    expect(alert!.patientName).toBe("Carlos");
    expect(alert!.since).toBe("2026-07-12");
  });

  it("uses anxiety type when last bad day is anxiety-based", () => {
    const cfg = makeConfig({ moodThreshold: 4, anxietyThreshold: 7 });
    const entries = [
      entry("2026-07-14", 6, 9),
      entry("2026-07-13", 6, 8),
      entry("2026-07-12", 6, 8),
    ];
    const alert = buildEmaStreakAlert(entries, cfg, "Ana");
    expect(alert!.type).toBe("anxiety");
    expect(alert!.threshold).toBe(7);
  });

  it("uses mood type when last bad day is mood-based even with anxiety present", () => {
    const cfg = makeConfig({ moodThreshold: 4, anxietyThreshold: 7 });
    const entries = [
      entry("2026-07-14", 3, 3),
      entry("2026-07-13", 3, 8),
      entry("2026-07-12", 3, 8),
    ];
    const alert = buildEmaStreakAlert(entries, cfg, "Ana");
    expect(alert!.type).toBe("mood");
  });
});

describe("getWeekEntries", () => {
  const patientId = "p1";
  const baseEntry = { id: "e", patientId, createdAt: "2026-07-10T10:00:00.000Z" } as const;

  function day(date: string, mood: number): EmaEntry {
    return { ...baseEntry, id: `e-${date}`, date, mood };
  }

  it("returns entries within 7-day window inclusive", () => {
    const entries = [
      day("2026-07-18", 5), // today
      day("2026-07-17", 4),
      day("2026-07-16", 6),
      day("2026-07-15", 3),
      day("2026-07-14", 2),
      day("2026-07-13", 7), // outside window (cutoff 2026-07-12)
    ];
    const today = "2026-07-18";
    const result = getWeekEntries(entries, today);
    // 7-day window: today + 6 days back = 7 days total
    expect(result.map(e => e.date)).toEqual(["2026-07-13", "2026-07-14", "2026-07-15", "2026-07-16", "2026-07-17", "2026-07-18"]);
  });

  it("returns empty array for empty input", () => {
    const result = getWeekEntries([], "2026-07-18");
    expect(result).toEqual([]);
  });

  it("returns entries sorted ascending by date", () => {
    const entries = [
      day("2026-07-18", 5),
      day("2026-07-12", 4),
      day("2026-07-15", 3),
    ];
    const result = getWeekEntries(entries, "2026-07-18");
    expect(result.map(e => e.date)).toEqual(["2026-07-12", "2026-07-15", "2026-07-18"]);
  });
});

describe("getEmaEventMarkers", () => {
  const baseEntry = { id: "e", patientId: "p1", createdAt: "2026-07-10T10:00:00.000Z" } as const;

  function appt(date: string, status: Appointment["status"], notes = "Sesión"): Appointment {
    return {
      id: `a-${date}`,
      patientId: "p1",
      patientName: "Carlos",
      date,
      time: "10:00",
      durationMinutes: 50,
      status,
      notificationSent: false,
      patientNotificationEmail: false,
      patientNotificationWhatsApp: false,
      notes,
    };
  }

  it("returns appointment markers in date range", () => {
    const entries = [{ ...baseEntry, date: "2026-07-15", mood: 5 }];
    const appointments = [
      appt("2026-07-15", "completed"),
      appt("2026-07-16", "scheduled"),
      appt("2026-07-14", "canceled"), // excluded
    ];
    const today = "2026-07-18";
    const markers = getEmaEventMarkers(entries, appointments, today);
    expect(markers).toHaveLength(2);
    expect(markers.every(m => m.type === "appointment")).toBe(true);
  });

  it("filters out appointments outside the 7-day window", () => {
    const entries = [{ ...baseEntry, date: "2026-07-15", mood: 5 }];
    const appointments = [appt("2026-07-10", "completed")]; // before cutoff
    const today = "2026-07-18";
    const markers = getEmaEventMarkers(entries, appointments, today);
    expect(markers).toHaveLength(0);
  });

  it("excludes canceled appointments", () => {
    const entries = [{ ...baseEntry, date: "2026-07-15", mood: 5 }];
    const appointments = [appt("2026-07-15", "canceled")];
    const today = "2026-07-18";
    const markers = getEmaEventMarkers(entries, appointments, today);
    expect(markers).toHaveLength(0);
  });
});

describe("buildDefaultEmaItems", () => {
  it("returns default items with mood, sleep, anxiety, free_text", () => {
    const items = buildDefaultEmaItems();
    const types = items.map(i => i.type);
    expect(types).toContain("mood");
    expect(types).toContain("sleep");
    expect(types).toContain("anxiety");
    expect(types).toContain("free_text");
  });

  it("sets required=true only for mood", () => {
    const items = buildDefaultEmaItems();
    const mood = items.find(i => i.type === "mood")!;
    expect(mood.required).toBe(true);
    const sleep = items.find(i => i.type === "sleep")!;
    expect(sleep.required).toBeUndefined();
  });
});
