import { useEffect, useRef } from "react";
import MarkdownMessage from "./MarkdownMessage.jsx";

export default function ChatPanel({
  messages,
  draft,
  setDraft,
  onSend,
  sending,
  header,
  footer,
  compact,
  onUploadPhotos,
}) {
  const logRef = useRef(null);

  useEffect(() => {
    const log = logRef.current;
    if (!log) return;
    log.scrollTop = log.scrollHeight;
  }, [messages]);

  function onKeyDown(event) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!sending) onSend();
  }

  return (
    <div className={compact ? "chat chat-compact" : "chat"}>
      {header || null}
      <div className="chat-log" ref={logRef} aria-live="polite" aria-busy={sending ? "true" : "false"}>
        {messages.map((message, index) => {
          const isLast = index === messages.length - 1;
          return (
            <div
              key={message.id || index}
              className={`bubble ${message.role}${message.error ? " error" : ""}${message.streaming ? " streaming" : ""}`}
            >
              <small>
                {message.error ? "Not delivered" : message.role === "master" ? "Master consultant" : "You"}
              </small>
              <MessageBody message={message} />
              {message.role === "master" && !message.error && !message.streaming && message.choices?.length ? (
                <div className="choice-row">
                  {message.choices.map((choice, choiceIndex) => (
                    <button
                      key={`${choice.value}-${choiceIndex}`}
                      type="button"
                      className="choice-btn"
                      disabled={sending}
                      onClick={() => onSend(choice.value, choice)}
                    >
                      {choice.label}
                    </button>
                  ))}
                </div>
              ) : null}
              {isLast && message.asksForPhotos && !message.streaming && !message.error && onUploadPhotos ? (
                <label className="btn ghost photo-upload">
                  Upload photos
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(event) => {
                      onUploadPhotos(event.target.files);
                      event.target.value = "";
                    }}
                  />
                </label>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="chat-input">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Describe the problem, a client meeting, or the outcome you need..."
          disabled={sending}
        />
        <button className="btn" type="button" onClick={() => onSend()} disabled={sending || !draft.trim()}>
          {sending ? "..." : "Send"}
        </button>
      </div>
      {footer || null}
    </div>
  );
}

function MessageBody({ message }) {
  if (message.streaming && !message.text) {
    return (
      <p className="stream-wait">
        Writing
        <span className="stream-caret" aria-hidden="true" />
      </p>
    );
  }
  if (message.role === "master" && !message.error) {
    return (
      <>
        <MarkdownMessage text={message.text} />
        {message.streaming ? <span className="stream-caret" aria-hidden="true" /> : null}
      </>
    );
  }
  return <p>{message.text}</p>;
}
