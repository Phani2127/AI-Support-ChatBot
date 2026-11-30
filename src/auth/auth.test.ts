import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { after, before, beforeEach, describe, it } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";

// Must be set before the app (and the auth config) is loaded.
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123456";
process.env.BCRYPT_ROUNDS = "4";
process.env.OTP_RESEND_COOLDOWN_SECONDS = "0"; // enabled explicitly in its own tests
process.env.OTP_DAILY_EMAIL_LIMIT = "0";
process.env.AUTH_RATE_LIMIT_MAX = "1000"; // per-IP limiter; per-email OTP limits stay active
process.env.GEMINI_API_KEY ||= "dummy-key-never-called"; // clients are constructed on import
process.env.NODE_ENV = "development"; // app.ts reads this once on import

const { default: app } = await import("../app.js");
const { configureAuth } = await import("./auth.container.js");
const { createMemoryAuthRepository } = await import("./memory-auth.repository.js");
const { requireConversationOwner } = await import("./ownership.middleware.js");

const PASSWORD = "Str0ng!Passw0rd";
let repo: ReturnType<typeof createMemoryAuthRepository>;
let sentEmails: { to: string; otp: string }[];
let server: Server;
let base: string;

async function call(
  method: string,
  path: string,
  body?: unknown,
  token?: string,
): Promise<{ status: number; json: any }> {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

let emailSeq = 0;
async function registerUser(name = "Test User") {
  const email = `user${++emailSeq}@example.com`;
  const res = await call("POST", "/api/auth/register", {
    fullName: name,
    email,
    password: PASSWORD,
    confirmPassword: PASSWORD,
  });
  assert.equal(res.status, 201);
  return { email, token: res.json.accessToken as string, id: res.json.user.id as number };
}

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.close();
});

beforeEach(() => {
  repo = createMemoryAuthRepository();
  sentEmails = [];
  process.env.NODE_ENV = "development";
  configureAuth({
    repo,
    mailer: {
      async sendPasswordResetOtp({ to, otp }) {
        sentEmails.push({ to, otp });
      },
    },
  });
});

describe("registration", () => {
  it("registers a user, hashes the password and never returns it", async () => {
    const res = await call("POST", "/api/auth/register", {
      fullName: "Ada Lovelace",
      email: "Ada@Example.com",
      password: PASSWORD,
      confirmPassword: PASSWORD,
    });

    assert.equal(res.status, 201);
    assert.equal(res.json.user.email, "ada@example.com");
    assert.ok(res.json.accessToken);
    assert.ok(!JSON.stringify(res.json).includes("password"));
    assert.notEqual(repo.users[0].passwordHash, PASSWORD);
    assert.match(repo.users[0].passwordHash, /^\$2[aby]\$/);
  });

  it("rejects a duplicate email with 409 (case-insensitive)", async () => {
    await registerUser();
    const res = await call("POST", "/api/auth/register", {
      fullName: "Someone Else",
      email: repo.users[0].email.toUpperCase(),
      password: PASSWORD,
      confirmPassword: PASSWORD,
    });
    assert.equal(res.status, 409);
    assert.equal(repo.users.length, 1);
  });

  it("rejects weak passwords, mismatches and bad input with 400", async () => {
    const weak = await call("POST", "/api/auth/register", {
      fullName: "Weak Pass",
      email: "weak@example.com",
      password: "password",
      confirmPassword: "password",
    });
    assert.equal(weak.status, 400);
    assert.ok(weak.json.errors.password);

    const mismatch = await call("POST", "/api/auth/register", {
      fullName: "No Match",
      email: "nm@example.com",
      password: PASSWORD,
      confirmPassword: PASSWORD + "x",
    });
    assert.equal(mismatch.status, 400);
    assert.ok(mismatch.json.errors.confirmPassword);

    const empty = await call("POST", "/api/auth/register", {});
    assert.equal(empty.status, 400);
    assert.equal(repo.users.length, 0);
  });
});

