/**
 * Token totals come only from fields the gateway reports.
 * Claude Haiku 5.5 list price (Anthropic, standard global, not batch):
 * prompts up to 100,000 tokens: $0.10 / MTok input, $0.50 / MTok output,
 * $0.01 cache read, $0.125 5-minute cache write, $0.20 1-hour cache write.
 * Prompts over 100,000 tokens use $0.50 / $2.50 and the matching cache rates.
 * Cache writes without a 5m/1h split are priced as 5-minute writes.
 */

export const USAGE_MODEL = "claude-haiku-5-5";

export const USAGE_BASIS =
  "Claude Haiku 5.5 list price, standard global, not batch. Prompts ≤100k tokens: $0.10 in / $0.50 out per MTok. Cache reads $0.01; 5-minute cache writes $0.125; 1-hour cache writes $0.20. Over 100k prompt tokens: $0.50 in / $2.50 out.";

const SHORT = { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite5: 0.125, cacheWrite1: 0.2 };
const LONG = { input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite5: 0.625, cacheWrite1: 1 };

export function emptyUsage() {
  return {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    costUsd: 0,
    reportedRequests: 0,
    unreportedRequests: 0,
    model: USAGE_MODEL,
    basis: USAGE_BASIS,
  };
}

export function usageFromGatewayMessage(message) {
  if (!message || typeof message !== "object") return null;
  const vinverse = message.vinverse && typeof message.vinverse === "object" ? message.vinverse : null;
  return readUsage(vinverse?.usage_total) || readUsage(message.usage);
}

function readUsage(raw) {
  if (!raw || typeof raw !== "object") return null;
  const input = numberOrNull(raw.input_tokens);
  const output = numberOrNull(raw.output_tokens);
  const cacheRead = numberOrNull(raw.cache_read_input_tokens);
  const split5 = numberOrNull(raw.cache_creation?.ephemeral_5m_input_tokens);
  const split1 = numberOrNull(raw.cache_creation?.ephemeral_1h_input_tokens);
  const combinedWrite = numberOrNull(raw.cache_creation_input_tokens);
  const sawAny = [input, output, cacheRead, split5, split1, combinedWrite].some((value) => value != null);
  if (!sawAny) return null;
  const cacheWrite5 = (split5 || 0) + (!split5 && !split1 ? combinedWrite || 0 : 0);
  const cacheWrite1 = split1 || 0;
  return {
    inputTokens: input || 0,
    outputTokens: output || 0,
    cacheReadTokens: cacheRead || 0,
    cacheWrite5Tokens: cacheWrite5,
    cacheWrite1Tokens: cacheWrite1,
  };
}

function numberOrNull(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function priceUsage(usage) {
  if (!usage) return 0;
  const prompt =
    usage.inputTokens + usage.cacheReadTokens + usage.cacheWrite5Tokens + usage.cacheWrite1Tokens;
  const rate = prompt > 100_000 ? LONG : SHORT;
  return (
    (usage.inputTokens * rate.input +
      usage.outputTokens * rate.output +
      usage.cacheReadTokens * rate.cacheRead +
      usage.cacheWrite5Tokens * rate.cacheWrite5 +
      usage.cacheWrite1Tokens * rate.cacheWrite1) /
    1_000_000
  );
}

export function addUsage(total, next) {
  const base = { ...emptyUsage(), ...(total || {}) };
  if (!next) {
    return { ...base, unreportedRequests: base.unreportedRequests + 1 };
  }
  const writeTokens = (next.cacheWrite5Tokens || 0) + (next.cacheWrite1Tokens || 0);
  return {
    ...base,
    inputTokens: base.inputTokens + (next.inputTokens || 0),
    outputTokens: base.outputTokens + (next.outputTokens || 0),
    cacheReadTokens: base.cacheReadTokens + (next.cacheReadTokens || 0),
    cacheWriteTokens: base.cacheWriteTokens + writeTokens,
    costUsd: base.costUsd + priceUsage(next),
    reportedRequests: base.reportedRequests + 1,
    model: USAGE_MODEL,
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
