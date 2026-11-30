import { Prisma } from "../generated/prisma/client.js";
import { prisma, toNumber } from "../config/prisma.js";

export interface UserRecord {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
  isActive: boolean;
  tokenVersion: number;
}

export interface OtpRecord {
  id: number;
  userId: number;
  otpHash: string;
  expiresAt: Date;
  attempts: number;
  isVerified: boolean;
  consumedAt: Date | null;
}

export class DuplicateEmailError extends Error {
  constructor() {
    super("Email already registered");
  }
}

/** Persistence port for authentication; swapped for an in-memory fake in tests. */
export interface AuthRepository {
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: number): Promise<UserRecord | null>;
  createUser(input: {
    fullName: string;
    email: string;
    passwordHash: string;
  }): Promise<UserRecord>;
  /** Revokes every JWT issued so far for this user. */
  bumpTokenVersion(userId: number): Promise<void>;

  /** Stores a new OTP and invalidates any earlier unused ones for the user. */
  createOtp(userId: number, otpHash: string, expiresAt: Date): Promise<void>;
  /** The newest OTP that has not been consumed or invalidated. */
  findActiveOtp(userId: number): Promise<OtpRecord | null>;
  /** Atomically adds one failed attempt and returns the new total. */
  incrementOtpAttempts(otpId: number): Promise<number>;
  markOtpVerified(otpId: number): Promise<void>;
  /**
   * In one transaction: consume the (verified, unused) OTP, store the new password
   * hash and revoke all sessions. Returns false if the OTP was no longer usable.
   */
  resetPassword(
    userId: number,
    otpId: number,
    passwordHash: string,
  ): Promise<boolean>;
}

const PURPOSE = "PASSWORD_RESET";

type UserRow = Prisma.UserGetPayload<object>;
type OtpRow = Prisma.PasswordResetOtpGetPayload<object>;

function toUser(row: UserRow): UserRecord {
  return {
    id: toNumber(row.id),
    fullName: row.fullName,
    email: row.email,
    passwordHash: row.passwordHash,
    isActive: row.isActive,
    tokenVersion: row.tokenVersion,
  };
}

function toOtp(row: OtpRow): OtpRecord {
  return {
    id: toNumber(row.id),
    userId: toNumber(row.userId),
    otpHash: row.otpHash,
    expiresAt: row.expiresAt,
    attempts: row.attempts,
    isVerified: row.isVerified,
    consumedAt: row.consumedAt,
  };
}

export const prismaAuthRepository: AuthRepository = {
  async findUserByEmail(email) {
    // Emails are stored lower-cased; insensitive matching also covers rows written by
    // other tools (same semantics as the LOWER(email) unique index).
    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
    });
    return user ? toUser(user) : null;
  },

  async findUserById(id) {
    const user = await prisma.user.findUnique({ where: { id } });
    return user ? toUser(user) : null;
  },

  async createUser({ fullName, email, passwordHash }) {
    try {
      return toUser(
        await prisma.user.create({ data: { fullName, email, passwordHash } }),
      );
    } catch (error) {
      // The LOWER(email) unique index decides races between concurrent registrations.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new DuplicateEmailError();
      }
      throw error;
    }
  },

  async bumpTokenVersion(userId) {
    await prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 }, updatedAt: new Date() },
    });
  },

  async createOtp(userId, otpHash, expiresAt) {
    await prisma.$transaction([
      prisma.passwordResetOtp.updateMany({
        where: { userId, purpose: PURPOSE, consumedAt: null },
        data: { consumedAt: new Date() },
      }),
      prisma.passwordResetOtp.create({
        data: { userId, purpose: PURPOSE, otpHash, expiresAt },
      }),
    ]);
  },

  async findActiveOtp(userId) {
    const otp = await prisma.passwordResetOtp.findFirst({
      where: { userId, purpose: PURPOSE, consumedAt: null },
      orderBy: { id: "desc" },
    });
    return otp ? toOtp(otp) : null;
  },

  async incrementOtpAttempts(otpId) {
    const otp = await prisma.passwordResetOtp.update({
      where: { id: otpId },
      data: { attempts: { increment: 1 } },
      select: { attempts: true },
    });
    return otp.attempts;
  },

  async markOtpVerified(otpId) {
    await prisma.passwordResetOtp.update({
      where: { id: otpId },
      data: { isVerified: true },
    });
  },

  async resetPassword(userId, otpId, passwordHash) {
    return prisma.$transaction(async (tx) => {
      // Single-use: only one concurrent request can win this conditional update.
      const consumed = await tx.passwordResetOtp.updateMany({
        where: {
          id: otpId,
          userId,
          isVerified: true,
          consumedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { consumedAt: new Date() },
      });
      if (consumed.count !== 1) return false;

      await tx.user.update({
        where: { id: userId },
        data: {
          passwordHash,
          tokenVersion: { increment: 1 },
          updatedAt: new Date(),
        },
      });
      return true;
    });
  },
};