describe("login and JWT validation", () => {
  it("logs in with valid credentials", async () => {
    const { email } = await registerUser("Grace Hopper");
    const res = await call("POST", "/api/auth/login", { email, password: PASSWORD });

    assert.equal(res.status, 200);
    assert.equal(res.json.user.fullName, "Grace Hopper");
    assert.equal(res.json.tokenType, "Bearer");

    const claims = jwt.decode(res.json.accessToken) as jwt.JwtPayload;
    assert.equal(claims.sub, String(res.json.user.id));
    assert.ok(claims.exp);
    assert.equal(res.json.passwordHash, undefined);
  });

  it("returns 401 with one message for wrong password and unknown email", async () => {
    const { email } = await registerUser();
    const wrongPassword = await call("POST", "/api/auth/login", { email, password: "Wrong!Pass1" });
    const unknown = await call("POST", "/api/auth/login", {
      email: "nobody@example.com",
      password: PASSWORD,
    });

    assert.equal(wrongPassword.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(wrongPassword.json.message, unknown.json.message);
  });

  it("GET /me works with a valid token", async () => {
    const { token, email } = await registerUser();
    const res = await call("GET", "/api/auth/me", undefined, token);
    assert.equal(res.status, 200);
    assert.equal(res.json.user.email, email);
  });

  it("rejects missing, malformed, tampered and wrongly-signed tokens with 401", async () => {
    const { token, id } = await registerUser();

    assert.equal((await call("GET", "/api/auth/me")).status, 401);
    assert.equal((await call("GET", "/api/auth/me", undefined, "garbage")).status, 401);
    assert.equal(
      (await call("GET", "/api/auth/me", undefined, token.slice(0, -3) + "abc")).status,
      401,
    );

    const forged = jwt.sign({ email: "x", tv: 0 }, "another-secret-another-secret-123456", {
      subject: String(id),
      issuer: "ai-customer-support",
    });
    assert.equal((await call("GET", "/api/auth/me", undefined, forged)).status, 401);

    const unsigned = jwt.sign({ email: "x", tv: 0 }, "", {
      algorithm: "none" as jwt.Algorithm,
      subject: String(id),
      issuer: "ai-customer-support",
    });
    assert.equal((await call("GET", "/api/auth/me", undefined, unsigned)).status, 401);
  });

  it("rejects an expired token with 401 TOKEN_EXPIRED", async () => {
    const { id, email } = await registerUser();
    const expired = jwt.sign({ email, tv: 0 }, process.env.JWT_SECRET!, {
      subject: String(id),
      issuer: "ai-customer-support",
      expiresIn: -10,
    });
    const res = await call("GET", "/api/auth/me", undefined, expired);
    assert.equal(res.status, 401);
    assert.equal(res.json.code, "TOKEN_EXPIRED");
  });

  it("logout revokes the token", async () => {
    const { token } = await registerUser();
    assert.equal((await call("POST", "/api/auth/logout", {}, token)).status, 200);
    assert.equal((await call("GET", "/api/auth/me", undefined, token)).status, 401);
  });
});

describe("chat authorization", () => {
  const protectedRequests: [string, string, unknown?][] = [
    ["POST", "/api/chat/conversations", {}],
    ["POST", "/api/chat", { message: "hi" }],
    ["POST", "/api/chat/stream", { message: "hi" }],
    ["POST", "/api/document-chat/conversations", { title: "x" }],
    ["GET", "/api/document-chat/conversations"],
    ["GET", "/api/document-chat/conversations/1/messages"],
    ["POST", "/api/document-chat/conversations/1/messages", { message: "hi" }],
    ["DELETE", "/api/document-chat/conversations/1/documents/1"],
    ["POST", "/api/gemini-chat", { message: "hi" }],
  ];

  it("returns 401 for Basic Chat, Document Chat and FAQ chat without a token", async () => {
    for (const [method, path, body] of protectedRequests) {
      const res = await call(method, path, body);
      assert.equal(res.status, 401, `${method} ${path}`);
    }
  });

  it("creates a basic chat conversation with a valid JWT", async () => {
    const { token } = await registerUser();
    const res = await call("POST", "/api/chat/conversations", {}, token);
    assert.equal(res.status, 201);
    assert.ok(res.json.conversationId);
  });

  it("hides another user's basic chat conversation (404) and ignores a spoofed userId", async () => {
    const owner = await registerUser();
    const intruder = await registerUser();
    const created = await call("POST", "/api/chat/conversations", {}, owner.token);
    const conversationId = created.json.conversationId;

    const send = await call(
      "POST",
      "/api/chat",
      { message: "hello", conversationId, userId: owner.id },
      intruder.token,
    );
    assert.equal(send.status, 404);

    const stream = await call(
      "POST",
      "/api/chat/stream",
      { message: "hello", conversationId, userId: owner.id },
      intruder.token,
    );
    assert.equal(stream.status, 404);
  });

  it("restricts document conversations to their owner", async () => {
    const owners = new Map([[7, 1]]); // conversation 7 belongs to user 1
    const guarded = express.Router();
    guarded.param(
      "id",
      requireConversationOwner(
        async (conversationId, userId) => owners.get(conversationId) === userId,
        "Document conversation not found.",
      ),
    );
    guarded.get("/:id", (_req, res) => {
      res.json({ ok: true });
    });

    const testApp = express();
    testApp.use((req, _res, next) => {
      req.user = { id: Number(req.headers["x-user"]), email: "", fullName: "" };
      next();
    });
    testApp.use(guarded);
    const testServer = testApp.listen(0);
    await new Promise((r) => testServer.once("listening", r));
    const url = `http://127.0.0.1:${(testServer.address() as AddressInfo).port}`;

    try {
      const ownerRes = await fetch(`${url}/7`, { headers: { "x-user": "1" } });
      const otherRes = await fetch(`${url}/7`, { headers: { "x-user": "2" } });
      const missingRes = await fetch(`${url}/999`, { headers: { "x-user": "1" } });
      const badRes = await fetch(`${url}/abc`, { headers: { "x-user": "1" } });

      assert.equal(ownerRes.status, 200);
      assert.equal(otherRes.status, 404);
      assert.equal(missingRes.status, 404); // indistinguishable from "not yours"
      assert.equal(badRes.status, 400);
    } finally {
      testServer.close();
    }
  });
});

describe("forgot password / OTP", () => {
  async function requestOtp(email: string) {
    const res = await call("POST", "/api/auth/forgot-password", { email });
    assert.equal(res.status, 200);
    return res.json as { otp?: string; message: string; email: string };
  }

  it("generates an OTP, stores only its hash and emails it", async () => {
    const { email } = await registerUser();
    const logs: string[] = [];
    const originalLog = console.log;
    console.log = (...args) => void logs.push(args.join(" "));
    let body;
    try {
      body = await requestOtp(email);
    } finally {
      console.log = originalLog;
    }

    assert.match(body.otp!, /^\d{6}$/);
    assert.equal(sentEmails[0].otp, body.otp);
    assert.ok(!JSON.stringify(repo.otps).includes(body.otp!));
    assert.equal(repo.otps[0].otpHash.length, 64);
    assert.ok(logs.some((l) => l.includes(body.otp!)), "dev console shows the OTP");
  });

  it("exposes the OTP only in development", async () => {
    const { email } = await registerUser();
    const logs: string[] = [];
    const originals = { log: console.log, info: console.info, warn: console.warn };
    const capture = (...args: unknown[]) => void logs.push(args.join(" "));
    console.log = console.info = console.warn = capture;

    process.env.NODE_ENV = "production";
    let production;
    try {
      production = await requestOtp(email);
    } finally {
      Object.assign(console, originals);
    }

    assert.equal(production.otp, undefined);
    assert.ok(!JSON.stringify(production).includes(sentEmails[0].otp), "not in response");
    assert.ok(!logs.some((l) => l.includes(sentEmails[0].otp)), "not in logs");

    delete process.env.NODE_ENV; // unset must also be treated as non-development
    const unset = await requestOtp(email.replace("user", "user")); // same email, 2nd request
    assert.equal(unset.otp, undefined);
  });

  it("does not reveal whether an email is registered", async () => {
    const { email } = await registerUser();
    const known = await requestOtp(email);
    const unknown = await requestOtp("ghost@example.com");

    assert.equal(sentEmails.length, 1);
    assert.equal(unknown.otp, undefined);
    assert.equal(typeof known.message, "string");
    assert.equal(unknown.email, "ghost@example.com");
  });

  it("rate limits OTP requests per email (429)", async () => {
    const { email } = await registerUser();
    for (let i = 0; i < 3; i++) await requestOtp(email);
    const res = await call("POST", "/api/auth/forgot-password", { email });
    assert.equal(res.status, 429);
  });

  it("rejects an invalid OTP and locks out after the maximum attempts", async () => {
    const { email } = await registerUser();
    const { otp } = await requestOtp(email);
    const wrong = otp === "000000" ? "111111" : "000000";

    for (let i = 0; i < 4; i++) {
      const res = await call("POST", "/api/auth/verify-otp", { email, otp: wrong });
      assert.equal(res.status, 400);
    }
    const locked = await call("POST", "/api/auth/verify-otp", { email, otp: wrong });
    assert.equal(locked.status, 429);

    // Even the correct code no longer works once locked.
    const correct = await call("POST", "/api/auth/verify-otp", { email, otp });
    assert.equal(correct.status, 429);
  });

  it("rejects an expired OTP", async () => {
    const { email } = await registerUser();
    const { otp } = await requestOtp(email);
    repo.otps[0].expiresAt = new Date(Date.now() - 1000);

    const res = await call("POST", "/api/auth/verify-otp", { email, otp });
    assert.equal(res.status, 400);
    assert.match(res.json.message, /expired/i);
  });

  it("prevents resetting a password without verifying the OTP", async () => {
    const { email } = await registerUser();
    const { otp } = await requestOtp(email);

    const res = await call("POST", "/api/auth/reset-password", {
      email,
      otp,
      password: "N3w!Password",
      confirmPassword: "N3w!Password",
    });
    assert.equal(res.status, 400);
    const login = await call("POST", "/api/auth/login", { email, password: PASSWORD });
    assert.equal(login.status, 200);
  });

  it("resets the password, consumes the OTP, revokes sessions and allows login with the new password", async () => {
    const { email, token } = await registerUser();
    const { otp } = await requestOtp(email);

    assert.equal((await call("POST", "/api/auth/verify-otp", { email, otp })).status, 200);

    // A verified OTP cannot be verified a second time.
    assert.equal((await call("POST", "/api/auth/verify-otp", { email, otp })).status, 400);

    const newPassword = "N3w!Password";
    const reset = await call("POST", "/api/auth/reset-password", {
      email,
      otp,
      password: newPassword,
      confirmPassword: newPassword,
    });
    assert.equal(reset.status, 200);

    // OTP is single use.
    const reuse = await call("POST", "/api/auth/reset-password", {
      email,
      otp,
      password: "An0ther!Pass",
      confirmPassword: "An0ther!Pass",
    });
    assert.equal(reuse.status, 400);
    assert.equal((await call("POST", "/api/auth/verify-otp", { email, otp })).status, 400);

    // Old session is invalidated; old password no longer works; new one does.
    assert.equal((await call("GET", "/api/auth/me", undefined, token)).status, 401);
    assert.equal(
      (await call("POST", "/api/auth/login", { email, password: PASSWORD })).status,
      401,
    );
    const login = await call("POST", "/api/auth/login", { email, password: newPassword });
    assert.equal(login.status, 200);
  });

  it("requires a strong, matching new password", async () => {
    const { email } = await registerUser();
    const { otp } = await requestOtp(email);
    await call("POST", "/api/auth/verify-otp", { email, otp });

    const weak = await call("POST", "/api/auth/reset-password", {
      email,
      otp,
      password: "weak",
      confirmPassword: "weak",
    });
    assert.equal(weak.status, 400);
  });
});

describe("email credit protection", () => {
  function reconfigure() {
    configureAuth({
      repo,
      mailer: {
        async sendPasswordResetOtp({ to, otp }) {
          sentEmails.push({ to, otp });
        },
      },
    });
  }

  const forgot = (email: string) => call("POST", "/api/auth/forgot-password", { email });

  it("sends no email and spends no credit for an unregistered email", async () => {
    const res = await forgot("never-registered@example.com");
    assert.equal(res.status, 200);
    assert.equal(sentEmails.length, 0);
    assert.equal(repo.otps.length, 0);
  });

  it("enforces a resend cooldown per email (429)", async () => {
    process.env.OTP_RESEND_COOLDOWN_SECONDS = "60";
    try {
      reconfigure();
      const { email } = await registerUser();
      const first = await forgot(email);
      assert.equal(first.status, 200);
      assert.equal(first.json.resendAfterSeconds, 60);

      const second = await forgot(email);
      assert.equal(second.status, 429);
      assert.equal(sentEmails.length, 1);

      // The cooldown also applies to unknown emails, so it cannot reveal accounts.
      assert.equal((await forgot("ghost2@example.com")).status, 200);
      assert.equal((await forgot("ghost2@example.com")).status, 429);
    } finally {
      process.env.OTP_RESEND_COOLDOWN_SECONDS = "0";
    }
  });

  it("stops sending once the daily email cap is reached", async () => {
    process.env.OTP_DAILY_EMAIL_LIMIT = "2";
    try {
      reconfigure();
      const a = await registerUser();
      const b = await registerUser();
      const c = await registerUser();
      assert.equal((await forgot(a.email)).status, 200);
      assert.equal((await forgot(b.email)).status, 200);
      assert.equal(sentEmails.length, 2);

      // Cap reached: refused for registered and unregistered emails alike.
      assert.equal((await forgot(c.email)).status, 429);
      assert.equal((await forgot("ghost3@example.com")).status, 429);
      assert.equal(sentEmails.length, 2);
    } finally {
      process.env.OTP_DAILY_EMAIL_LIMIT = "0";
    }
  });

  it("does not count unregistered emails towards the daily cap", async () => {
    process.env.OTP_DAILY_EMAIL_LIMIT = "1";
    try {
      reconfigure();
      const { email } = await registerUser();
      for (let i = 0; i < 3; i++) await forgot(`ghost-cap-${i}@example.com`);
      assert.equal((await forgot(email)).status, 200);
      assert.equal(sentEmails.length, 1);
    } finally {
      process.env.OTP_DAILY_EMAIL_LIMIT = "0";
    }
  });
});
