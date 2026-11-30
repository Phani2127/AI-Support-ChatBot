import { useEffect, useState } from "react";
import App from "./App";
import BrandLogo, { createBrandFavicon } from "./BrandLogo";
import GeminiChat from "./GeminiChat";
import DocumentChat from "./document-chat/DocumentChat";
import DashboardHome from "./DashboardHome";
import { AUTH_ROUTES, DASHBOARD_ROUTES, PROTECTED_ROUTES, type DashboardRoute } from "./dashboardRoutes";
import { useAuth } from "./auth/AuthContext";
import UserMenu from "./auth/UserMenu";
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  VerifyOtpPage
} from "./auth/AuthPages";
import Icon, { type IconName } from "./Icon";

type Tool = {
  path: DashboardRoute;
  label: string;
  icon: IconName;
};

type Theme = "light" | "dark";
type Palette = "ocean" | "aura" | "midnight" | "classic";
const THEME_STORAGE_KEY = "supportDesk.theme";
const PALETTE_STORAGE_KEY = "supportDesk.palette";

const PALETTES: { value: Palette; label: string }[] = [
  { value: "ocean", label: "Ocean Breeze" },
  { value: "aura", label: "AI Aura" },
  { value: "midnight", label: "Midnight Pulse" },
  { value: "classic", label: "Classic Blue + Red" }
];

const TOOLS: Tool[] = [
  { path: DASHBOARD_ROUTES.home, label: "Dashboard", icon: "sparkles" },
  { path: DASHBOARD_ROUTES.basicChat, label: "Basic chat", icon: "chat" },
  { path: DASHBOARD_ROUTES.supportChat, label: "FAQ + orders", icon: "headset" },
  { path: DASHBOARD_ROUTES.documentChat, label: "Documents", icon: "file" }
];

const ALL_ROUTES = Object.values(DASHBOARD_ROUTES) as DashboardRoute[];

const APP_NAME = "AI Customer Support";
const PAGE_TITLES: Record<DashboardRoute, string> = {
  [DASHBOARD_ROUTES.home]: "Dashboard",
  [DASHBOARD_ROUTES.basicChat]: "Basic chat",
  [DASHBOARD_ROUTES.supportChat]: "FAQ + orders",
  [DASHBOARD_ROUTES.documentChat]: "Documents",
  [DASHBOARD_ROUTES.login]: "Log in",
  [DASHBOARD_ROUTES.register]: "Create account",
  [DASHBOARD_ROUTES.forgotPassword]: "Forgot password",
  [DASHBOARD_ROUTES.verifyOtp]: "Verify code",
  [DASHBOARD_ROUTES.resetPassword]: "Reset password",
};

function currentPath(): DashboardRoute {
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  return ALL_ROUTES.find((route) => route === path) ?? DASHBOARD_ROUTES.home;
}

/** Where to go after signing in: only known in-app paths are accepted (no open redirect). */
function intendedPath(): DashboardRoute {
  const next = new URLSearchParams(window.location.search).get("next");
  const target = ALL_ROUTES.find((route) => route === next);
  return target && !AUTH_ROUTES.includes(target) ? target : DASHBOARD_ROUTES.home;
}

