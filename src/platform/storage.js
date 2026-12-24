/**
 * Platform persistence seam.
 *
 * Phase 1 stores everything for the signed-in workspace in localStorage
 * under vinverse.platform.v1:
 *   projects, globalMessages, usage, preferences
 *
 * Theme is separate (vinverse.theme) so the public site can apply it
 * before this record exists. savePlatformState merges, so a caller can
 * update usage without rewriting projects.
 *
 * loadPlatformState returns null when nothing has been stored yet.
 */

import { emptyPreferences } from "./contextMemory.js";
import { emptyUsage } from "./usage.js";

export const PLATFORM_STORAGE_KEY = "vinverse.platform.v1";
export const THEME_STORAGE_KEY = "vinverse.theme";

export function loadPlatformState() {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(PLATFORM_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    return {
      projects: Array.isArray(data.projects) ? data.projects : [],
      globalMessages: Array.isArray(data.globalMessages) ? data.globalMessages : [],
      usage: { ...emptyUsage(), ...(data.usage || {}) },
      preferences: { ...emptyPreferences(), ...(data.preferences || {}) },
    };
  } catch {
    return null;
  }
}

export function savePlatformState(partial) {
  if (typeof localStorage === "undefined") return;
  try {
    const current = loadPlatformState() || {
      projects: [],
      globalMessages: [],
      usage: emptyUsage(),
      preferences: emptyPreferences(),
    };
    const next = {
      version: 1,
      projects: partial.projects ?? current.projects,
      globalMessages: partial.globalMessages ?? current.globalMessages,
      usage: partial.usage ?? current.usage,
      preferences: partial.preferences ?? current.preferences,
    };
    localStorage.setItem(PLATFORM_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("vinverse-platform"));
  } catch {
    // A full or blocked store should not break the session in memory.
  }
}
