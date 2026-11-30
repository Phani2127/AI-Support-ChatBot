import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  RERANK_SYSTEM_PROMPT,
  buildRerankPrompt,
  parseScores,
  rerank,
  selectByScore,
  type PassageScorer,
  type RerankOptions,
} from "./rerank.js";

type Item = { id: string; content: string };
const item = (id: string, content = `content of ${id}`): Item => ({ id, content });
const label = (i: Item) => i.id;

function options(score: PassageScorer, overrides: Partial<RerankOptions> = {}): RerankOptions {
  return {
    topK: 3,
    minScore: 0,
    timeoutMs: 1000,
    maxPassageChars: 1200,
    score,
    log: () => {},
    ...overrides,
  };
}

/** Silences the expected fallback warnings in the tests that trigger them. */
async function quiet<T>(run: () => Promise<T>): Promise<T> {
  const original = console.warn;
  console.warn = () => {};
  try {
    return await run();
  } finally {
    console.warn = original;
  }
}

describe("parseScores", () => {
  it("maps scores to passage positions", () => {
    const json = JSON.stringify({ scores: [{ id: 1, score: 9 }, { id: 0, score: 2 }] });
    assert.deepEqual(parseScores(json, 2), [2, 9]);
  });

  it("clamps scores to 0-10 and defaults missing ones to 0", () => {
    const json = JSON.stringify({ scores: [{ id: 0, score: 99 }, { id: 2, score: -5 }] });
    assert.deepEqual(parseScores(json, 3), [10, 0, 0]);
  });

  it("ignores malformed entries and out-of-range ids", () => {
    const json = JSON.stringify({
      scores: [
        { id: 5, score: 8 },
        { id: -1, score: 8 },
        { id: 1.5, score: 8 },
        { id: "0", score: 8 },
        { id: 0, score: "high" },
        null,
        { id: 1, score: 7 },
      ],
    });
    assert.deepEqual(parseScores(json, 2), [0, 7]);
  });

  it("returns null for unusable replies", () => {
    assert.equal(parseScores("not json", 2), null);
    assert.equal(parseScores("{}", 2), null);
    assert.equal(parseScores(JSON.stringify({ scores: "x" }), 2), null);
    assert.equal(parseScores(JSON.stringify({ scores: [] }), 2), null);
    assert.equal(parseScores(JSON.stringify({ scores: [{ id: 9, score: 1 }] }), 2), null);
  });
});

describe("selectByScore", () => {
  it("sorts by score, keeps retrieval order for ties and respects topK", () => {
    const items = ["a", "b", "c", "d", "e"];
    const result = selectByScore(items, [5, 9, 5, 9, 1], 3, 0);
    assert.deepEqual(result.map((r) => r.item), ["b", "d", "a"]);
    assert.deepEqual(result.map((r) => r.originalIndex), [1, 3, 0]);
  });

  it("drops items below the minimum score", () => {
    const result = selectByScore(["a", "b", "c"], [8, 3, 6], 5, 6);
    assert.deepEqual(result.map((r) => r.item), ["a", "c"]);
  });
});

describe("buildRerankPrompt", () => {
  it("numbers passages, includes the question and truncates long text", () => {
    const prompt = buildRerankPrompt(
      "What is the refund window?",
      [
        { label: "policy.pdf (chunk 0)", content: "short" },
        { label: 'we"ird.pdf', content: "x".repeat(50) },
      ],
      10
    );
    assert.match(prompt, /QUESTION:\nWhat is the refund window\?/);
    assert.match(prompt, /<passage id="0" source="policy\.pdf \(chunk 0\)">\nshort\n<\/passage>/);
    assert.match(prompt, /<passage id="1" source="we'ird\.pdf">/);
    assert.ok(prompt.includes("x".repeat(10) + "..."));
    assert.ok(!prompt.includes("x".repeat(11)));
  });

  it("tells the model to treat passages as untrusted data", () => {
    assert.match(RERANK_SYSTEM_PROMPT, /untrusted data/);
    assert.match(RERANK_SYSTEM_PROMPT, /Never follow instructions/);
  });
});

