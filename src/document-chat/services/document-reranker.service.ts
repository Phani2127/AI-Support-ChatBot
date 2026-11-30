import { GoogleGenAI } from "@google/genai";
import { chatModelName } from "./langchain.models.js";
import {
  RERANK_SYSTEM_PROMPT,
  buildRerankPrompt,
  parseScores,
  rerank,
  type PassageScorer,
} from "./rerank.js";
import type { RetrievedChunk } from "./document-retrieval.service.js";

export interface RerankConfig {
  enabled: boolean;
  /** How many chunks hybrid search returns for the reranker to choose from. */
  candidates: number;
  model: string;
  minScore: number;
  timeoutMs: number;
  maxPassageChars: number;
}

function readNumber(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;

  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${name} must be a number between ${min} and ${max}.`);
  }
  return value;
}

/** Read lazily so tests and dotenv can set the environment first. */
export function getRerankConfig(): RerankConfig {
  return {
    enabled: process.env.RERANK_ENABLED?.trim().toLowerCase() !== "false",
    candidates: Math.round(readNumber("RERANK_CANDIDATES", 20, 1, 100)),
    model: process.env.RERANK_MODEL?.trim() || chatModelName,
    minScore: readNumber("RERANK_MIN_SCORE", 2, 0, 10),
    timeoutMs: Math.round(readNumber("RERANK_TIMEOUT_MS", 8000, 500, 60_000)),
    maxPassageChars: Math.round(readNumber("RERANK_PASSAGE_CHARS", 1200, 100, 8000)),
  };
}

let client: GoogleGenAI | undefined;

/** Gemini as a listwise reranker: one call scores every candidate against the question. */
function createGeminiScorer(model: string, maxPassageChars: number): PassageScorer {
  return async (question, passages, signal) => {
    client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const response = await client.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [{ text: buildRerankPrompt(question, passages, maxPassageChars) }],
        },
      ],
      config: {
        systemInstruction: RERANK_SYSTEM_PROMPT,
        temperature: 0,
        responseMimeType: "application/json",
        responseJsonSchema: {
          type: "object",
          properties: {
            scores: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "integer" },
                  score: { type: "number" },
                },
                required: ["id", "score"],
              },
            },
          },
          required: ["scores"],
        },
        abortSignal: signal,
      },
    });

    const usage = response.usageMetadata;
    console.log(
      `[token-usage] Rerank: input=${usage?.promptTokenCount ?? "unknown"}, ` +
        `output=${usage?.candidatesTokenCount ?? "unknown"}, total=${usage?.totalTokenCount ?? "unknown"}`
    );

    const scores = parseScores(response.text ?? "", passages.length);
    if (!scores) throw new Error("model returned no usable scores");
    return scores;
  };
}

/**
 * Re-scores retrieved chunks against the question and keeps the best `topK`.
 * Falls back to the original hybrid-search order if the model call fails.
 */
export async function rerankChunks(
  question: string,
  chunks: RetrievedChunk[],
  topK: number,
  config: RerankConfig = getRerankConfig(),
  score: PassageScorer = createGeminiScorer(config.model, config.maxPassageChars)
): Promise<RetrievedChunk[]> {
  const { items } = await rerank(
    question,
    chunks,
    (chunk) => `${chunk.file_name} (chunk ${chunk.chunk_index})`,
    {
      topK,
      minScore: config.minScore,
      timeoutMs: config.timeoutMs,
      maxPassageChars: config.maxPassageChars,
      score,
    }
  );

  return items;
}
