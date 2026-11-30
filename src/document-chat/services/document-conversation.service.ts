import { prisma, toNumber } from "../../config/prisma.js";

export interface DocumentMessage {
  role: "user" | "assistant";
  content: string;
}

export async function createDocumentConversation(
  userId: number,
  title?: string
): Promise<number> {
  const conversation = await prisma.documentConversation.create({
    data: { userId, title: title || "New document conversation" },
    select: { id: true },
  });

  return toNumber(conversation.id);
}

/** True only when the conversation exists AND belongs to the user. */
export async function documentConversationExists(
  conversationId: number,
  userId: number
): Promise<boolean> {
  const count = await prisma.documentConversation.count({
    where: { id: conversationId, userId },
  });

  return count > 0;
}

/** The user's past conversations (newest first) that have documents, with their file names. */
export async function listDocumentConversations(
  userId: number,
  limit: number = 30
) {
  const conversations = await prisma.documentConversation.findMany({
    where: { userId, documents: { some: {} } },
    orderBy: { id: "desc" },
    take: limit,
    select: {
      id: true,
      title: true,
      documents: {
        orderBy: { documentId: "asc" },
        select: { document: { select: { fileName: true } } },
      },
    },
  });

  return conversations.map((c) => ({
    id: toNumber(c.id),
    title: c.title as string,
    file_names: c.documents.map((d) => d.document.fileName),
  }));
}

export async function saveDocumentMessage(
  conversationId: number,
  role: "user" | "assistant",
  content: string
): Promise<void> {
  await prisma.$transaction([
    prisma.documentMessage.create({
      data: { conversationId, role, content },
    }),
    prisma.documentConversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    }),
  ]);
}

/** The most recent `limit` messages, oldest first. */
export async function getDocumentMessages(
  conversationId: number,
  limit: number = 50
): Promise<DocumentMessage[]> {
  const recent = await prisma.documentMessage.findMany({
    where: { conversationId },
    orderBy: { id: "desc" },
    take: limit,
    select: { role: true, content: true },
  });

  return recent.reverse() as DocumentMessage[];
}

/** Removes every stored message of a conversation. */
export async function clearDocumentMessages(
  conversationId: number
): Promise<void> {
  await prisma.documentMessage.deleteMany({ where: { conversationId } });
}
