import { choicesFromPayload, normalizeChoices } from "../platform/choices.js";
import { usageFromGatewayMessage } from "../platform/usage.js";
import {
  applyStreamEvent,
  createSseParser,
  formatGatewayDetail,
  initialStreamState,
  textFromMessage,
} from "./sse.js";

/** Cheapest configured gateway model. Override only if a deploy uses a different id. */
export const LLM_MODEL = "claude-haiku-5-5";

const DEFAULT_LLM_BASE = "http://127.0.0.1:8002";

export function llmBaseUrl() {
  const configured = import.meta.env.VITE_LLM_BASE;
  const base = (configured || DEFAULT_LLM_BASE).trim();
  return base.replace(/\/$/, "");
}

export class LlmError extends Error {
  constructor(message, { status } = {}) {
    super(message);
    this.name = "LlmError";
    this.status = status ?? null;
  }
}

/**
 * UI roles (master / fellow, plus assistant / user) become Anthropic roles.
 * Leading assistant turns are dropped so the request starts with user.
 * Error rows and empty streaming placeholders are not sent back to the model.
 */
export function toGatewayMessages(messages) {
  const mapped = [];
  for (const message of messages || []) {
    if (!message || message.error || message.streaming) continue;
    const text = typeof message.text === "string" ? message.text.trim() : "";
    if (!text) continue;
    const role = anthropicRole(message.role);
    if (!role) continue;
    const previous = mapped[mapped.length - 1];
    if (previous && previous.role === role) {
      previous.content = `${previous.content}\n\n${text}`;
    } else {
      mapped.push({ role, content: text });
    }
  }
  while (mapped[0]?.role === "assistant") mapped.shift();
  return mapped;
}

function anthropicRole(role) {
  if (role === "fellow" || role === "user") return "user";
  if (role === "master" || role === "assistant") return "assistant";
  return null;
}

/**
 * Stream one Master Consultant reply from POST /v1/messages.
 * onText is called with the full reply so far, once per text delta.
 * MCP tools stay off: the deployed gateway can run tools such as deploy_app.
 */
export async function streamMasterReply({ messages, system, projectId, projectContext, onText }) {
  const turns = messages || [];
  if (!turns.length) {
    throw new LlmError("Nothing to send to the Master Consultant.");
  }

  const vinverse = { use_mcp_tools: false, consultant: true };
  if (projectId) vinverse.project_id = projectId;
  if (projectContext && Object.keys(projectContext).length) vinverse.project_context = projectContext;

  const body = {
    model: LLM_MODEL,
    max_tokens: 1500,
    stream: true,
    messages: turns,
    vinverse,
  };
  if (system) body.system = system;

  const base = llmBaseUrl();
  let response;
  try {
    response = await fetch(`${base}/v1/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new LlmError(
      `Could not reach the LLM gateway at ${base}. It may be down, or it may be blocking this site's origin (CORS).`,
      { status: 0 }
    );
  }

  if (!response.ok) {
    throw new LlmError(await readHttpError(response), { status: response.status });
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("text/event-stream")) {
    const payload = await response.json().catch(() => null);
    const text = textFromMessage(payload);
    if (!text.trim()) throw new LlmError("The gateway returned an empty reply.");
    onText?.(text);
    return replyResult(text, payload);
  }

  if (!response.body) {
    throw new LlmError("The gateway returned a stream the browser could not read.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let state = initialStreamState();
  const queued = [];

  const parser = createSseParser((event) => {
    queued.push(event);
  });

  async function drain() {
    while (queued.length) {
      const event = queued.shift();
      state = applyStreamEvent(state, event);
      if (state.error) throw new LlmError(state.error);
      const showsText =
        event.event === "content_block_delta" ||
        event.event === "text" ||
        event.event === "vinverse.message" ||
        event.event === "message_start";
      if (!showsText) continue;
      onText?.(state.text);
      const moreDeltas = queued.some((item) => item.event === "content_block_delta");
      if (event.event === "content_block_delta" && moreDeltas) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
  }

  while (true) {
    let chunk;
    try {
      chunk = await reader.read();
    } catch {
      throw new LlmError("The gateway stream closed before the reply finished.");
    }
    if (chunk.done) break;
    parser.push(decoder.decode(chunk.value, { stream: true }));
    await drain();
  }
  parser.push(decoder.decode());
  parser.flush();
  await drain();
  if (!state.text.trim()) throw new LlmError("The gateway returned an empty reply.");
  onText?.(state.text);
  return replyResult(state.text, state.message, state.choices, state.usage);
}

function replyResult(text, message, streamedChoices, streamedUsage) {
  const structured = choicesFromPayload(message);
  const fromEvent = normalizeChoices(streamedChoices);
  return {
    text,
    choices: structured.length ? structured : fromEvent,
    usage: usageFromGatewayMessage(message) || usageFromGatewayMessage(streamedUsage),
  };
}

export function isGatewayProjectId(id) {
  return /^\[?VV-\d+\]?$/i.test(String(id || "").trim());
}

export async function searchBidders({ projectId, service, address, limit = 10 }) {
  return gatewayJson(`/v1/projects/${encodeURIComponent(projectId)}/bidders/search`, {
    method: "POST",
    body: { service, address, limit },
  });
}

export async function holdOutreach({ projectId, count, service, address, details, pictures }) {
  return gatewayJson(`/v1/projects/${encodeURIComponent(projectId)}/bidders/outreach`, {
    method: "POST",
    body: {
      count,
      service,
      address: address || null,
      details: details || "",
      pictures: pictures || [],
    },
  });
}

async function gatewayJson(path, { method, body }) {
  const base = llmBaseUrl();
  let response;
  try {
    response = await fetch(`${base}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new LlmError(`Could not reach the LLM gateway at ${base}.`);
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new LlmError(formatGatewayDetail(payload) || `Gateway error ${response.status}`, { status: response.status });
  }
  return payload;
}

async function readHttpError(response) {
  let raw = "";
  try {
    raw = await response.text();
  } catch {
    raw = "";
  }
  let detail = "";
  if (raw) {
    try {
      detail = formatGatewayDetail(JSON.parse(raw));
    } catch {
      detail = raw.slice(0, 300);
    }
  }
  const prefix = `Gateway error ${response.status}`;
  return detail ? `${prefix}: ${detail}` : prefix;
}
