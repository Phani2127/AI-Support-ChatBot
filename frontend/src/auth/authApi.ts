import { authFetch, type AuthUser } from "./session";

export type FieldErrors = Record<string, string>;

/** Error with a user-safe message and optional per-field messages. */
export class ApiError extends Error {
  constructor(message: string, public status = 0, public fields: FieldErrors = {}) {
    super(message);
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/auth${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
  } catch {
    throw new ApiError("Could not reach the server.");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(json.message || "Something went wrong.", res.status, json.errors ?? {});
  return json as T;
}

export type Session = { user: AuthUser; accessToken: string };

export const register = (input: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}) => post<Session>("/register", input);

export const login = (input: { email: string; password: string }) => post<Session>("/login", input);

export type ForgotResponse = {
  message: string;
  email: string;
  expiresInSeconds: number;
  /** Seconds before another code can be requested. */
  resendAfterSeconds: number;
  /** Present only when the server runs in development. */
  otp?: string;
};

export const forgotPassword = (email: string) => post<ForgotResponse>("/forgot-password", { email });
export const verifyOtp = (email: string, otp: string) => post<{ message: string }>("/verify-otp", { email, otp });
export const resetPassword = (input: {
  email: string;
  otp: string;
  password: string;
  confirmPassword: string;
}) => post<{ message: string }>("/reset-password", input);

export async function fetchMe(): Promise<AuthUser | null> {
  try {
    const res = await authFetch("/api/auth/me");
    if (!res.ok) return null;
    return (await res.json()).user ?? null;
  } catch {
    return null;
  }
}

export async function logoutRequest(): Promise<void> {
  try {
    await authFetch("/api/auth/logout", { method: "POST" });
  } catch {
    // Local credentials are cleared regardless.
  }
}
