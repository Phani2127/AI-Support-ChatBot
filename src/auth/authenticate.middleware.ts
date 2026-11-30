import type { NextFunction, Request, Response } from "express";
import { getAuthRepository } from "./auth.container.js";
import { verifyAccessToken } from "./token.js";

export interface AuthenticatedUser {
  id: number;
  email: string;
  fullName: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by requireAuth; derived only from the verified JWT + database. */
      user?: AuthenticatedUser;
    }
  }
}

function reject(res: Response, message: string, code: string) {
  res.setHeader("WWW-Authenticate", 'Bearer realm="api"');
  res.status(401).json({ success: false, message, code });
}

/**
 * Requires a valid `Authorization: Bearer <jwt>` header. The identity placed on
 * `req.user` comes from the token, never from the request body, query or params.
 */
export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const header = req.headers.authorization;
    const match = header?.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
      return reject(res, "Authentication required.", "AUTH_REQUIRED");
    }

    const result = verifyAccessToken(match[1]);
    if (!result.ok) {
      return result.reason === "expired"
        ? reject(res, "Your session has expired. Please log in again.", "TOKEN_EXPIRED")
        : reject(res, "Invalid authentication token.", "TOKEN_INVALID");
    }

    // Re-check the account on every request so disabled users and revoked
    // sessions (logout / password reset) stop working immediately.
    const user = await getAuthRepository().findUserById(Number(result.claims.sub));
    if (!user || !user.isActive || user.tokenVersion !== result.claims.tv) {
      return reject(res, "Invalid authentication token.", "TOKEN_INVALID");
    }

    req.user = { id: user.id, email: user.email, fullName: user.fullName };
    next();
  } catch (error) {
    next(error);
  }
}

/** The authenticated user; only call in handlers mounted behind requireAuth. */
export function currentUser(req: Request): AuthenticatedUser {
  if (!req.user) throw new Error("requireAuth must run before this handler");
  return req.user;
}
