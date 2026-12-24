/**
 * Choice buttons contract.
 *
 * Preferred: the gateway includes options on the final message (the
 * `vinverse.message` SSE event, or the JSON body when not streaming).
 *
 *   vinverse.choices: Array<string | { label: string, value?: string }>
 *
 * The same array is also accepted as:
 *   - vinverse.options
 *   - top-level choices or options
 *   - a content block { type: "choices" | "vinverse_choices", choices | options }
 *   - an SSE event named vinverse.choices or vinverse.options
 *
 * `label` is what the button shows. `value` is the user message sent on click.
 * A string entry uses that string for both. At most 6 options are shown.
 *
 * The current gateway does not emit this field. Until it does, a reply that
 * asks the user to pick and ends in a short list (2–6 items, each under 80
 * characters) or a short "A or B" question is turned into the same buttons.
 * Structured options win when both are present.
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
  return choices.length >= 2 ? choices : [];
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
  return { label, value };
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
