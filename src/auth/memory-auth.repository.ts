import {
  DuplicateEmailError,
  type AuthRepository,
  type OtpRecord,
  type UserRecord,
} from "./auth.repository.js";

/** In-memory AuthRepository for tests. Mirrors the SQL semantics of the Postgres one. */
export function createMemoryAuthRepository() {
  const users: UserRecord[] = [];
  const otps: OtpRecord[] = [];
  let userSeq = 0;
  let otpSeq = 0;

  const repo: AuthRepository & {
    users: UserRecord[];
    otps: OtpRecord[];
  } = {
    users,
    otps,

    async findUserByEmail(email) {
      return users.find((u) => u.email.toLowerCase() === email) ?? null;
    },
    async findUserById(id) {
      return users.find((u) => u.id === id) ?? null;
    },
    async createUser({ fullName, email, passwordHash }) {
      if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
        throw new DuplicateEmailError();
      }
      const user: UserRecord = {
        id: ++userSeq,
        fullName,
        email,
        passwordHash,
        isActive: true,
        tokenVersion: 0,
      };
      users.push(user);
      return user;
    },
    async bumpTokenVersion(userId) {
      const user = users.find((u) => u.id === userId);
      if (user) user.tokenVersion += 1;
    },
    async createOtp(userId, otpHash, expiresAt) {
      for (const o of otps) {
        if (o.userId === userId && !o.consumedAt) o.consumedAt = new Date();
      }
      otps.push({
        id: ++otpSeq,
        userId,
        otpHash,
        expiresAt,
        attempts: 0,
        isVerified: false,
        consumedAt: null,
      });
    },
    async findActiveOtp(userId) {
      return (
        [...otps].reverse().find((o) => o.userId === userId && !o.consumedAt) ??
        null
      );
    },
    async incrementOtpAttempts(otpId) {
      const otp = otps.find((o) => o.id === otpId)!;
      return ++otp.attempts;
    },
    async markOtpVerified(otpId) {
      otps.find((o) => o.id === otpId)!.isVerified = true;
    },
    async resetPassword(userId, otpId, passwordHash) {
      const otp = otps.find((o) => o.id === otpId && o.userId === userId);
      if (
        !otp ||
        !otp.isVerified ||
        otp.consumedAt ||
        otp.expiresAt.getTime() <= Date.now()
      ) {
        return false;
      }
      otp.consumedAt = new Date();
      const user = users.find((u) => u.id === userId)!;
      user.passwordHash = passwordHash;
      user.tokenVersion += 1;
      return true;
    },
  };

  return repo;
}
