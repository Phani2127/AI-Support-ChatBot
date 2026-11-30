import { Router } from "express";
import { requireConversationOwner } from "../../auth/ownership.middleware.js";
import { documentConversationExists } from "../services/document-conversation.service.js";
import { documentUpload } from "../middleware/document-upload.middleware.js";
import {
  askQuestion,
  createConversation,
  deleteDocument,
  getMessages,
  listConversations,
  listDocuments,
  streamQuestion,
  uploadDocument,
} from "../controllers/document-chat.controller.js";

const router = Router();

// Every route containing :conversationId is restricted to that conversation's owner.
// Runs before the handlers (and before multer, so nothing is written to disk for
// non-owners). The caller is already authenticated by requireAuth in app.ts.
router.param(
  "conversationId",
  requireConversationOwner(
    documentConversationExists,
    "Document conversation not found."
  )
);

// Conversations
router.get("/conversations", listConversations);
router.post("/conversations", createConversation);

// Documents in a conversation
router.post(
  "/conversations/:conversationId/upload",
  documentUpload.single("file"),
  uploadDocument
);
router.get("/conversations/:conversationId/documents", listDocuments);
router.delete(
  "/conversations/:conversationId/documents/:documentId",
  deleteDocument
);

// Chat
router.get("/conversations/:conversationId/messages", getMessages);
router.post("/conversations/:conversationId/messages", askQuestion);
router.post("/conversations/:conversationId/messages/stream", streamQuestion);

export default router;
