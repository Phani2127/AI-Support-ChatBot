import { getAuthConfig, getOtpEmailLimits, isDevelopment } from "./auth.config.js";
import {
  DuplicateEmailError,
  type AuthRepository,
  type UserRecord,
} from "./auth.repository.js";
import {
  badRequest,
  conflict,
  tooManyRequests,
  unauthorized,
} from "./errors.js";
import type { Mailer } from "./mailer.js";
import { generateOtp, hashOtp, otpMatches } from "./otp.js";
import { burnPasswordCheck, hashPassword, verifyPassword } from "./password.js";
import { RateLimiter } from "./rate-limiter.js";
import { signAccessToken } from "./token.js";
import {
  normalizeEmail,
  parseRegisterInput,
  validateNewPassword,
} from "./validation.js";

export interface PublicUser {
  id: number;
  fullName: string;
  email: string;
}

export function toPublicUser(user: UserRecord): PublicUser {
  return { id: user.id, fullName: user.fullName, email: user.email };
}

export interface AuthSession {
  user: PublicUser;
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: string;
}

const GENERIC_OTP_MESSAGE =
  "If this email is registered, a verification code has been sent.";
const INVALID_OTP = "Invalid or expired OTP.";

export interface AuthServiceDeps {
  repo: AuthRepository;
  mailer: Mailer;
  /** Max OTP requests per email per window (counted whether or not the email exists). */
  otpRequestLimiter?: RateLimiter;
  /** Max OTP verification calls per email per window. */
  otpVerifyLimiter?: RateLimiter;
  log?: (message: string) => void;
}