function getInitialTheme(): Theme {
  try {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if (savedTheme === "light" || savedTheme === "dark") return savedTheme;
  } catch {
    // Use the system preference when browser storage is unavailable.
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function getInitialPalette(): Palette {
  try {
    const saved = localStorage.getItem(PALETTE_STORAGE_KEY);
    return PALETTES.find((palette) => palette.value === saved)?.value ?? "ocean";
  } catch {
    return "ocean";
  }
}

export default function Dashboard() {
  const [activePath, setActivePath] = useState(currentPath);
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [palette, setPalette] = useState<Palette>(getInitialPalette);
  const { user, loading, logout } = useAuth();
  const [, setSearchVersion] = useState(0);

  // Keep tab in sync with browser back/forward
  useEffect(() => {
    const onPop = () => {
      setActivePath(currentPath());
      setSearchVersion((v) => v + 1);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // The selected theme still applies for this session.
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.palette = palette;
    try {
      localStorage.setItem(PALETTE_STORAGE_KEY, palette);
    } catch {
      // The selected palette still applies for this session.
    }
  }, [palette]);

  useEffect(() => {
    const rootStyles = getComputedStyle(document.documentElement);
    const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (favicon) {
      favicon.href = createBrandFavicon(
        rootStyles.getPropertyValue("--blue").trim(),
        rootStyles.getPropertyValue("--blue-strong").trim(),
        rootStyles.getPropertyValue("--accent").trim()
      );
    }
  }, [theme, palette]);

  const pageTitle = PAGE_TITLES[activePath];

  // Browser tab title follows the page (also what screen readers and history show)
  useEffect(() => {
    document.title = activePath === DASHBOARD_ROUTES.home ? APP_NAME : `${pageTitle} · ${APP_NAME}`;
  }, [activePath, pageTitle]);

  function navigate(to: string, options?: { replace?: boolean }) {
    window.history[options?.replace ? "replaceState" : "pushState"](null, "", to);
    setActivePath(currentPath());
    setSearchVersion((v) => v + 1);
  }

  function open(path: DashboardRoute) {
    navigate(path);
  }

  const needsLogin = !user && PROTECTED_ROUTES.includes(activePath);
  const redirectHome =
    !!user && AUTH_ROUTES.includes(activePath) && activePath !== DASHBOARD_ROUTES.resetPassword;

  // Gate both chat types behind login, remembering where the user was headed
  useEffect(() => {
    if (loading) return;
    if (needsLogin) {
      navigate(`${DASHBOARD_ROUTES.login}?next=${encodeURIComponent(activePath)}`, { replace: true });
    } else if (redirectHome) {
      navigate(intendedPath(), { replace: true });
    }
  }, [loading, needsLogin, redirectHome, activePath]); // eslint-disable-line react-hooks/exhaustive-deps

  function renderActivePage() {
    // Never render a chat (and never fire its requests) before the session is known
    if (loading || needsLogin || redirectHome) {
      return <p className="m-auto text-sm text-muted" role="status">Loading...</p>;
    }

    const next = intendedPath();
    switch (activePath) {
      case DASHBOARD_ROUTES.login:
        return <LoginPage navigate={navigate} next={next} />;
      case DASHBOARD_ROUTES.register:
        return <RegisterPage navigate={navigate} next={next} />;
      case DASHBOARD_ROUTES.forgotPassword:
        return <ForgotPasswordPage navigate={navigate} />;
      case DASHBOARD_ROUTES.verifyOtp:
        return <VerifyOtpPage navigate={navigate} />;
      case DASHBOARD_ROUTES.resetPassword:
        return <ResetPasswordPage navigate={navigate} />;
      case DASHBOARD_ROUTES.basicChat:
        return <App />;
      case DASHBOARD_ROUTES.supportChat:
        return <GeminiChat />;
      case DASHBOARD_ROUTES.documentChat:
        return <DocumentChat />;
      default:
        return <DashboardHome onNavigate={open} userName={user?.fullName} />;
    }
  }

  return (
    <div className="flex h-dvh w-full flex-col text-text">
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault();
        document.getElementById("main-content")?.focus();
      }}>Skip to main content</a>
      <div className="sr-only" role="status" aria-live="polite">{loading ? "" : pageTitle}</div>
      <nav
        className="relative z-10 flex min-h-[76px] flex-wrap items-center gap-x-7 gap-y-2 border-b border-border bg-[linear-gradient(100deg,var(--blue-soft),var(--surface)_48%,var(--accent-soft))] px-[clamp(14px,4vw,56px)] py-3 shadow-[0_5px_22px_rgba(28,54,100,0.045)] backdrop-blur-lg max-[700px]:gap-x-4 max-[700px]:px-3 max-[700px]:pb-2"
        aria-label="Main navigation"
      >
        <div className="flex shrink-0 items-center gap-3 max-[700px]:flex-1">
          <BrandLogo className="size-[42px] rounded-[14px] shadow-[0_8px_20px_rgba(40,100,223,0.24)] max-[700px]:size-[37px]" />
          <span className="flex flex-col gap-px">
            <strong className="whitespace-nowrap text-[15px] tracking-[-0.45px] text-blue-strong"><span className="text-accent">AI</span> Customer Support</strong>
            <small className="text-[11px] tracking-[0.04em] text-muted max-[420px]:hidden">AI workspace</small>
          </span>
        </div>

        <div className="flex items-center gap-1 max-[700px]:order-3 max-[700px]:w-full max-[700px]:gap-1 max-[700px]:overflow-x-auto max-[700px]:pb-1 max-[420px]:overflow-visible" role="group" aria-label="Assistant tools">
          {TOOLS.filter((tool) => user || tool.path === DASHBOARD_ROUTES.home).map((tool) => (
            <button
              key={tool.path}
              type="button"
              className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-transparent px-3 text-[13px] font-semibold whitespace-nowrap transition-colors max-[900px]:gap-1.5 max-[900px]:px-2.5 max-[900px]:text-xs max-[700px]:min-h-10 max-[700px]:px-3 max-[420px]:flex-1 max-[420px]:px-2 ${tool.path === activePath
                ? "bg-gradient-to-r from-blue-strong to-accent text-white shadow-[0_6px_15px_color-mix(in_srgb,var(--blue)_22%,transparent)] dark:from-blue dark:to-accent dark:text-slate-950"
                : "text-muted hover:bg-surface-subtle hover:text-text"}`}
              aria-current={tool.path === activePath ? "page" : undefined}
              aria-label={tool.label}
              title={tool.label}
              onClick={() => open(tool.path)}
            >
              <Icon name={tool.icon} size={17} />
              <span className="max-[420px]:hidden">{tool.label}</span>
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-3 max-[700px]:ml-0">
          {user ? (
            <UserMenu
              user={user}
              onLogout={async () => {
                await logout();
                navigate(DASHBOARD_ROUTES.login, { replace: true });
              }}
            />
          ) : (
            !loading && !AUTH_ROUTES.includes(activePath) && (
              <>
                <button
                  type="button"
                  className="inline-flex min-h-10 items-center rounded-xl border border-border bg-surface-solid px-3 text-xs font-semibold whitespace-nowrap text-text transition hover:-translate-y-px hover:border-blue/45 max-[700px]:px-2.5"
                  onClick={() => navigate(DASHBOARD_ROUTES.login)}
                >
                  Log in
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-10 items-center rounded-xl bg-gradient-to-r from-blue-strong to-accent px-3 text-xs font-semibold whitespace-nowrap text-white shadow-sm transition hover:-translate-y-px max-[700px]:px-2.5 dark:text-slate-950"
                  onClick={() => navigate(`${DASHBOARD_ROUTES.register}?next=${encodeURIComponent(intendedPath())}`)}
                >
                  Register
                </button>
              </>
            )
          )}
          <label className="sr-only" htmlFor="color-palette">Color palette</label>
          <select
            id="color-palette"
            className="min-h-10 w-[155px] rounded-xl border border-border bg-surface-solid px-2.5 text-xs font-semibold text-text max-[420px]:w-[132px]"
            value={palette}
            onChange={(event) => {
              const selected = PALETTES.find((item) => item.value === event.currentTarget.value);
              if (selected) setPalette(selected.value);
            }}
          >
            {PALETTES.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
          <button
            type="button"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-gradient-to-r from-surface-solid to-blue-soft/40 px-3 text-xs font-semibold whitespace-nowrap text-text transition hover:-translate-y-px hover:border-accent/60 max-[700px]:px-2.5"
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
            aria-pressed={theme === "dark"}
            title={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
            onClick={() => setTheme((current) => current === "light" ? "dark" : "light")}
          >
            <Icon className="text-accent" name={theme === "light" ? "moon" : "sun"} size={17} />
            <span className="max-[420px]:hidden">{theme === "light" ? "Dark mode" : "Light mode"}</span>
          </button>
        </div>
      </nav>

      <div className="flex min-h-0 flex-1 justify-center focus:outline-none" id="main-content" tabIndex={-1} key={activePath}>{renderActivePage()}</div>
    </div>
  );
}
