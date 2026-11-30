import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

// The reranker module builds Gemini clients on import; they are never called here.
process.env.GEMINI_API_KEY ||= "dummy-key-never-called";
const { getRerankConfig, rerankChunks } = await import("./document-reranker.service.js");

const NAMES = [
  "RERANK_ENABLED",
  "RERANK_CANDIDATES",
  "RERANK_MIN_SCORE",
  "RERANK_MODEL",
  "RERANK_TIMEOUT_MS",
  "RERANK_PASSAGE_CHARS",
] as const;
const original = Object.fromEntries(NAMES.map((n) => [n, process.env[n]]));

afterEach(() => {
  for (const name of NAMES) {
    if (original[name] === undefined) delete process.env[name];
    else process.env[name] = original[name];
  }
});

describe("rerank configuration", () => {
  it("is enabled by default with sensible limits", () => {
    for (const name of NAMES) delete process.env[name];
    const config = getRerankConfig();

    assert.equal(config.enabled, true);
    assert.equal(config.candidates, 20);
    assert.equal(config.minScore, 2);
    assert.equal(config.timeoutMs, 8000);
    assert.equal(config.maxPassageChars, 1200);
    assert.ok(config.model.length > 0);
  });

  it("can be switched off and tuned from the environment", () => {
    process.env.RERANK_ENABLED = "FALSE";
    process.env.RERANK_CANDIDATES = "30";
    process.env.RERANK_MIN_SCORE = "0";
    process.env.RERANK_MODEL = "my-model";
    const config = getRerankConfig();

    assert.equal(config.enabled, false);
    assert.equal(config.candidates, 30);
    assert.equal(config.minScore, 0);
    assert.equal(config.model, "my-model");
  });

  it("rejects invalid values with a clear message", () => {
    process.env.RERANK_CANDIDATES = "0";
    assert.throws(() => getRerankConfig(), /RERANK_CANDIDATES must be a number between 1 and 100/);

    process.env.RERANK_CANDIDATES = "20";
    process.env.RERANK_MIN_SCORE = "11";
    assert.throws(() => getRerankConfig(), /RERANK_MIN_SCORE/);

    process.env.RERANK_MIN_SCORE = "abc";
    assert.throws(() => getRerankConfig(), /RERANK_MIN_SCORE/);
  });
});

describe("rerankChunks", () => {
  const chunk = (i: number, content: string) => ({
    document_id: 1,
    file_name: "doc.pdf",
    chunk_index: i,
    content,
  });
  const config = {
    enabled: true,
    candidates: 20,
    model: "test",
    minScore: 2,
    timeoutMs: 1000,
    maxPassageChars: 1200,
  };

  it("labels passages with file name and chunk number and reorders by score", async () => {
    let labels: string[] = [];
    const result = await rerankChunks(
      "q",
      [chunk(0, "a"), chunk(1, "b"), chunk(2, "c"), chunk(3, "d"), chunk(4, "e"), chunk(5, "f")],
      3,
      config,
      async (_q, passages) => {
        labels = passages.map((p) => p.label);
        return [0, 1, 10, 9, 0, 5];
      }
    );

    assert.equal(labels[2], "doc.pdf (chunk 2)");
    assert.deepEqual(result.map((c) => c.chunk_index), [2, 3, 5]);
  });
});
