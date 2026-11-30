import fs from "node:fs/promises";
import { prisma, toNumber } from "../../config/prisma.js";
import { deleteDocumentVectors } from "./document-vector-store.service.js";

async function removeFile(filePath: string | null): Promise<void> {
  if (!filePath) return;

  await fs.unlink(filePath).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") {
      console.error("Failed to delete uploaded file:", error);
    }
  });
}

/** Documents attached to a conversation, newest first (snake_case keys, as the API returns them). */
export async function getConversationDocuments(conversationId: number) {
  const links = await prisma.conversationDocument.findMany({
    where: { conversationId },
    select: {
      document: {
        select: {
          id: true,
          fileName: true,
          fileType: true,
          fileSize: true,
          status: true,
          createdAt: true,
        },
      },
    },
  });

  return links
    .map(({ document: d }) => ({
      id: toNumber(d.id),
      file_name: d.fileName,
      file_type: d.fileType,
      file_size: toNumber(d.fileSize),
      status: d.status,
      created_at: d.createdAt,
    }))
    .sort(
      (a, b) =>
        (b.created_at?.getTime() ?? 0) - (a.created_at?.getTime() ?? 0) ||
        b.id - a.id
    );
}

export interface DeleteConversationDocumentResult {
  deleted: boolean;
  conversationDeleted: boolean;
}

/** Delete a document and remove the conversation too when it has no documents left. */
export async function deleteConversationDocument(
  conversationId: number,
  documentId: number
): Promise<DeleteConversationDocumentResult> {
  const outcome = await prisma.$transaction(async (tx) => {
    // Lock the conversation so concurrent uploads/deletes serialize.
    const locked = await tx.$queryRaw<{ id: bigint }[]>`
      SELECT id FROM document_conversations WHERE id = ${conversationId} FOR UPDATE`;
    if (locked.length === 0) return null;

    const link = await tx.conversationDocument.findFirst({
      where: { conversationId, documentId },
      select: { document: { select: { filePath: true } } },
    });
    if (!link) return null;

    await tx.document.delete({ where: { id: documentId } });

    const remaining = await tx.conversationDocument.count({
      where: { conversationId },
    });
    let conversationDeleted = false;
    if (remaining === 0) {
      const removed = await tx.documentConversation.deleteMany({
        where: { id: conversationId },
      });
      conversationDeleted = removed.count > 0;
    }

    return { filePath: link.document.filePath, conversationDeleted };
  });

  if (!outcome) return { deleted: false, conversationDeleted: false };

  // Vectors live in LangChain's table (no foreign key), so remove them explicitly.
  await deleteDocumentVectors(documentId).catch((error) =>
    console.error("Failed to delete document vectors:", error)
  );

  // Remove the physical file only after the database commit.
  await removeFile(outcome.filePath);

  return { deleted: true, conversationDeleted: outcome.conversationDeleted };
}

/** Clean up after a failed upload: drop the record (if created) and the stored file. */
export async function discardFailedUpload(
  filePath: string | undefined,
  documentId: number | undefined
): Promise<void> {
  await removeFile(filePath ?? null);

  if (documentId !== undefined) {
    await prisma.document.deleteMany({ where: { id: documentId } });
    await deleteDocumentVectors(documentId).catch(() => {});
  }
}
