import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isValidEmail,
  normalizeOtp,
  passwordStrength,
  validateFullName,
} from "./authValidation.js";
import {
  normalizeEmail,
  parseRegisterInput,
  passwordProblems,
} from "../../../src/auth/validation.js";

describe("passwordStrength", () => {
  it("scores nothing as 0 and grades by how many rules pass", () => {
    assert.equal(passwordStrength("").score, 0);
    assert.equal(passwordStrength("abc").score, 1); // lowercase only
    assert.equal(passwordStrength("abcdefgh").label, "Weak"); // length + lowercase
    assert.equal(passwordStrength("Abcdefg1").score, 2); // 4 of 5 rules
    assert.equal(passwordStrength("Abcdef1!").label, "Good"); // all rules, 8 chars
    assert.equal(passwordStrength("Abcdefghijk1!").label, "Strong"); // all rules, 12+ chars
  });

  it("flags passwords longer than bcrypt's 72-byte limit as invalid", () => {
    const long = "Aa1!" + "x".repeat(70);
    const strength = passwordStrength(long);
    assert.equal(strength.tooLong, true);
    assert.equal(strength.valid, false);
    // multi-byte characters count by bytes, like the server
    assert.equal(passwordStrength("Aa1!" + "é".repeat(35)).tooLong, true);
  });

  it("lists which rules are met", () => {
    const checks = passwordStrength("password1").checks;
    assert.deepEqual(
      checks.map((c) => [c.id, c.passed]),
      [["length", true], ["lower", true], ["upper", false], ["number", true], ["special", false]]
    );
  });

  it("agrees with the server's password rules for many samples", () => {
    const samples = [
      "", "short", "alllowercase", "ALLUPPERCASE", "NoNumbers!", "nonumber1!", "NOLOWER1!",
      "Valid1!pass", "Valid1pass", "Abcdef1!", "Abcdef1", "P@ssw0rd", "pässwörd1A!",
      "Aa1!" + "x".repeat(68), "Aa1!" + "x".repeat(69), "Aa1!" + "é".repeat(34), "Aa1!" + "é".repeat(35),
      "        ", "12345678", "Str0ng!Passw0rd",
    ];
    for (const sample of samples) {
      assert.equal(
        passwordStrength(sample).valid,
        passwordProblems(sample).length === 0,
        `client and server disagree for ${JSON.stringify(sample)}`
      );
    }
  });
});

describe("isValidEmail", () => {
  it("agrees with the server's email check", () => {
    const samples = [
      "a@b.co", "A@B.CO", " a@b.co ", "a@b", "a@b.c", "a b@c.de", "@b.co", "a@.co",
      "plain", "", "a@b.co" + "x".repeat(260), "first.last+tag@sub.example.com", "a@@b.co",
    ];
    for (const sample of samples) {
      assert.equal(isValidEmail(sample), normalizeEmail(sample) !== null, `email ${JSON.stringify(sample)}`);
    }
  });
});

describe("validateFullName", () => {
  it("accepts normal names and rejects empty, tiny, huge and markup-like ones", () => {
    assert.equal(validateFullName("Ada Lovelace"), null);
    assert.equal(validateFullName("  Ada   Lovelace "), null);
    assert.ok(validateFullName(""));
    assert.ok(validateFullName("A"));
    assert.ok(validateFullName("x".repeat(101)));
    assert.ok(validateFullName("<script>"));
  });

  it("agrees with the server's name rule", () => {
    for (const name of ["Ada", "A", "", "  B  ", "x".repeat(100), "x".repeat(101), "a<b", "Zoë Müller"]) {
      let serverAccepts = true;
      try {
        parseRegisterInput({
          fullName: name,
          email: "a@b.co",
          password: "Str0ng!Passw0rd",
          confirmPassword: "Str0ng!Passw0rd",
        });
      } catch {
        serverAccepts = false;
      }
      assert.equal(validateFullName(name) === null, serverAccepts, `name ${JSON.stringify(name)}`);
    }
  });
});

describe("normalizeOtp", () => {
  it("keeps digits only, at most 6", () => {
    assert.equal(normalizeOtp("123456"), "123456");
    assert.equal(normalizeOtp("12 34-56"), "123456");
    assert.equal(normalizeOtp("1234567890"), "123456");
    assert.equal(normalizeOtp("abc"), "");
    assert.equal(normalizeOtp("Code: 482 913"), "482913");
  });
});
