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

/** Facts that belong on one project. They are not written to the global preference record. */
export function learnProjectFacts(text) {
  const source = String(text || "").trim();
  if (!source) return {};
  const patch = {};
  const lower = source.toLowerCase();
  if (/\b(hire|hiring|contractor|a professional|hire someone)\b/.test(lower)) patch.delivery = "hire";
  else if (/\b(diy|do it myself|do this myself|i'll do it|i will do it)\b/.test(lower)) patch.delivery = "diy";
  if (/\b(part of|only part|only the|section|one side|a portion|some of the)\b/.test(lower)) patch.scope = "partial";
  else if (/\b(entire|whole|all of|full)\b/.test(lower)) patch.scope = "entire";
  if (/gutter/i.test(source)) patch.service = "gutter installation";
  else if (/\broof/i.test(source)) patch.service = "roof work";

  const address = source.match(
    /\b\d{1,6}\s+[A-Za-z0-9.'-]+(?:\s+[A-Za-z0-9.'-]+){0,4}\s+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Place|Pl)\b\.?(?:\s*,\s*[A-Za-z .'-]+)?(?:\s*,?\s*[A-Z]{2})?/
  );
  if (address) patch.address = address[0].replace(/\s+/g, " ").trim();
  if (source.length > 12 && !patch.delivery) patch.summary = source.slice(0, 280);
  return patch;
}

export function mergeProjectContext(current, patch) {
  const next = emptyProjectFacts(current);
  for (const key of ["summary", "delivery", "address", "scope", "service"]) {
    if (patch && key in patch && patch[key] != null) next[key] = patch[key];
  }
  return next;
}

export function emptyProjectFacts(context = {}) {
  const legacyDelivery = context.delivery || (context.approach === "DIY" ? "diy" : context.approach === "Hire" ? "hire" : "");
  const scope = context.scope === "entire" || context.scope === "partial" ? context.scope : "";
  return {
    summary: context.summary || "",
    delivery: legacyDelivery === "diy" || legacyDelivery === "hire" ? legacyDelivery : "",
    address: context.address || "",
    scope,
    service: context.service || "",
  };
}

/** Body for vinverse.project_context. Omits empty fields so the gateway keeps its own reading of the chat. */
export function gatewayProjectContext(project) {
  if (!project) return undefined;
  const facts = emptyProjectFacts(project.context);
  const body = {};
  if (facts.summary) body.summary = facts.summary;
  else if (project.objective && !/define the problem/i.test(project.objective)) body.summary = project.objective;
  if (facts.delivery) body.delivery = facts.delivery;
  if (facts.address) body.address = facts.address;
  if (facts.scope) body.scope = facts.scope;
  if (facts.service) body.service = facts.service;
  const pictures = (project.photos || []).map((photo) => photo.name).filter(Boolean);
  if (pictures.length) body.pictures = pictures;
  return Object.keys(body).length ? body : undefined;
}

export function projectFactLines(project) {
  const facts = gatewayProjectContext(project);
  if (!facts) return "Saved facts for this project: none yet. Do not use another project's address or hire-or-DIY choice.";
  const lines = ["Saved facts for this project only:"];
  for (const [key, value] of Object.entries(facts)) {
    lines.push(`${key}: ${Array.isArray(value) ? value.join(", ") : value}`);
  }
  return lines.join("\n");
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

export function contextBlock({ project } = {}) {
  return [
    "Conversation style: terse. Short sentences. No preamble. One question at a time.",
    "Project facts stay on this project. Do not reuse an address, scope, or DIY-versus-hire choice from a different project.",
    projectFactLines(project),
  ].join("\n");
}

export function messageAsksForPhotos(text) {
  const source = String(text || "");
  return /\b(photo|photos|picture|pictures|image|images)\b/i.test(source) &&
    /\b(upload|send|share|attach|take|of the|of your)\b/i.test(source);
}