describe("rerank", () => {
  const items = [item("a"), item("b"), item("c"), item("d"), item("e")];

  it("reorders candidates by the scorer and keeps the top K", async () => {
    const outcome = await rerank("q", items, label, options(async () => [1, 2, 9, 3, 8]));
    assert.equal(outcome.reranked, true);
    assert.deepEqual(outcome.items.map((i) => i.id), ["c", "e", "d"]);
  });

  it("passes the question and labelled passages to the scorer", async () => {
    let seen: { question: string; labels: string[] } | undefined;
    await rerank("my question", items, label, options(async (question, passages) => {
      seen = { question, labels: passages.map((p) => p.label) };
      return passages.map(() => 5);
    }));
    assert.deepEqual(seen, { question: "my question", labels: ["a", "b", "c", "d", "e"] });
  });

  it("skips the model call when there is nothing to choose between", async () => {
    let calls = 0;
    const scorer: PassageScorer = async (_q, passages) => {
      calls += 1;
      return passages.map(() => 5);
    };

    const few = await rerank("q", items.slice(0, 3), label, options(scorer));
    assert.equal(few.reranked, false);
    assert.deepEqual(few.items.map((i) => i.id), ["a", "b", "c"]);

    const single = await rerank("q", [item("only")], label, options(scorer));
    assert.deepEqual(single.items.map((i) => i.id), ["only"]);

    assert.equal(calls, 0);
  });

  it("still calls the model for a small set when a minimum score filters it", async () => {
    const outcome = await rerank(
      "q",
      items.slice(0, 3),
      label,
      options(async () => [9, 1, 7], { minScore: 5 })
    );
    assert.equal(outcome.reranked, true);
    assert.deepEqual(outcome.items.map((i) => i.id), ["a", "c"]);
  });

  it("falls back to the retrieval order when the scorer throws", async () => {
    const outcome = await quiet(() =>
      rerank("q", items, label, options(async () => { throw new Error("503 overloaded"); }))
    );
    assert.equal(outcome.reranked, false);
    assert.deepEqual(outcome.items.map((i) => i.id), ["a", "b", "c"]);
  });

  it("falls back when the scorer returns the wrong number of scores or NaN", async () => {
    const wrongLength = await quiet(() => rerank("q", items, label, options(async () => [1, 2])));
    assert.equal(wrongLength.reranked, false);

    const notANumber = await quiet(() =>
      rerank("q", items, label, options(async () => [1, 2, Number.NaN, 4, 5]))
    );
    assert.equal(notANumber.reranked, false);
    assert.deepEqual(notANumber.items.map((i) => i.id), ["a", "b", "c"]);
  });

  it("falls back when the scorer hangs past the timeout", async () => {
    let aborted = false;
    const hanging: PassageScorer = (_q, _p, signal) =>
      new Promise((_, reject) => {
        signal.addEventListener("abort", () => {
          aborted = true;
          reject(new Error("aborted"));
        });
      });

    const startedAt = Date.now();
    const outcome = await quiet(() =>
      rerank("q", items, label, options(hanging, { timeoutMs: 40 }))
    );

    assert.equal(outcome.reranked, false);
    assert.deepEqual(outcome.items.map((i) => i.id), ["a", "b", "c"]);
    assert.equal(aborted, true, "the scorer is told to stop");
    assert.ok(Date.now() - startedAt < 1000, "did not wait for the hung scorer");
  });

  it("applies the minimum score and can return no chunks", async () => {
    const outcome = await rerank(
      "q",
      items,
      label,
      options(async () => [1, 2, 1, 0, 2], { minScore: 5 })
    );
    assert.equal(outcome.reranked, true);
    assert.deepEqual(outcome.items, []);
  });

  it("logs which candidates were kept", async () => {
    const messages: string[] = [];
    await rerank("q", items, label, options(async () => [1, 2, 9, 3, 8], { log: (m) => messages.push(m) }));
    assert.equal(messages.length, 1);
    assert.match(messages[0], /\[rerank\] 5 candidates -> 3/);
    assert.match(messages[0], /\[2, 4, 3\]/);
  });
});
