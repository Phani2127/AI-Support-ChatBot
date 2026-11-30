import { randomUUID } from "node:crypto";
import { ChatMessage } from "../types/chat.types.js";

// In-memory conversation store used by the basic chat (/api/chat).
// History is lost when the server restarts.
interface StoredConversation {
  userId: number;
  messages: ChatMessage[];
}

const conversations = new Map<string, StoredConversation>();

export function createConversation(userId: number): string {
  const conversationId = randomUUID();

  conversations.set(conversationId, { userId, messages: [] });

  return conversationId;
}

/**
 * The conversation's messages, or undefined when it does not exist OR belongs to
 * another user (callers answer 404 either way, so ids cannot be probed).
 */
export function getConversation(
  conversationId: string,
  userId: number
): ChatMessage[] | undefined {
  const conversation = conversations.get(conversationId);

  return conversation?.userId === userId ? conversation.messages : undefined;
}

export function saveMessage(
  conversationId: string,
  userId: number,
  message: ChatMessage
): void {
  const history = getConversation(conversationId, userId);

  if (!history) {
    throw new Error("Conversation not found");
  }

  history.push(message);
}
