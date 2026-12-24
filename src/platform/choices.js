/**
 * Choice buttons contract.
 *
 * Preferred: the gateway includes options on the final message (the
 * `vinverse.message` SSE event, or the JSON body when not streaming).
 *
 *   vinverse.options: [{ "id": "hire", "label": "Hire someone" }]
 *
 * The same array is also accepted as vinverse.choices, top-level options or
 * choices, a content block { type: "choices" | "options", choices | options },
 * and SSE events named vinverse.options or vinverse.choices.
 *
 * `label` is the button. `value` is the user message on click (the label when
 * value is omitted). `id` drives a bidder action when it is search_bidders,
 * outreach_all, outreach_5, or outreach_10. One structured option is enough.
 *
 * If the gateway sends no options, a short closing list or a “do you want A or
 * B?” question becomes buttons. Structured options win when both are present.
 */

const MAX_OPTIONS = 6;
const MAX_LABEL = 80;

export function normalizeChoices(input) {
  const list = unwrapChoiceList(input);
  if (!list) return [];
  const choices = [];
  for (const item of list) {
    const choice = normalizeChoice(item);
    if (!choice) continue;
    choices.push(choice);
    if (choices.length >= MAX_OPTIONS) break;
  }
  return choices;
}

export function choicesFromPayload(payload) {
  if (!payload || typeof payload !== "object") return [];
  const vinverse = payload.vinverse && typeof payload.vinverse === "object" ? payload.vinverse : null;
  const direct = normalizeChoices(
    vinverse?.choices ?? vinverse?.options ?? payload.choices ?? payload.options
  );
  if (direct.length) return direct;
  if (!Array.isArray(payload.content)) return [];
  for (const block of payload.content) {
    if (!block || typeof block !== "object") continue;
    const type = String(block.type || "");
    if (type !== "choices" && type !== "vinverse_choices" && type !== "options") continue;
    const fromBlock = normalizeChoices(block.choices ?? block.options ?? block.items);
    if (fromBlock.length) return fromBlock;
  }
  return [];
}

function unwrapChoiceList(input) {
  if (Array.isArray(input)) return input;
  if (!input || typeof input !== "object") return null;
  if (Array.isArray(input.choices)) return input.choices;
  if (Array.isArray(input.options)) return input.options;
  if (Array.isArray(input.items)) return input.items;
  return null;
}

function normalizeChoice(item) {
  if (typeof item === "string") {
    const label = cleanLabel(item);
    return label ? { label, value: label } : null;
  }
  if (!item || typeof item !== "object") return null;
  const label = cleanLabel(item.label ?? item.text ?? item.name ?? item.value ?? "");
  if (!label) return null;
  const value = cleanLabel(item.value ?? item.label ?? item.text ?? item.name ?? "") || label;
  const id = item.id ? String(item.id) : "";
  return { id, label, value };
}

function cleanLabel(value) {
  const text = String(value || "")
    .replace(/^[-*]\s+/, "")
    .replace(/^\d+[.)]\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text || text.length > MAX_LABEL) return "";
  return text;
}

const PICK_CUE = /\b(choose|pick|select|which|would you (?:rather|prefer)|do you want|or)\b/i;

/** Bidder actions the gateway names on an option id. Other ids are chat replies. */
export function bidderAction(choice) {
  const id = choice?.id || "";
  if (id === "search_bidders") return { type: "search" };
  const outreach = /^outreach_(all|5|10)$/.exec(id);
  if (outreach) return { type: "outreach", count: outreach[1] };
  return null;
}

/**
 * Fallback when the gateway did not send structured choices.
 * Only a short closing list, or a short "A or B" question, becomes buttons.
 */
export function choicesFromText(text) {
  const source = String(text || "").trim();
  if (!source || !PICK_CUE.test(source) || !source.includes("?")) return [];
  const bullets = trailingList(source);
  if (bullets.length >= 2) return bullets;
  return orQuestion(source);
}

function trailingList(source) {
  const lines = source.split(/\n/);
  const items = [];
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index].trim();
    if (!line) {
      if (items.length) break;
      continue;
    }
    const match = /^(?:[-*]|\d+[.)])\s+(.+)$/.exec(line);
    if (!match) break;
    items.unshift(match[1]);
  }
  return normalizeChoices(items);
}

function orQuestion(source) {
  const sentences = source.split(/(?<=[?])/);
  const lastQuestion = [...sentences].reverse().find((sentence) => sentence.includes("?"));
  if (!lastQuestion || !/\b(do you want|would you rather|would you prefer)\b/i.test(lastQuestion)) return [];
  const withoutLead = lastQuestion.replace(/^.*?\b(?:want to|rather|prefer to)\b/i, "");
  const parts = withoutLead
    .replace(/\?/g, "")
    .split(/\bor\b/i)
    .map((part) => part.replace(/^[\s,]+|[\s,.]+$/g, ""));
  if (parts.some((part) => part.split(/\s+/).length > 6)) return [];
  return normalizeChoices(parts);
}
