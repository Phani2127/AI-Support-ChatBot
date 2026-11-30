// Client-side validation that mirrors the server rules in src/auth/validation.ts, so people
// get feedback while typing. The server remains the authority; a test keeps both in sync.

export const PASSWORD_MAX_BYTES = 72; // bcrypt ignores everything after 72 bytes
export const OTP_LENGTH = 6;

export type PasswordCheck = {
  id: "length" | "lower" | "upper" | "number" | "special";
  label: string;
  passed: boolean;
};

export function passwordChecks(password: string): PasswordCheck[] {
  return [
    { id: "length", label: "At least 8 characters", passed: password.length >= 8 },
    { id: "lower", label: "A lowercase letter", passed: /[a-z]/.test(password) },
    { id: "upper", label: "An uppercase letter", passed: /[A-Z]/.test(password) },
    { id: "number", label: "A number", passed: /[0-9]/.test(password) },
    { id: "special", label: "A special character", passed: /[^A-Za-z0-9]/.test(password) },
  ];
}

export type PasswordStrength = {
  /** 0 = nothing typed, 1 = weak ... 4 = strong */
  score: 0 | 1 | 2 | 3 | 4;
  label: "" | "Weak" | "Fair" | "Good" | "Strong";
  checks: PasswordCheck[];
  tooLong: boolean;
  /** Meets every rule the server enforces. */
  valid: boolean;
};

export function passwordStrength(password: string): PasswordStrength {
  const checks = passwordChecks(password);
  const passed = checks.filter((check) => check.passed).length;
  const tooLong = new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES;
  const valid = passed === checks.length && !tooLong;

  let score: PasswordStrength["score"];
  if (password === "") score = 0;
  else if (passed <= 2) score = 1;
  else if (passed < checks.length) score = 2;
  else score = password.length >= 12 ? 4 : 3;

  const labels: PasswordStrength["label"][] = ["", "Weak", "Fair", "Good", "Strong"];
  return { score, label: labels[score], checks, tooLong, valid };
}

/** Same shape check as the server (after trimming and lower-casing). */
export function isValidEmail(value: string): boolean {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/** Returns an error message, or null when the name is acceptable. */
export function validateFullName(value: string): string | null {
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 100) return "Enter your full name (2 to 100 characters).";
  if (/[<>]/.test(name)) return "The name contains invalid characters.";
  return null;
}

/** Keeps digits only and limits the length; used for typing and pasting codes. */
export function normalizeOtp(value: string): string {
  return value.replace(/\D/g, "").slice(0, OTP_LENGTH);
}
