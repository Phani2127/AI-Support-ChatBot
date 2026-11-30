import jwt from "jsonwebtoken";
import { getAuthConfig } from "./auth.config.js";

export interface AccessTokenClaims {
  sub: string; // user id
  email: string;
  tv: number; // token version; must match the user's current version
}

export function signAccessToken(user: {
  id: number;
  email: string;
  tokenVersion: number;
}): { token: string; expiresIn: string } {
  const config = getAuthConfig();

  const token = jwt.sign(
    { email: user.email, tv: user.tokenVersion },
    config.jwtSecret,
    {
      algorithm: "HS256",
      subject: String(user.id),
      issuer: config.jwtIssuer,
      expiresIn: config.jwtExpiresIn as jwt.SignOptions["expiresIn"],
    },
  );

  return { token, expiresIn: config.jwtExpiresIn };
}

export type TokenFailure = "expired" | "invalid";

/** Verifies signature, algorithm, issuer and expiry. Never throws. */
export function verifyAccessToken(
  token: string,
):
  | { ok: true; claims: AccessTokenClaims }
  | { ok: false; reason: TokenFailure } {
  const config = getAuthConfig();

  try {
    const decoded = jwt.verify(token, config.jwtSecret, {
      algorithms: ["HS256"], // pin: rejects "none" and algorithm-confusion tokens
      issuer: config.jwtIssuer,
    }) as jwt.JwtPayload;

    const userId = Number(decoded.sub);
    if (!Number.isInteger(userId) || typeof decoded.tv !== "number") {
      return { ok: false, reason: "invalid" };
    }

    return {
      ok: true,
      claims: { sub: decoded.sub!, email: String(decoded.email), tv: decoded.tv },
    };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof jwt.TokenExpiredError ? "expired" : "invalid",
    };
  }
}
