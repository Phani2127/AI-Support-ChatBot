/** True only when NODE_ENV is exactly "development". Unset/unknown means production-safe. */
export function isDevelopment(): boolean {
  return process.env.NODE_ENV === "development";
}

export interface AuthConfig {
  jwtSecret: string;
  jwtExpiresIn: string;
  jwtIssuer: string;
  otpTtlMs: number;
  otpMaxAttempts: number;
  bcryptRounds: number;
}

function positiveInt(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/** Non-negative integer env var where 0 is meaningful (it disables the limit). */
function nonNegativeInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 ? value : fallback;
}

/** Limits that protect the email quota from OTP abuse. 0 disables a limit. */
export function getOtpEmailLimits() {
  return {
    resendCooldownMs: nonNegativeInt("OTP_RESEND_COOLDOWN_SECONDS", 60) * 1000,
    dailyEmailLimit: nonNegativeInt("OTP_DAILY_EMAIL_LIMIT", 500),
  };
}

/** Read lazily so tests (and dotenv) can set the environment first. */
export function getAuthConfig(): AuthConfig {
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error(
      "JWT_SECRET must be set to a random string of at least 32 characters.",
    );
  }

  // The value shipped in .env.example is public; refuse to run with it.
  if (jwtSecret.startsWith("replace_with")) {
    throw new Error(
      "JWT_SECRET is still the placeholder from .env.example. Generate a real one: " +
        "node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\"",
    );
  }

  return {
    jwtSecret,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || "1h",
    jwtIssuer: process.env.JWT_ISSUER || "ai-customer-support",
    otpTtlMs: positiveInt("OTP_TTL_MINUTES", 5) * 60_000,
    otpMaxAttempts: positiveInt("OTP_MAX_ATTEMPTS", 5),
    bcryptRounds: positiveInt("BCRYPT_ROUNDS", 12),
  };
}
