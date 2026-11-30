import type { RequestParamHandler } from "express";

/**
 * Builds a `router.param(...)` handler that only lets the owner of a conversation
 * through. Missing and foreign conversations both get the same 404, so one user
 * cannot discover which ids belong to others. Requires requireAuth to have run.
 */
export function requireConversationOwner(
  isOwner: (conversationId: number, userId: number) => Promise<boolean>,
  notFoundMessage: string,
): RequestParamHandler {
  return async (req, res, next, value) => {
    try {
      const conversationId = Number(value);

      if (!Number.isInteger(conversationId) || conversationId <= 0) {
        res.status(400).json({ success: false, message: "Invalid conversation ID." });
        return;
      }

      if (!req.user) {
        res.status(401).json({ success: false, message: "Authentication required." });
        return;
      }

      if (!(await isOwner(conversationId, req.user.id))) {
        res.status(404).json({ success: false, message: notFoundMessage });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
