import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { getAuthConfig } from "./auth.config.js";

describe("JWT_SECRET validation", () => {
  const original = process.env.JWT_SECRET;

  afterEach(() => {
    if (original === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = original;
  });

  it("rejects a missing secret", () => {
    delete process.env.JWT_SECRET;
    assert.throws(() => getAuthConfig(), /JWT_SECRET/);
  });

  it("rejects a short secret", () => {
    process.env.JWT_SECRET = "too-short";
    assert.throws(() => getAuthConfig(), /at least 32/);
  });

  it("rejects the public placeholder from .env.example", () => {
    process.env.JWT_SECRET = "replace_with_a_long_random_secret";
    assert.throws(() => getAuthConfig(), /placeholder/);
  });

  it("accepts a long random secret", () => {
    process.env.JWT_SECRET = "f".repeat(64);
    assert.equal(getAuthConfig().jwtSecret, "f".repeat(64));
  });
});
