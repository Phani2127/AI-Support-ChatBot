import { badRequest } from "./errors.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// bcrypt only uses the first 72 bytes of the password.
export const PASSWORD_MAX_BYTES = 72;

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : null;
}

/** Returns a list of human-readable problems; empty when the password is acceptable. */
export function passwordProblems(password: unknown): string[] {
  if (typeof password !== "string") return ["Password is required."];

  const problems: string[] = [];
  if (password.length < 8) problems.push("at least 8 characters");
  if (Buffer.byteLength(password) > PASSWORD_MAX_BYTES) {
    problems.push(`at most ${PASSWORD_MAX_BYTES} bytes`);
  }
  if (!/[a-z]/.test(password)) problems.push("a lowercase letter");
  if (!/[A-Z]/.test(password)) problems.push("an uppercase letter");
  if (!/[0-9]/.test(password)) problems.push("a number");
  if (!/[^A-Za-z0-9]/.test(password)) problems.push("a special character");

  return problems.length
    ? [`Password must contain ${problems.join(", ")}.`]
    : [];
}

export function validateNewPassword(password: unknown, confirm: unknown): void {
  const details: Record<string, string> = {};
  const [problem] = passwordProblems(password);
  if (problem) details.password = problem;
  if (password !== confirm) details.confirmPassword = "Passwords do not match.";
  if (Object.keys(details).length) {
    throw badRequest("Invalid input.", details);
  }
}

export interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
}

export function parseRegisterInput(body: any): RegisterInput {
  const details: Record<string, string> = {};

  const fullName =
    typeof body?.fullName === "string"
      ? body.fullName.trim().replace(/\s+/g, " ")
      : "";
  if (fullName.length < 2 || fullName.length > 100) {
    details.fullName = "Full name must be between 2 and 100 characters.";
  } else if (/[<>]/.test(fullName)) {
    details.fullName = "Full name contains invalid characters.";
  }

  const email = normalizeEmail(body?.email);
  if (!email) details.email = "A valid email address is required.";

  const [problem] = passwordProblems(body?.password);
  if (problem) details.password = problem;
  if (body?.password !== body?.confirmPassword) {
    details.confirmPassword = "Passwords do not match.";
  }

  if (Object.keys(details).length) throw badRequest("Invalid input.", details);

  return { fullName, email: email!, password: body.password };
}
