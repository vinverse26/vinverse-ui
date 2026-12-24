/**
 * Token totals come only from fields the gateway reports.
 * Prefer vinverse.usage { input_tokens, output_tokens, model, cost_usd, source }.
 * Also accept vinverse.usage_total and top-level usage. A zero-token triage
 * report (source "triage") counts as reported. cost_usd is added only when
 * the gateway sends a number, including 0. A null cost is not invented here.
 */

export const USAGE_MODEL = "claude-haiku-5-5";

export const USAGE_BASIS =
  "Totals from vinverse.usage. cost_usd is the gateway figure when it sends a number. Triage replies report 0 tokens with source triage.";

export function emptyUsage() {
  return {
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
    reportedRequests: 0,
    pricedRequests: 0,
    unreportedRequests: 0,
    model: USAGE_MODEL,
    basis: USAGE_BASIS,
  };
}

export function usageFromGatewayMessage(message) {
  if (!message || typeof message !== "object") return null;
  if (message.input_tokens != null || message.output_tokens != null || message.source || "cost_usd" in message) {
    const direct = readReport(message);
    if (direct) return direct;
  }
  const vinverse = message.vinverse && typeof message.vinverse === "object" ? message.vinverse : null;
  return readReport(vinverse?.usage) || readReport(vinverse?.usage_total) || readReport(message.usage);
}

function readReport(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const input = numberOrNull(raw.input_tokens);
  const output = numberOrNull(raw.output_tokens);
  const cost = numberOrNull(raw.cost_usd);
  const hasSource = typeof raw.source === "string" && raw.source.length > 0;
  if (input == null && output == null && cost == null && !hasSource) return null;
  return {
    inputTokens: input || 0,
    outputTokens: output || 0,
    costUsd: cost,
    source: hasSource ? raw.source : "",
    model: typeof raw.model === "string" ? raw.model : "",
  };
}

function numberOrNull(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function addUsage(total, next) {
  const base = { ...emptyUsage(), ...(total || {}) };
  if (!next) {
    return { ...base, unreportedRequests: base.unreportedRequests + 1 };
  }
  const cost = numberOrNull(next.costUsd);
  return {
    ...base,
    inputTokens: base.inputTokens + (next.inputTokens || 0),
    outputTokens: base.outputTokens + (next.outputTokens || 0),
    costUsd: base.costUsd + (cost || 0),
    pricedRequests: base.pricedRequests + (cost == null ? 0 : 1),
    reportedRequests: base.reportedRequests + 1,
    model: next.model || base.model || USAGE_MODEL,
    basis: USAGE_BASIS,
  };
}

export function formatTokenCount(value) {
  return new Intl.NumberFormat("en-US").format(value || 0);
}

export function formatUsd(value) {
  const amount = value || 0;
  if (amount > 0 && amount < 0.01) {
    return `$${amount.toFixed(4)}`;
  }
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
}
