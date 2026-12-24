/**
 * Parser for the vinverse-llm POST /v1/messages stream.
 *
 * The gateway responds with text/event-stream. A live response is:
 *   event: vinverse.tools
 *   event: message_start
 *   event: content_block_start
 *   event: content_block_delta   data.delta.type === "text_delta", data.delta.text
 *   event: text                   Anthropic SDK convenience event. `text` repeats the
 *                                 delta and `snapshot` is the full text so far.
 *   event: content_block_stop
 *   event: message_delta
 *   event: message_stop
 *   event: vinverse.message       final Anthropic message plus vinverse trace
 *   event: vinverse.error         { status, detail } if the stream fails
 *
 * Token text comes from content_block_delta. The SDK `text` event is used only
 * when no text_delta arrived for the current model call, so the two are not added
 * together. vinverse.message replaces the accumulator with the final text blocks.
 */

export function createSseParser(onEvent) {
  let buffer = "";

  function consume(finalChunk) {
    buffer = buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    let splitAt = buffer.indexOf("\n\n");
    while (splitAt !== -1) {
      const raw = buffer.slice(0, splitAt);
      buffer = buffer.slice(splitAt + 2);
      emit(raw);
      splitAt = buffer.indexOf("\n\n");
    }
    if (finalChunk && buffer.trim()) {
      const raw = buffer;
      buffer = "";
      emit(raw);
    }
  }

  function emit(raw) {
    const event = parseSseEvent(raw);
    if (event) onEvent(event);
  }

  return {
    push(chunk) {
      buffer += chunk;
      consume(false);
    },
    flush() {
      consume(true);
    },
  };
}

export function parseSseEvent(raw) {
  let event = "message";
  const dataLines = [];
  for (const line of raw.split("\n")) {
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event:")) {
      event = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).replace(/^ /, ""));
    }
  }
  if (!dataLines.length) return null;
  const dataText = dataLines.join("\n");
  try {
    return { event, data: JSON.parse(dataText) };
  } catch {
    return { event, data: dataText };
  }
}

export function textFromMessage(message) {
  const content = message?.content;
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((block) => block && block.type === "text" && typeof block.text === "string")
    .map((block) => block.text)
    .join("");
}

export function formatGatewayDetail(data) {
  if (!data) return "";
  if (typeof data === "string") return data.slice(0, 500);
  if (typeof data.detail === "string") return data.detail;
  if (Array.isArray(data.detail)) {
    return data.detail
      .map((item) => {
        if (typeof item === "string") return item;
        if (item?.msg) return item.msg;
        return "";
      })
      .filter(Boolean)
      .join("; ");
  }
  if (data.message && typeof data.message === "string") return data.message;
  return "";
}

export function initialStreamState() {
  return { text: "", error: null, sawDelta: false, done: false, choices: [], usage: null, message: null };
}

/**
 * Fold one SSE event into the visible reply.
 * message_start begins a new model call (tool loops emit one per step).
 */
export function applyStreamEvent(state, { event, data }) {
  if (event === "vinverse.error") {
    const detail = formatGatewayDetail(data) || "The gateway stream failed.";
    const status = data && typeof data === "object" ? data.status : null;
    const error = status ? `Gateway error ${status}: ${detail}` : detail;
    return { ...state, error };
  }

  if (event === "message_start") {
    return { ...state, text: "", sawDelta: false };
  }

  if (
    event === "content_block_delta" &&
    data?.delta?.type === "text_delta" &&
    typeof data.delta.text === "string"
  ) {
    return { ...state, text: state.text + data.delta.text, sawDelta: true };
  }

  if (event === "text" && !state.sawDelta && data && typeof data.snapshot === "string") {
    return { ...state, text: data.snapshot };
  }

  if (event === "vinverse.usage") {
    return { ...state, usage: data };
  }

  if (event === "vinverse.choices" || event === "vinverse.options") {
    return { ...state, choices: data };
  }

  if (event === "vinverse.message") {
    const finalText = textFromMessage(data);
    return {
      ...state,
      text: finalText || state.text,
      done: true,
      message: data,
    };
  }

  return state;
}
