export function emptyPreferences() {
  return {
    style: "terse",
    approach: "",
    address: "",
    scope: "",
    notes: [],
  };
}

export function emptyProjectContext(context = {}) {
  return {
    approach: context.approach || "",
    address: context.address || "",
    scope: context.scope || "",
    notes: Array.isArray(context.notes) ? context.notes.filter(Boolean).slice(0, 8) : [],
  };
}

/** Pull durable facts out of something the user just said or chose. */
export function learnFromText(text) {
  const source = String(text || "").trim();
  if (!source) return {};
  const patch = {};
  const lower = source.toLowerCase();
  if (/\b(diy|do it myself|do this myself)\b/.test(lower)) patch.approach = "DIY";
  else if (/\b(hire|hiring|contractor|a professional)\b/.test(lower)) patch.approach = "Hire";

  const address = source.match(
    /\b\d{1,6}\s+[A-Za-z0-9.'-]+(?:\s+[A-Za-z0-9.'-]+){0,4}\s+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Place|Pl)\b\.?(?:\s*,\s*[A-Za-z .'-]+)?(?:\s*,?\s*[A-Z]{2})?/
  );
  if (address) patch.address = address[0].replace(/\s+/g, " ").trim();

  const scope = source.match(/\b(?:scope|project scope)\s*(?:is|:)\s*([^.\n]+)/i);
  if (scope) patch.scope = scope[1].trim();

  const remember = source.match(/\bremember(?: that)?\s+([^.\n]+)/i);
  if (remember) patch.note = remember[1].trim();
  return patch;
}

export function mergeMemory(current, patch) {
  const next = emptyProjectContext(current);
  if ("approach" in patch) next.approach = patch.approach;
  if ("address" in patch) next.address = patch.address;
  if ("scope" in patch) next.scope = patch.scope;
  if (patch.note && !next.notes.includes(patch.note)) {
    next.notes = [...next.notes, patch.note].slice(-8);
  }
  return next;
}

export function contextBlock({ preferences, project }) {
  const user = emptyPreferences();
  Object.assign(user, preferences || {});
  const projectContext = emptyProjectContext(project?.context);
  const approach = projectContext.approach || user.approach;
  const address = projectContext.address || user.address;
  const scope = projectContext.scope || user.scope;
  const notes = [...user.notes, ...projectContext.notes].filter(Boolean);
  const lines = [
    "Conversation style: terse. Short sentences. No preamble. One question at a time.",
    "When you ask the user to pick among options, end with a markdown bullet list of 2 to 5 short options.",
    "When you need a photo of a specific part of the house, ask for that photo in one sentence.",
    "Saved context (treat this as already decided unless the user changes it):",
    `Approach: ${approach || "not set"}`,
    `Address: ${address || "not set"}`,
    `Scope: ${scope || "not set"}`,
  ];
  if (notes.length) {
    lines.push("Notes:");
    for (const note of notes) lines.push(`- ${note}`);
  }
  return lines.join("\n");
}

export function messageAsksForPhotos(text) {
  const source = String(text || "");
  return /\b(photo|photos|picture|pictures|image|images)\b/i.test(source) &&
    /\b(upload|send|share|attach|take|of the|of your)\b/i.test(source);
}
