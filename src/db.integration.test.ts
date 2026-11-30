// Integration tests for the Prisma-backed data layer.
//
// Opt-in: runs only when TEST_DB_NAME names a database that already has the Prisma
// migrations applied (use a throwaway database, never your dev data), e.g.
//   createdb prisma_verify && DATABASE_URL=.../prisma_verify npx prisma migrate deploy
//   TEST_DB_NAME=prisma_verify npm test
import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

const testDb = process.env.TEST_DB_NAME;

describe("Prisma data layer (database)", { skip: !testDb && "set TEST_DB_NAME to run" }, () => {
  // Resolved in before(): the modules read the DB_* variables when first imported.
  let prisma: typeof import("./config/prisma.js").prisma;
  let pool: typeof import("./config/database.js").pool;
  let authRepo: typeof import("./auth/auth.repository.js").prismaAuthRepository;
  let DuplicateEmailError: typeof import("./auth/auth.repository.js").DuplicateEmailError;
  let support: typeof import("./services/conversation.service.js");
  let docConv: typeof import("./document-chat/services/document-conversation.service.js");
  let docMgmt: typeof import("./document-chat/services/document-management.service.js");
  let docUpload: typeof import("./document-chat/services/document-upload.service.js");
  let orders: typeof import("./services/order.service.js");

  const stamp = Date.now();
  const emailA = `a-${stamp}@example.com`;
  const emailB = `b-${stamp}@example.com`;
  let userA: number;
  let userB: number;

  before(async () => {
    process.env.DB_NAME = testDb!;
    process.env.GEMINI_API_KEY ||= "dummy-key-never-called";
    process.env.JWT_SECRET ||= "test-secret-test-secret-test-secret-123456";

    ({ prisma } = await import("./config/prisma.js"));
    ({ pool } = await import("./config/database.js"));
    ({ prismaAuthRepository: authRepo, DuplicateEmailError } = await import("./auth/auth.repository.js"));
    support = await import("./services/conversation.service.js");
    docConv = await import("./document-chat/services/document-conversation.service.js");
    docMgmt = await import("./document-chat/services/document-management.service.js");
    docUpload = await import("./document-chat/services/document-upload.service.js");
    orders = await import("./services/order.service.js");

    userA = (await authRepo.createUser({ fullName: "User A", email: emailA, passwordHash: "hash-a" })).id;
    userB = (await authRepo.createUser({ fullName: "User B", email: emailB, passwordHash: "hash-b" })).id;
  });

  after(async () => {
    // Cascades remove the users' conversations, messages and OTPs.
    await prisma.user.deleteMany({ where: { id: { in: [userA, userB] } } });
    await prisma.order.deleteMany({ where: { orderNumber: `T-${stamp}` } });
    await prisma.$disconnect();
    await pool.end();
  });

  describe("auth repository", () => {
    it("finds users case-insensitively and returns plain numbers", async () => {
      const byEmail = await authRepo.findUserByEmail(emailA.toUpperCase().toLowerCase());
      assert.equal(byEmail?.id, userA);
      assert.equal(typeof byEmail?.id, "number");
      assert.equal((await authRepo.findUserById(userB))?.email, emailB);
      assert.equal(await authRepo.findUserByEmail("nobody@example.com"), null);
    });

    it("rejects a duplicate email regardless of case", async () => {
      await assert.rejects(
        authRepo.createUser({ fullName: "Dup", email: emailA.toUpperCase(), passwordHash: "x" }),
        DuplicateEmailError,
      );
    });

    it("revokes sessions by bumping the token version", async () => {
      const before = (await authRepo.findUserById(userA))!.tokenVersion;
      await authRepo.bumpTokenVersion(userA);
      assert.equal((await authRepo.findUserById(userA))!.tokenVersion, before + 1);
    });

    it("runs the OTP lifecycle: replace, attempts, verify, single-use reset", async () => {
      const future = new Date(Date.now() + 60_000);
      await authRepo.createOtp(userA, "a".repeat(64), future);
      await authRepo.createOtp(userA, "b".repeat(64), future); // invalidates the first

      const active = (await authRepo.findActiveOtp(userA))!;
      assert.equal(active.otpHash, "b".repeat(64));
      assert.equal(active.attempts, 0);

      assert.equal(await authRepo.incrementOtpAttempts(active.id), 1);
      assert.equal(await authRepo.incrementOtpAttempts(active.id), 2);

      // Not verified yet: reset must be refused.
      assert.equal(await authRepo.resetPassword(userA, active.id, "new-hash"), false);

      await authRepo.markOtpVerified(active.id);
      const versionBefore = (await authRepo.findUserById(userA))!.tokenVersion;
      assert.equal(await authRepo.resetPassword(userA, active.id, "new-hash"), true);

      const user = (await authRepo.findUserById(userA))!;
      assert.equal(user.passwordHash, "new-hash");
      assert.equal(user.tokenVersion, versionBefore + 1);

      // Consumed: cannot be used or found again.
      assert.equal(await authRepo.resetPassword(userA, active.id, "again"), false);
      assert.equal(await authRepo.findActiveOtp(userA), null);
    });

    it("refuses to reset with an expired OTP", async () => {
      await authRepo.createOtp(userB, "c".repeat(64), new Date(Date.now() - 1000));
      const otp = (await authRepo.findActiveOtp(userB))!;
      await authRepo.markOtpVerified(otp.id);
      assert.equal(await authRepo.resetPassword(userB, otp.id, "nope"), false);
    });
  });

  describe("FAQ + orders chat conversations", () => {
    it("scopes conversations to their owner", async () => {
      const id = await support.createConversation(userA);
      assert.equal(typeof id, "number");
      assert.equal(await support.conversationExists(id, userA), true);
      assert.equal(await support.conversationExists(id, userB), false);
      assert.equal(await support.conversationExists(id + 100000, userA), false);
    });

    it("stores messages, history, summary and trims summarized messages", async () => {
      const id = await support.createConversation(userA);
      assert.equal(await support.getConversationSummary(id), null);

      for (let i = 1; i <= 15; i++) {
        await support.saveMessage(id, i % 2 ? "user" : "assistant", `m${i}`);
      }

      const history = await support.getConversationHistory(id);
      assert.deepEqual(history.map((m) => m.content), ["m6", "m7", "m8", "m9", "m10", "m11", "m12", "m13", "m14", "m15"]);
      assert.equal(history[0].role, "assistant");
      assert.equal(typeof history[0].id, "number");

      // Everything except the most recent KEEP_RECENT_MESSAGES (env-configurable)
      const keep = support.KEEP_RECENT_MESSAGES;
      const older = await support.getMessagesToSummarize(id);
      assert.deepEqual(
        older.map((m) => m.content),
        Array.from({ length: 15 - keep }, (_, i) => `m${i + 1}`),
      );

      await support.saveConversationSummary(id, "a summary");
      assert.equal(await support.getConversationSummary(id), "a summary");

      await support.deleteSummarizedMessages(id, older.map((m) => m.id));
      assert.equal((await support.getMessagesToSummarize(id)).length, 0);
      assert.equal((await support.getConversationHistory(id)).length, Math.min(10, keep));
    });

    it("rejects roles the CHECK constraint does not allow", async () => {
      const id = await support.createConversation(userA);
      await assert.rejects(support.saveMessage(id, "system" as never, "x"));
    });

    it("looks orders up and keeps the string total contract", async () => {
      await prisma.order.create({
        data: { orderNumber: `T-${stamp}`, customerName: "Tester", status: "Shipped", totalAmount: "12.5" },
      });
      assert.deepEqual(await orders.getOrderStatus(`T-${stamp}`), {
        order_number: `T-${stamp}`,
        customer_name: "Tester",
        status: "Shipped",
        total_amount: "12.50",
      });
      assert.equal(await orders.getOrderStatus("missing"), null);
    });
  });

  describe("document chat", () => {
    it("scopes document conversations and lists only the owner's non-empty ones", async () => {
      const mine = await docConv.createDocumentConversation(userA, "Mine");
      const theirs = await docConv.createDocumentConversation(userB, "Theirs");
      const empty = await docConv.createDocumentConversation(userA);

      assert.equal(await docConv.documentConversationExists(mine, userA), true);
      assert.equal(await docConv.documentConversationExists(mine, userB), false);

      const file = (name: string) =>
        ({ originalname: name, mimetype: "text/plain", size: 3, path: `uploads/${name}` }) as Express.Multer.File;
      const first = await docUpload.saveAndAttachDocument(file("one.txt"), mine);
      const second = await docUpload.saveAndAttachDocument(file("two.txt"), mine);
      await docUpload.saveAndAttachDocument(file("other.txt"), theirs);

      const list = await docConv.listDocumentConversations(userA);
      const entry = list.find((c) => c.id === mine)!;
      assert.deepEqual(entry.file_names, ["one.txt", "two.txt"]);
      assert.equal(entry.title, "Mine");
      assert.ok(!list.some((c) => c.id === theirs), "other user's conversation is hidden");
      assert.ok(!list.some((c) => c.id === empty), "conversations without documents are hidden");

      const docs = await docMgmt.getConversationDocuments(mine);
      assert.deepEqual(docs.map((d) => d.id), [second.id, first.id]); // newest first
      assert.equal(docs[0].file_name, "two.txt");
      assert.equal(typeof docs[0].id, "number");

      // Deleting a document keeps the conversation while others remain...
      assert.deepEqual(await docMgmt.deleteConversationDocument(mine, first.id), {
        deleted: true,
        conversationDeleted: false,
      });
      // ...and removes it with the last one. Wrong conversation / unknown ids are not found.
      assert.deepEqual(await docMgmt.deleteConversationDocument(theirs, second.id), {
        deleted: false,
        conversationDeleted: false,
      });
      assert.deepEqual(await docMgmt.deleteConversationDocument(mine, second.id), {
        deleted: true,
        conversationDeleted: true,
      });
      assert.equal(await docConv.documentConversationExists(mine, userA), false);

      await prisma.documentConversation.deleteMany({ where: { id: { in: [theirs, empty] } } });
    });

    it("attaching to a missing conversation fails and leaves no orphan document", async () => {
      const before = await prisma.document.count();
      await assert.rejects(
        docUpload.saveAndAttachDocument(
          { originalname: "x.txt", mimetype: "text/plain", size: 1, path: "uploads/x.txt" } as Express.Multer.File,
          987654321,
        ),
        /not found/i,
      );
      assert.equal(await prisma.document.count(), before);
    });

    it("keeps message order and clears history", async () => {
      const id = await docConv.createDocumentConversation(userA);
      for (let i = 1; i <= 4; i++) {
        await docConv.saveDocumentMessage(id, i % 2 ? "user" : "assistant", `d${i}`);
      }
      assert.deepEqual((await docConv.getDocumentMessages(id, 3)).map((m) => m.content), ["d2", "d3", "d4"]);
      await docConv.clearDocumentMessages(id);
      assert.deepEqual(await docConv.getDocumentMessages(id), []);
    });
  });
});
