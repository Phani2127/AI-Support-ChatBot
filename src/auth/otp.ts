import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { getAuthConfig } from "./auth.config.js";

/** Cryptographically random 6-digit code, zero padded. */
export function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/**
 * Keyed hash (HMAC-SHA256). A plain hash of a 6-digit code could be reversed from a
 * database leak in microseconds; the server-side key prevents that. Bound to the
 * user so identical codes hash differently.
 */
export function hashOtp(userId: number, otp: string): string {
  const key = process.env.OTP_PEPPER || getAuthConfig().jwtSecret;
  return createHmac("sha256", key).update(`${userId}:${otp}`).digest("hex");
}

export function otpMatches(userId: number, otp: string, storedHash: string): boolean {
  const a = Buffer.from(hashOtp(userId, otp), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
