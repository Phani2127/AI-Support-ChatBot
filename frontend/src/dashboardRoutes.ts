export const DASHBOARD_ROUTES = {
  home: "/",
  basicChat: "/basic-chat",
  supportChat: "/gemini-chat",
  documentChat: "/document-chat",
  login: "/login",
  register: "/register",
  forgotPassword: "/forgot-password",
  verifyOtp: "/verify-otp",
  resetPassword: "/reset-password"
} as const;

export type DashboardRoute = typeof DASHBOARD_ROUTES[keyof typeof DASHBOARD_ROUTES];

/** Pages that need a logged-in user (both chat types and the FAQ + orders chat). */
export const PROTECTED_ROUTES: readonly DashboardRoute[] = [
  DASHBOARD_ROUTES.basicChat,
  DASHBOARD_ROUTES.supportChat,
  DASHBOARD_ROUTES.documentChat
];

/** Pages shown to anonymous users for signing in / recovering a password. */
export const AUTH_ROUTES: readonly DashboardRoute[] = [
  DASHBOARD_ROUTES.login,
  DASHBOARD_ROUTES.register,
  DASHBOARD_ROUTES.forgotPassword,
  DASHBOARD_ROUTES.verifyOtp,
  DASHBOARD_ROUTES.resetPassword
];
