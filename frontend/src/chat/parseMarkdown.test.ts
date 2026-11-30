import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseInline, parseMarkdown, type Block, type Inline } from "./parseMarkdown.js";

const text = (value: string): Inline => ({ type: "text", value });

describe("parseInline", () => {
  it("parses bold, italic and inline code", () => {
    assert.deepEqual(parseInline("a **b** _c_ `d`"), [
      text("a "),
      { type: "strong", children: [text("b")] },
      text(" "),
      { type: "em", children: [text("c")] },
      text(" "),
      { type: "code", value: "d" },
    ]);
  });

  it("does not treat snake_case or math-like asterisks as emphasis", () => {
    assert.deepEqual(parseInline("use my_var_name here"), [text("use my_var_name here")]);
    assert.deepEqual(parseInline("2 * 3 * 4"), [text("2 * 3 * 4")]);
  });

  it("does not parse markdown inside inline code", () => {
    assert.deepEqual(parseInline("`**x**`"), [{ type: "code", value: "**x**" }]);
  });

  it("parses http(s) and mailto links", () => {
    const nodes = parseInline("see [docs](https://example.com/a?b=1) or [me](mailto:a@b.co)");
    assert.deepEqual(nodes[1], { type: "link", href: "https://example.com/a?b=1", children: [text("docs")] });
    assert.deepEqual(nodes[3], { type: "link", href: "mailto:a@b.co", children: [text("me")] });
  });

  it("never creates links for javascript: or data: URLs", () => {
    for (const bad of ["[x](javascript:alert(1))", "[x](data:text/html,<b>)", "[x](vbscript:run)"]) {
      assert.ok(!parseInline(bad).some((n) => n.type === "link"), bad);
    }
  });

  it("auto-links bare URLs without trailing punctuation", () => {
    const nodes = parseInline("Visit https://example.com/path, then (https://a.io).");
    const links = nodes.filter((n) => n.type === "link");
    assert.equal(links.length, 2);
    assert.equal((links[0] as { href: string }).href, "https://example.com/path");
    assert.equal((links[1] as { href: string }).href, "https://a.io");
  });

  it("keeps raw HTML as plain text", () => {
    const nodes = parseInline('<img src=x onerror="alert(1)"> <script>bad()</script>');
    assert.ok(nodes.every((n) => n.type === "text"));
    assert.match((nodes[0] as { value: string }).value, /<img src=x/);
  });
});

describe("parseMarkdown", () => {
  const types = (blocks: Block[]) => blocks.map((b) => b.type);

  it("returns nothing for empty input", () => {
    assert.deepEqual(parseMarkdown(""), []);
    assert.deepEqual(parseMarkdown("  \n \n"), []);
  });

  it("splits paragraphs on blank lines and keeps single line breaks", () => {
    const blocks = parseMarkdown("one\ntwo\n\nthree");
    assert.deepEqual(types(blocks), ["paragraph", "paragraph"]);
    assert.equal((blocks[0] as { lines: unknown[] }).lines.length, 2);
  });

  it("parses headings (capped at level 4)", () => {
    const blocks = parseMarkdown("# One\n###### Six");
    assert.deepEqual(blocks.map((b) => (b as { level: number }).level), [1, 4]);
  });

  it("parses unordered and ordered lists and switches between them", () => {
    const blocks = parseMarkdown("- a\n- b\n1. x\n2) y");
    assert.deepEqual(types(blocks), ["list", "list"]);
    assert.equal((blocks[0] as { ordered: boolean }).ordered, false);
    assert.equal((blocks[1] as { ordered: boolean }).ordered, true);
    assert.equal((blocks[0] as { items: unknown[] }).items.length, 2);
  });

  it("parses fenced code blocks with a language and keeps their content verbatim", () => {
    const [block] = parseMarkdown("```ts\nconst a = **1**;\n\n  indented\n```");
    assert.deepEqual(block, { type: "code", lang: "ts", text: "const a = **1**;\n\n  indented", closed: true });
  });

  it("treats an unclosed fence (streaming) as a code block to the end", () => {
    const blocks = parseMarkdown("Intro\n```js\nlet x = 1;");
    assert.deepEqual(types(blocks), ["paragraph", "code"]);
    assert.equal((blocks[1] as { closed: boolean }).closed, false);
    assert.equal((blocks[1] as { text: string }).text, "let x = 1;");
  });

  it("parses tables with alignment", () => {
    const [table] = parseMarkdown("| Name | Qty |\n| :--- | ---: |\n| Pen | 2 |\n| Ink | 10 |");
    assert.equal(table.type, "table");
    const t = table as Extract<Block, { type: "table" }>;
    assert.deepEqual(t.align, ["left", "right"]);
    assert.equal(t.header.length, 2);
    assert.equal(t.rows.length, 2);
    assert.deepEqual(t.rows[1][1], [text("10")]);
  });

  it("does not mistake a pipe in normal text for a table", () => {
    assert.deepEqual(types(parseMarkdown("a | b\nnot a separator")), ["paragraph"]);
  });

  it("parses block quotes (with nested content) and horizontal rules", () => {
    const blocks = parseMarkdown("> quoted **text**\n> more\n\n---\n\nafter");
    assert.deepEqual(types(blocks), ["quote", "hr", "paragraph"]);
    const quote = blocks[0] as Extract<Block, { type: "quote" }>;
    assert.equal(quote.blocks[0].type, "paragraph");
  });

  it("does not turn a list marker line into a rule", () => {
    assert.deepEqual(types(parseMarkdown("- - item")), ["list"]);
    assert.deepEqual(types(parseMarkdown("* * *")), ["hr"]);
  });

  it("handles Windows line endings", () => {
    assert.deepEqual(types(parseMarkdown("# T\r\n\r\n- a\r\n- b")), ["heading", "list"]);
  });
});
