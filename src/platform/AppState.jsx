import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { emptyPreferences } from "./contextMemory.js";
import { loadPlatformState, savePlatformState, THEME_STORAGE_KEY } from "./storage.js";
import { addUsage, emptyUsage } from "./usage.js";

const AppStateContext = createContext(null);

function initialTheme() {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

function readSnapshot() {
  return (
    loadPlatformState() || {
      usage: emptyUsage(),
      preferences: emptyPreferences(),
    }
  );
}

export function AppStateProvider({ children }) {
  const [theme, setThemeState] = useState(initialTheme);
  const [snapshot, setSnapshot] = useState(readSnapshot);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Theme still applies for this visit.
    }
  }, [theme]);

  useEffect(() => {
    function refresh() {
      setSnapshot(readSnapshot());
    }
    window.addEventListener("vinverse-platform", refresh);
    return () => window.removeEventListener("vinverse-platform", refresh);
  }, []);

  const setTheme = useCallback((next) => {
    setThemeState(next === "light" ? "light" : "dark");
  }, []);

  const updatePreferences = useCallback((patch) => {
    const current = loadPlatformState();
    const preferences = { ...emptyPreferences(), ...(current?.preferences || {}), ...patch };
    savePlatformState({ preferences });
  }, []);

  const recordUsage = useCallback((usage) => {
    const current = loadPlatformState();
    savePlatformState({ usage: addUsage(current?.usage, usage) });
  }, []);

  const value = useMemo(
    () => ({
      theme,
      setTheme,
      usage: snapshot.usage || emptyUsage(),
      preferences: { ...emptyPreferences(), ...(snapshot.preferences || {}) },
      updatePreferences,
      recordUsage,
    }),
    [theme, setTheme, snapshot, updatePreferences, recordUsage]
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error("useAppState must be used within AppStateProvider");
  return ctx;
}
