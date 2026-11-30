import { prisma, toNumber } from "../config/prisma.js";

export interface Message {
  id: number;
  conversation_id: number;
  role: "user" | "assistant";
  content: string;
  created_at: Date | null;
}

function toMessage(row: {
  id: bigint;
  conversationId: bigint;
  role: string;
  content: string;
  createdAt: Date | null;
}): Message {
  return {
    id: toNumber(row.id),
    conversation_id: toNumber(row.conversationId),
    role: row.role as Message["role"],
    content: row.content,
    created_at: row.createdAt,
  };
}

// Create a new conversation owned by the user
export async function createConversation(userId: number): Promise<number> {
  const conversation = await prisma.conversation.create({
    data: { userId },
    select: { id: true },
  });

  return toNumber(conversation.id);
}

// Check whether a conversation exists AND belongs to this user (false for both
// "missing" and "someone else's", so callers answer 404 without leaking which)
export async function conversationExists(
  conversationId: number,
  userId: number
): Promise<boolean> {
  const count = await prisma.conversation.count({
    where: { id: conversationId, userId },
  });

  return count > 0;
}

// Save a message in an existing conversation
export async function saveMessage(
  conversationId: number,
  role: "user" | "assistant",
  content: string
): Promise<void> {
  await prisma.$transaction([
    prisma.message.create({ data: { conversationId, role, content } }),
    // Update the conversation's last activity time
    prisma.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    }),
  ]);
}

// Retrieve last 10 messages in a conversation (oldest first)
export async function getConversationHistory(
  conversationId: number
): Promise<Message[]> {
  const recent = await prisma.message.findMany({
    where: { conversationId },
    orderBy: { id: "desc" },
    take: 10,
  });

  return recent.reverse().map(toMessage);
}

// Save or update a conversation summary
export async function saveConversationSummary(
  conversationId: number,
  summary: string
): Promise<void> {
  await prisma.conversation.update({
    where: { id: conversationId },
    data: { summary, updatedAt: new Date() },
  });
}

// Retrieve a conversation summary
export async function getConversationSummary(
  conversationId: number
): Promise<string | null> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { summary: true },
  });

  return conversation?.summary ?? null;
}

// Number of most recent messages kept verbatim (never summarized/deleted)
export const KEEP_RECENT_MESSAGES = Number(process.env.KEEP_RECENT_MESSAGES ?? 10);
// Minimum number of older messages needed before a summary is generated
export const SUMMARY_MIN_MESSAGES = Number(process.env.SUMMARY_MIN_MESSAGES ?? 10);

// Messages older than the most recent KEEP_RECENT_MESSAGES (oldest first)
export async function getMessagesToSummarize(
  conversationId: number
): Promise<Message[]> {
  const keep = await prisma.message.findMany({
    where: { conversationId },
    orderBy: { id: "desc" },
    take: KEEP_RECENT_MESSAGES,
    select: { id: true },
  });

  const older = await prisma.message.findMany({
    where: { conversationId, id: { notIn: keep.map((m) => m.id) } },
    orderBy: { id: "asc" },
  });

  return older.map(toMessage);
}

export async function deleteSummarizedMessages(
  conversationId: number,
  messageIds: number[]
): Promise<void> {
  if (messageIds.length === 0) return;

  await prisma.message.deleteMany({
    where: { conversationId, id: { in: messageIds } },
  });
}
