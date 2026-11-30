import { Router, type Request, type RequestHandler, type Response } from "express";
import { getAuthService } from "./auth.container.js";
import { toPublicUser } from "./auth.service.js";
import { currentUser, requireAuth } from "./authenticate.middleware.js";
import { RateLimiter, rateLimitByIp } from "./rate-limiter.js";
import { getAuthRepository } from "./auth.container.js";

const router = Router();

// Per-IP brute-force protection. Per-email OTP limits live in the auth service.
// AUTH_RATE_LIMIT_MAX overrides the per-IP ceiling for login/register (default 20 / 15 min).
const ipLimit = Number(process.env.AUTH_RATE_LIMIT_MAX) || 20;
const credentialLimiter = rateLimitByIp(new RateLimiter(ipLimit, 15 * 60_000));
const otpIpLimiter = rateLimitByIp(new RateLimiter(ipLimit + 10, 15 * 60_000));

type Handler = (req: Request, res: Response) => Promise<void>;
const handle =
  (fn: Handler): RequestHandler =>
  (req, res, next) =>
    fn(req, res).catch(next);

router.post(
  "/register",
  credentialLimiter,
  handle(async (req, res) => {
    const session = await getAuthService().register(req.body);
    res.status(201).json({ success: true, message: "Registration successful.", ...session });
  }),
);

router.post(
  "/login",
  credentialLimiter,
  handle(async (req, res) => {
    const session = await getAuthService().login(req.body);
    res.status(200).json({ success: true, message: "Login successful.", ...session });
  }),
);

router.post(
  "/forgot-password",
  otpIpLimiter,
  handle(async (req, res) => {
    const { message, email, expiresInSeconds, resendAfterSeconds, otp } =
      await getAuthService().forgotPassword(req.body);
    // `otp` is only defined when NODE_ENV === "development".
    res
      .status(200)
      .json({
        success: true,
        message,
        email,
        expiresInSeconds,
        resendAfterSeconds,
        ...(otp ? { otp } : {}),
      });
  }),
);

router.post(
  "/verify-otp",
  otpIpLimiter,
  handle(async (req, res) => {
    const result = await getAuthService().verifyOtp(req.body);
    res.status(200).json({ success: true, ...result });
  }),
);

router.post(
  "/reset-password",
  otpIpLimiter,
  handle(async (req, res) => {
    const result = await getAuthService().resetPassword(req.body);
    res.status(200).json({ success: true, ...result });
  }),
);

router.post(
  "/logout",
  requireAuth,
  handle(async (req, res) => {
    await getAuthService().logout(currentUser(req).id);
    res.status(200).json({ success: true, message: "Logged out." });
  }),
);

router.get(
  "/me",
  requireAuth,
  handle(async (req, res) => {
    const user = await getAuthRepository().findUserById(currentUser(req).id);
    res.status(200).json({ success: true, user: user ? toPublicUser(user) : null });
  }),
);

export default router;
