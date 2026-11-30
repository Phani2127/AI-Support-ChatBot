import { Router } from "express";
import {
  chatController,
  streamChatController,
  createChatConversationController
} from "../controllers/chat.controller.js";

const router = Router();

router.post("/conversations", createChatConversationController);
router.post("/stream", streamChatController);
router.post("/", chatController);

export default router;
