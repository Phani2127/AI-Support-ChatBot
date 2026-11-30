/** @jsxRuntime automatic */
/** @jsxImportSource react */
// Renders the real components to HTML (no browser needed) and checks the output:
// that untrusted answer text stays inert, and that the accessibility wiring is present.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import DashboardHome from "./DashboardHome";
import Composer from "./chat/Composer";
import Markdown from "./chat/Markdown";
import { MessageBubble } from "./MessageBubble";
import OtpInput from "./auth/OtpInput";
import PasswordStrengthMeter from "./auth/PasswordStrengthMeter";
import UserMenu from "./auth/UserMenu";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

describe("DashboardHome", () => {
  const onNavigate = () => {};

  it("shows the product explainer for visitors", () => {
    const out = html(<DashboardHome onNavigate={onNavigate} />);
    assert.match(out, /ONE SMARTER SUPPORT WORKSPACE/);
    assert.match(out, /How AI Customer Support works/);
  });

  it("shows a personalized workspace dashboard after login", () => {
    const out = html(<DashboardHome onNavigate={onNavigate} userName="Maya Patel" />);
    assert.match(out, /Welcome back, <span[^>]*>Maya<\/span>/);
    assert.match(out, /Choose a workspace/);
    assert.match(out, /YOUR ASSISTANTS/);
    assert.ok(!out.includes("ONE SMARTER SUPPORT WORKSPACE"));
    assert.ok(!out.includes("How AI Customer Support works"));
  });
});

