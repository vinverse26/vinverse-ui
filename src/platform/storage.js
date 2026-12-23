/**
 * Platform persistence seam.
 *
 * Phase 1 stores projects and the global Master Consultant chat in
 * localStorage. Pages talk to ProjectsContext, and that context is the only
 * caller of this module. A later database or API can replace these two
 * functions without rewriting the pages, as long as it keeps this shape:
 *
 * {
 *   projects: Project[],
 *   globalMessages: ChatMessage[],
 * }
 *
 * loadPlatformState returns null when nothing has been stored yet.
 */

export const PLATFORM_STORAGE_KEY = "vinverse.platform.v1";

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
    };
  } catch {
    return null;
  }
}

export function savePlatformState(state) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      PLATFORM_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        projects: state.projects || [],
        globalMessages: state.globalMessages || [],
      })
    );
  } catch {
    // A full or blocked store should not break the session in memory.
  }
}
