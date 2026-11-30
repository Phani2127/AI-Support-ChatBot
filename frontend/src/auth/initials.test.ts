import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { initialsOf } from "./initials.js";

describe("initialsOf", () => {
  it("uses the first letters of the first and last word", () => {
    assert.equal(initialsOf("Ada Lovelace"), "AL");
    assert.equal(initialsOf("  grace   brewster   murray hopper "), "GH");
  });

  it("handles one name, blank input and non-ASCII letters", () => {
    assert.equal(initialsOf("Madonna"), "M");
    assert.equal(initialsOf("   "), "?");
    assert.equal(initialsOf(""), "?");
    assert.equal(initialsOf("émile zola"), "ÉZ");
    assert.equal(initialsOf("𝒜da Lee"), "𝒜L"); // surrogate pair stays whole
  });
});
