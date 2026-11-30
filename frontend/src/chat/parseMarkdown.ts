// Small, dependency-free Markdown parser for chat answers.
//
// Safety: output is a plain data tree that React renders as text nodes, so raw HTML in a
// model answer is shown as text, never executed. Links are limited to http(s) and mailto.

export type Inline =
  | { type: "text"; value: string }
  | { type: "strong"; children: Inline[] }
  | { type: "em"; children: Inline[] }
  | { type: "code"; value: string }
  | { type: "link"; href: string; children: Inline[] };

export type Align = "left" | "center" | "right" | null;

export type Block =
  | { type: "heading"; level: 1 | 2 | 3 | 4; content: Inline[] }
  | { type: "paragraph"; lines: Inline[][] }
  | { type: "list"; ordered: boolean; items: Inline[][] }
  | { type: "code"; lang: string; text: string; closed: boolean }
  | { type: "quote"; blocks: Block[] }
  | { type: "hr" }
  | { type: "table"; header: Inline[][]; align: Align[]; rows: Inline[][][] };

// Order matters: the first alternative that matches at a position wins.
const INLINE_PATTERN = new RegExp(
  [
    "(`[^`\\n]+`)", // 1 inline code
    "(\\[[^\\]\\n]+\\]\\((?:https?:\\/\\/|mailto:)[^\\s)]+\\))", // 2 link
    "(\\*\\*[^\\n]+?\\*\\*)", // 3 bold
    "(__[^\\n]+?__)", // 4 bold
    "(\\*(?!\\s)[^*\\n]+?\\*)", // 5 italic
    "((?<!\\w)_(?!\\s)[^_\\n]+?_(?!\\w))", // 6 italic (not inside snake_case words)
    "(https?:\\/\\/[^\\s<]*[^\\s<.,;:!?'\")\\]])", // 7 bare URL
  ].join("|"),
  "g"
);

export function parseInline(text: string): Inline[] {
  const nodes: Inline[] = [];
  let last = 0;

  for (const match of text.matchAll(INLINE_PATTERN)) {
    const start = match.index ?? 0;
    if (start > last) nodes.push({ type: "text", value: text.slice(last, start) });
    const token = match[0];

    if (match[1]) {
      nodes.push({ type: "code", value: token.slice(1, -1) });
    } else if (match[2]) {
      const split = token.indexOf("](");
      nodes.push({
        type: "link",
        href: token.slice(split + 2, -1),
        children: parseInline(token.slice(1, split)),
      });
    } else if (match[3] || match[4]) {
      nodes.push({ type: "strong", children: parseInline(token.slice(2, -2)) });
    } else if (match[5] || match[6]) {
      nodes.push({ type: "em", children: parseInline(token.slice(1, -1)) });
    } else {
      nodes.push({ type: "link", href: token, children: [{ type: "text", value: token }] });
    }
    last = start + token.length;
  }

  if (last < text.length) nodes.push({ type: "text", value: text.slice(last) });
  return nodes;
}

const FENCE = /^\s{0,3}```\s*([\w+#.-]*)\s*$/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/;
const HR = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const UL = /^\s*[-*+]\s+(.*)$/;
const OL = /^\s*\d+[.)]\s+(.*)$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function splitRow(line: string): string[] {
  let row = line.trim();
  if (row.startsWith("|")) row = row.slice(1);
  if (row.endsWith("|")) row = row.slice(0, -1);
  return row.split("|").map((cell) => cell.trim());
}

function alignOf(cell: string): Align {
  const left = cell.startsWith(":");
  const right = cell.endsWith(":");
  return left && right ? "center" : right ? "right" : left ? "left" : null;
}

export function parseMarkdown(content: string): Block[] {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];

  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    blocks.push({ type: "paragraph", lines: paragraph.map(parseInline) });
    paragraph = [];
  };
  const flushList = () => {
    if (!list) return;
    blocks.push({ type: "list", ordered: list.ordered, items: list.items.map(parseInline) });
    list = null;
  };
  const flushAll = () => {
    flushParagraph();
    flushList();
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Fenced code block. An unclosed fence (a streaming answer) runs to the end.
    const fence = line.match(FENCE);
    if (fence) {
      flushAll();
      const code: string[] = [];
      let closed = false;
      for (i += 1; i < lines.length; i++) {
        if (FENCE.test(lines[i]) && lines[i].trim() === "```") {
          closed = true;
          break;
        }
        code.push(lines[i]);
      }
      blocks.push({ type: "code", lang: fence[1] ?? "", text: code.join("\n"), closed });
      continue;
    }

    if (!line.trim()) {
      flushAll();
      continue;
    }

    const heading = line.match(HEADING);
    if (heading) {
      flushAll();
      blocks.push({
        type: "heading",
        level: Math.min(heading[1].length, 4) as 1 | 2 | 3 | 4,
        content: parseInline(heading[2]),
      });
      continue;
    }

    if (HR.test(line)) {
      flushAll();
      blocks.push({ type: "hr" });
      continue;
    }

    // Table: a header row followed by a separator row.
    if (line.includes("|") && i + 1 < lines.length && TABLE_SEPARATOR.test(lines[i + 1]) && lines[i + 1].includes("-")) {
      flushAll();
      const header = splitRow(line);
      const align = splitRow(lines[i + 1]).map(alignOf);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].trim() && lines[i].includes("|"); i++) {
        rows.push(splitRow(lines[i]));
      }
      i -= 1;
      blocks.push({
        type: "table",
        header: header.map(parseInline),
        align,
        rows: rows.map((row) => row.map(parseInline)),
      });
      continue;
    }

    if (QUOTE.test(line)) {
      flushAll();
      const quoted: string[] = [];
      for (; i < lines.length && QUOTE.test(lines[i]); i++) {
        quoted.push(lines[i].match(QUOTE)![1]);
      }
      i -= 1;
      blocks.push({ type: "quote", blocks: parseMarkdown(quoted.join("\n")) });
      continue;
    }

    const ul = line.match(UL);
    const ol = ul ? null : line.match(OL);
    if (ul || ol) {
      flushParagraph();
      const ordered = Boolean(ol);
      if (list && list.ordered !== ordered) flushList();
      list ??= { ordered, items: [] };
      list.items.push((ul ?? ol)![1]);
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  flushAll();
  return blocks;
}