export function createAuthService(deps: AuthServiceDeps) {
  const { repo, mailer } = deps;
  const log = deps.log ?? ((message: string) => console.log(message));
  const otpRequestLimiter =
    deps.otpRequestLimiter ?? new RateLimiter(3, 15 * 60_000);
  const otpVerifyLimiter =
    deps.otpVerifyLimiter ?? new RateLimiter(15, 15 * 60_000);

  // Email-credit protection. The cooldown is keyed by email whether or not it is
  // registered (so it cannot be used to enumerate accounts); the daily cap counts
  // only emails that are actually sent.
  const limits = getOtpEmailLimits();
  const resendCooldown = limits.resendCooldownMs
    ? new RateLimiter(1, limits.resendCooldownMs)
    : null;
  const dailyEmailCap = limits.dailyEmailLimit
    ? new RateLimiter(limits.dailyEmailLimit, 24 * 60 * 60_000)
    : null;
  const DAILY_KEY = "otp-emails";

  function startSession(user: UserRecord): AuthSession {
    const { token, expiresIn } = signAccessToken(user);
    return {
      user: toPublicUser(user),
      accessToken: token,
      tokenType: "Bearer",
      expiresIn,
    };
  }

  async function register(body: unknown): Promise<AuthSession> {
    const input = parseRegisterInput(body);

    if (await repo.findUserByEmail(input.email)) {
      throw conflict("An account with this email already exists.");
    }

    const passwordHash = await hashPassword(input.password);

    try {
      const user = await repo.createUser({
        fullName: input.fullName,
        email: input.email,
        passwordHash,
      });
      return startSession(user);
    } catch (error) {
      // Lost a race with a concurrent registration; the unique index decides.
      if (error instanceof DuplicateEmailError) {
        throw conflict("An account with this email already exists.");
      }
      throw error;
    }
  }

  async function login(body: any): Promise<AuthSession> {
    const email = normalizeEmail(body?.email);
    const password = body?.password;

    if (typeof password !== "string" || !password || !email) {
      throw badRequest("Email and password are required.");
    }

    const user = await repo.findUserByEmail(email);
    const valid = user
      ? await verifyPassword(password, user.passwordHash)
      : (await burnPasswordCheck(password), false);

    // Same message for unknown email, wrong password and disabled account.
    if (!user || !valid || !user.isActive) {
      throw unauthorized("Invalid email or password.");
    }

    return startSession(user);
  }

  /**
   * Always answers with the same message so callers cannot discover which emails are
   * registered. `otp` is only returned (and logged) when NODE_ENV === "development".
   */
  async function forgotPassword(body: any): Promise<{
    expiresInSeconds: number;
    resendAfterSeconds: number;
    message: string;
    email: string;
    otp?: string;
  }> {
    const email = normalizeEmail(body?.email);
    if (!email) throw badRequest("A valid email address is required.");

    if (resendCooldown && !resendCooldown.tryConsume(email)) {
      throw tooManyRequests(
        `Please wait ${Math.round(limits.resendCooldownMs / 1000)} seconds before requesting another code.`,
      );
    }

    // Checked before looking the user up, so the answer is the same for every email.
    if (dailyEmailCap?.isFull(DAILY_KEY)) {
      throw tooManyRequests(
        "Password reset emails are temporarily unavailable. Please try again later.",
      );
    }

    if (!otpRequestLimiter.tryConsume(email)) {
      throw tooManyRequests(
        "Too many OTP requests. Please wait a few minutes and try again.",
      );
    }

    const result: {
      message: string;
      email: string;
      expiresInSeconds: number;
      resendAfterSeconds: number;
      otp?: string;
    } = {
      resendAfterSeconds: Math.round(limits.resendCooldownMs / 1000),
      expiresInSeconds: Math.round(getAuthConfig().otpTtlMs / 1000),
      message: GENERIC_OTP_MESSAGE,
      email,
    };

    const user = await repo.findUserByEmail(email);
    if (!user || !user.isActive) return result;

    // Only registered, active accounts reach this point, so only they cost an email.
    if (dailyEmailCap && !dailyEmailCap.tryConsume(DAILY_KEY)) {
      throw tooManyRequests(
        "Password reset emails are temporarily unavailable. Please try again later.",
      );
    }

    const config = getAuthConfig();
    const otp = generateOtp();
    await repo.createOtp(
      user.id,
      hashOtp(user.id, otp),
      new Date(Date.now() + config.otpTtlMs),
    );

    try {
      await mailer.sendPasswordResetOtp({
        to: user.email,
        name: user.fullName,
        otp,
        ttlMinutes: Math.round(config.otpTtlMs / 60_000),
      });
    } catch (error) {
      // Do not reveal delivery problems (or that the account exists) to the caller.
      console.error("Failed to send password reset email:", (error as Error).message);
    }

    if (isDevelopment()) {
      log(`[DEV ONLY] Password reset OTP for ${user.email}: ${otp}`);
      result.message = "OTP generated successfully";
      result.otp = otp;
    }

    return result;
  }

  function parseOtpInput(body: any): { email: string; otp: string } {
    const email = normalizeEmail(body?.email);
    const otp = typeof body?.otp === "string" ? body.otp.trim() : "";
    if (!email || !/^\d{6}$/.test(otp)) {
      throw badRequest("A valid email and 6-digit OTP are required.");
    }
    return { email, otp };
  }

  async function verifyOtp(body: any): Promise<{ message: string }> {
    const { email, otp } = parseOtpInput(body);

    if (!otpVerifyLimiter.tryConsume(email)) {
      throw tooManyRequests("Too many attempts. Please try again later.");
    }

    const user = await repo.findUserByEmail(email);
    const record = user ? await repo.findActiveOtp(user.id) : null;
    if (!user || !record) throw badRequest(INVALID_OTP);

    const { otpMaxAttempts } = getAuthConfig();

    if (record.isVerified) {
      throw badRequest("This OTP has already been used. Request a new one.");
    }
    if (record.expiresAt.getTime() <= Date.now()) {
      throw badRequest("OTP has expired. Please request a new one.");
    }
    if (record.attempts >= otpMaxAttempts) {
      throw tooManyRequests("Too many incorrect attempts. Request a new OTP.");
    }

    if (!otpMatches(user.id, otp, record.otpHash)) {
      const attempts = await repo.incrementOtpAttempts(record.id);
      if (attempts >= otpMaxAttempts) {
        throw tooManyRequests("Too many incorrect attempts. Request a new OTP.");
      }
      throw badRequest("Invalid OTP.");
    }

    await repo.markOtpVerified(record.id);
    return { message: "OTP verified successfully." };
  }

  async function resetPassword(body: any): Promise<{ message: string }> {
    const { email, otp } = parseOtpInput(body);
    validateNewPassword(body?.password, body?.confirmPassword);

    const user = await repo.findUserByEmail(email);
    const record = user ? await repo.findActiveOtp(user.id) : null;
    if (!user || !record) throw badRequest(INVALID_OTP);

    // The OTP must have been verified first, must still be valid and must be the same
    // code, so the reset step cannot be reached without proving mailbox ownership.
    if (
      !record.isVerified ||
      record.expiresAt.getTime() <= Date.now() ||
      !otpMatches(user.id, otp, record.otpHash)
    ) {
      throw badRequest("OTP verification is required before resetting the password.");
    }

    const passwordHash = await hashPassword(body.password);
    if (!(await repo.resetPassword(user.id, record.id, passwordHash))) {
      throw badRequest(INVALID_OTP);
    }

    return { message: "Password reset successfully. Please log in." };
  }

  /** Revokes every active session (JWT) of the user. */
  async function logout(userId: number): Promise<void> {
    await repo.bumpTokenVersion(userId);
  }

  return { register, login, forgotPassword, verifyOtp, resetPassword, logout };
}

export type AuthService = ReturnType<typeof createAuthService>;
