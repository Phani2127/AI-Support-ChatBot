import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import * as api from "./authApi";
import { UNAUTHORIZED_EVENT, clearToken, getToken, setToken, type AuthUser } from "./session";

type AuthState = {
  user: AuthUser | null;
  /** True while a stored token is being validated on startup. */
  loading: boolean;
  /** The server rejected the stored token (expired or revoked); cleared on the next login. */
  sessionExpired: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: Parameters<typeof api.register>[0]) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(() => getToken() !== null);
  const [sessionExpired, setSessionExpired] = useState(false);

  // Restore the session from a stored token
  useEffect(() => {
    if (!getToken()) return;
    let cancelled = false;
    api.fetchMe().then((me) => {
      if (cancelled) return;
      if (!me) clearToken();
      setUser(me);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Any API call answered with 401 (expired / revoked token) ends the session
  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setSessionExpired(true);
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const startSession = useCallback((session: api.Session) => {
    setToken(session.accessToken);
    setUser(session.user);
    setSessionExpired(false);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      sessionExpired,
      login: async (email, password) => startSession(await api.login({ email, password })),
      register: async (input) => startSession(await api.register(input)),
      logout: async () => {
        await api.logoutRequest();
        clearToken();
        setUser(null);
        setSessionExpired(false);
      }
    }),
    [user, loading, sessionExpired, startSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
