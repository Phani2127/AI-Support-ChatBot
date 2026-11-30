// Access-token storage and an authenticated fetch wrapper.
//
// The JWT lives in localStorage so the session survives reloads and new tabs. It
// expires server-side (default 1h) and is revoked on logout / password reset.

export type AuthUser = { id: number; fullName: string; email: string };

const TOKEN_KEY = "supportDesk.accessToken";
export const UNAUTHORIZED_EVENT = "supportDesk:unauthorized";

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Storage unavailable: the session just won't survive a reload.
  }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

/** fetch() that sends the JWT and signals the app when the server rejects it. */
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(input, { ...init, headers });

  if (res.status === 401 && token) {
    clearToken();
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  return res;
}
