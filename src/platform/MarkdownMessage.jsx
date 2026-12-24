function renderInline(text, keyPrefix) {
  const nodes = [];
  const pattern =
    /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\n]+\*)|(\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\))/g;
  let last = 0;
  let match;
  let index = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${index}`;
    if (token.startsWith("`")) {
      nodes.push(<code key={key}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith("**")) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("*")) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else {
      nodes.push(
        <a key={key} href={match[6]} target="_blank" rel="noreferrer">
          {match[5]}
        </a>
      );
    }
    last = match.index + token.length;
    index += 1;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function renderFlow(source, keyPrefix) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const nodes = [];
  let paragraph = [];
  let list = null;

  function flushParagraph() {
    if (!paragraph.length) return;
    const content = paragraph.join("\n");
    const key = `${keyPrefix}-p${nodes.length}`;
    nodes.push(<p key={key}>{renderInline(content, key)}</p>);
    paragraph = [];
  }

  function flushList() {
    if (!list) return;
    const Tag = list.type;
    const key = `${keyPrefix}-l${nodes.length}`;
    nodes.push(
      <Tag key={key}>
        {list.items.map((item, itemIndex) => (
          <li key={itemIndex}>{renderInline(item, `${key}-${itemIndex}`)}</li>
        ))}
      </Tag>
    );
    list = null;
  }

  lines.forEach((line) => {
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const bullet = /^[-*]\s+(.*)$/.exec(line);
    const ordered = /^\d+[.)]\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      const Tag = heading[1].length === 1 ? "h4" : heading[1].length === 2 ? "h5" : "h6";
      const key = `${keyPrefix}-h${nodes.length}`;
      nodes.push(<Tag key={key}>{renderInline(heading[2], key)}</Tag>);
      return;
    }
    if (bullet) {
      flushParagraph();
      if (!list || list.type !== "ul") {
        flushList();
        list = { type: "ul", items: [] };
      }
      list.items.push(bullet[1]);
      return;
    }
    if (ordered) {
      flushParagraph();
      if (!list || list.type !== "ol") {
        flushList();
        list = { type: "ol", items: [] };
      }
      list.items.push(ordered[1]);
      return;
    }
    if (!line.trim()) {
      flushParagraph();
      flushList();
      return;
    }
    flushList();
    paragraph.push(line);
  });

  flushParagraph();
  flushList();
  return nodes;
}

export default function MarkdownMessage({ text }) {
  const source = text || "";
  const chunks = source.split("```");
  const nodes = [];
  chunks.forEach((chunk, index) => {
    if (index % 2 === 1) {
      const newline = chunk.indexOf("\n");
      const code = newline === -1 ? chunk : chunk.slice(newline + 1);
      nodes.push(
        <pre key={`code-${index}`}>
          <code>{code.replace(/\n$/, "")}</code>
        </pre>
      );
      return;
    }
    nodes.push(...renderFlow(chunk, `flow-${index}`));
  });
  return <div className="md">{nodes}</div>;
}
