/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback } from "react";

const DARK_KEY = "psg_dark_mode";
const COMPACT_KEY = "psg_compact_mode";

function getInitialDark(): boolean {
  if (typeof window === "undefined") return false;
  const stored = localStorage.getItem(DARK_KEY);
  if (stored !== null) return stored === "true";
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function getInitialCompact(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(COMPACT_KEY) === "true";
}

/**
 * Persisted app-level settings: dark mode and compact density.
 * Changes are synced to localStorage and the <html> element.
 */
export function useAppSettings() {
  const [darkMode, setDarkModeState] = useState<boolean>(getInitialDark);
  const [compactMode, setCompactModeState] = useState<boolean>(getInitialCompact);

  // Sync dark class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem(DARK_KEY, String(darkMode));
    } catch {}
  }, [darkMode]);

  // Sync compact class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (compactMode) {
      root.classList.add("compact");
    } else {
      root.classList.remove("compact");
    }
    try {
      localStorage.setItem(COMPACT_KEY, String(compactMode));
    } catch {}
  }, [compactMode]);

  const toggleDarkMode = useCallback(() => {
    setDarkModeState((prev) => !prev);
  }, []);

  const toggleCompactMode = useCallback(() => {
    setCompactModeState((prev) => !prev);
  }, []);

  return { darkMode, compactMode, toggleDarkMode, toggleCompactMode };
}