describe("Markdown (untrusted model output)", () => {
  it("shows raw HTML as text instead of creating elements", () => {
    const out = html(<Markdown content={'<img src=x onerror="alert(1)"> and <script>steal()</script>'} />);
    assert.ok(!out.includes("<img"), "no img element");
    assert.ok(!out.includes("<script"), "no script element");
    assert.ok(out.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"), "shown as escaped text");
  });

  it("never renders javascript: links, and opens real links safely", () => {
    const bad = html(<Markdown content="[click](javascript:alert(1))" />);
    assert.ok(!/href="javascript:/i.test(bad));
    assert.ok(!bad.includes("<a "));

    const good = html(<Markdown content="[docs](https://example.com/page)" />);
    assert.match(good, /<a [^>]*href="https:\/\/example\.com\/page"/);
    assert.match(good, /target="_blank"/);
    assert.match(good, /rel="noopener noreferrer nofollow"/);
  });

  it("renders headings, lists, tables and code blocks with a copy button", () => {
    const out = html(
      <Markdown
        content={[
          "## Title",
          "",
          "- one",
          "- two",
          "",
          "| A | B |",
          "| --- | --- |",
          "| 1 | 2 |",
          "",
          "```ts",
          "const x = 1;",
          "```",
        ].join("\n")}
      />
    );
    assert.match(out, /<h4[^>]*>Title<\/h4>/);
    assert.match(out, /<ul[^>]*><li[^>]*>one<\/li>/);
    assert.match(out, /<th[^>]*scope="col"[^>]*>A<\/th>/);
    assert.match(out, /<td[^>]*>2<\/td>/);
    assert.match(out, /<code>const x = 1;<\/code>/);
    assert.match(out, /aria-label="Copy ts snippet"/);
  });

  it("does not offer to copy a code block that is still streaming in", () => {
    const out = html(<Markdown content={"```js\nlet a = 1;"} />);
    assert.match(out, /let a = 1;/);
    assert.ok(!out.includes("Copy js snippet"));
  });
});

describe("MessageBubble", () => {
  it("offers Copy on a finished answer, not while it streams", () => {
    assert.match(html(<MessageBubble role="assistant" content="Hello" />), /aria-label="Copy answer"/);
    assert.ok(!html(<MessageBubble role="assistant" content="Hel" streaming />).includes("Copy answer"));
  });

  it("labels each speaker for screen readers", () => {
    assert.match(html(<MessageBubble role="user" content="hi" />), /You said: /);
    assert.match(html(<MessageBubble role="assistant" content="yo" />), /Assistant said: /);
    const error = html(<MessageBubble role="error" content="boom" />);
    assert.match(error, /role="alert"/);
    assert.match(error, /Error: /);
  });

  it("keeps a user's line breaks and escapes their text", () => {
    const out = html(<MessageBubble role="user" content={"a\n<b>b</b>"} />);
    assert.match(out, /whitespace-pre-wrap/);
    assert.ok(out.includes("&lt;b&gt;b&lt;/b&gt;"));
  });

  it("lists the sources of a finished answer", () => {
    const out = html(
      <MessageBubble role="assistant" content="Answer" sources={[{ fileName: "policy.pdf", chunkIndexes: [0, 2] }]} />
    );
    assert.match(out, /aria-label="Sources used for this answer"/);
    assert.match(out, /policy\.pdf/);
    assert.match(out, /sections 1, 3/);
    assert.ok(!html(<MessageBubble role="assistant" content="A" streaming sources={[{ fileName: "x.pdf", chunkIndexes: [1] }]} />).includes("x.pdf"));
  });
});

describe("Composer", () => {
  const base = { value: "", onChange: () => {}, onSubmit: () => {}, placeholder: "Ask", label: "Ask the assistant" };

  it("has an accessible name and a disabled Send when empty", () => {
    const out = html(<Composer {...base} loading={false} />);
    assert.match(out, /<textarea[^>]*aria-label="Ask the assistant"/);
    assert.ok(out.includes('disabled=""'), "the Send button carries the disabled attribute");
    assert.match(out, /Shift/);
  });

  it("enables Send once there is text", () => {
    const out = html(<Composer {...base} value="hello" loading={false} />);
    assert.ok(!out.includes('disabled=""'), "nothing is disabled");
    assert.match(out, /type="submit"/);
  });

  it("turns Send into Stop while an answer is streaming", () => {
    const out = html(<Composer {...base} loading onStop={() => {}} />);
    assert.match(out, />Stop</);
    assert.ok(!out.includes('type="submit"'));
  });
});

describe("auth components", () => {
  it("OtpInput renders six labelled boxes and supports one-time-code autofill", () => {
    const out = html(<OtpInput value="12" onChange={() => {}} labelledBy="lbl" />);
    assert.equal((out.match(/<input/g) ?? []).length, 6);
    assert.match(out, /role="group"[^>]*aria-labelledby="lbl"/);
    assert.match(out, /aria-label="Digit 1 of 6"/);
    assert.match(out, /aria-label="Digit 6 of 6"/);
    assert.equal((out.match(/autoComplete="one-time-code"|autocomplete="one-time-code"/gi) ?? []).length, 1);
    assert.match(out, /inputMode="numeric"|inputmode="numeric"/i);
    assert.match(out, /value="1"/);
    assert.match(out, /value="2"/);
  });

  it("PasswordStrengthMeter reports strength and each rule in text", () => {
    const strong = html(<PasswordStrengthMeter password="Abcdefghijk1!" id="m" />);
    assert.match(strong, /Password strength: Strong/);
    assert.ok(!strong.includes("(not met)"));

    const weak = html(<PasswordStrengthMeter password="abc" id="m" />);
    assert.match(weak, /Password strength: Weak/);
    assert.match(weak, /An uppercase letter<span class="sr-only"> \(not met\)/);
    assert.match(html(<PasswordStrengthMeter password="" id="m" />), /Choose a strong password/);
  });

  it("UserMenu is a closed, labelled disclosure with the user's initials", () => {
    const out = html(<UserMenu user={{ fullName: "Ada Lovelace", email: "ada@example.com" }} onLogout={() => {}} />);
    assert.match(out, /aria-expanded="false"/);
    assert.match(out, /aria-label="Account menu for Ada Lovelace"/);
    assert.match(out, />AL</);
    assert.ok(!out.includes("ada@example.com"), "details stay hidden until opened");
  });
});
