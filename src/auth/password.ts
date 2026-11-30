import bcrypt from "bcryptjs";
import { getAuthConfig } from "./auth.config.js";

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, getAuthConfig().bcryptRounds);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// Used so a login for an unknown email costs the same as one for a known email
// (avoids revealing which emails are registered through response timing).
let dummyHash: Promise<string> | undefined;
export async function burnPasswordCheck(password: string): Promise<void> {
  dummyHash ??= hashPassword("timing-equalisation-placeholder");
  await bcrypt.compare(password, await dummyHash);
}
