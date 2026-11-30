import { FormEvent, useEffect, useId, useState, type ReactNode } from "react";
import * as api from "./authApi";
import { ApiError, type FieldErrors } from "./authApi";
import { useAuth } from "./AuthContext";
import Icon from "../Icon";

type Navigate = (to: string, options?: { replace?: boolean }) => void;

// Password-recovery state lives in memory only (never in storage) and is shared by
// the forgot -> verify -> reset screens.
const recovery: { email: string; otp: string; expiresAt: number; resendAt: number; devOtp?: string } = {
  email: "",
  otp: "",
  expiresAt: 0,
  resendAt: 0
};

const PASSWORD_HINT = "At least 8 characters with upper & lower case, a number and a special character.";

const inputClass =
  "min-h-[44px] w-full rounded-xl border border-border bg-surface-subtle px-3 text-sm text-text outline-none transition placeholder:text-muted focus:border-blue/60 focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--blue)_10%,transparent)] disabled:opacity-60";
const buttonClass =
  "inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-gradient-to-r from-blue-strong to-red px-4 text-sm font-bold text-white shadow-md transition hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-950";
const linkClass = "cursor-pointer border-0 bg-transparent p-0 text-[13px] font-semibold text-blue hover:underline disabled:cursor-not-allowed disabled:opacity-50";

function Card({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-0 w-full flex-1 items-center justify-center overflow-y-auto px-4 py-8">
      <div className="w-full max-w-[420px] rounded-3xl border border-border bg-surface p-8 shadow-xl backdrop-blur-lg max-[420px]:p-5">
        <h1 className="m-0 text-xl font-bold tracking-tight text-text">{title}</h1>
        <p className="mt-1.5 mb-6 text-[13px] text-muted">{subtitle}</p>
        {children}
      </div>
    </main>
  );
}

function Field({
  label,
  error,
  hint,
  className,
  type = "text",
  ...props
}: { label: string; error?: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const [showPassword, setShowPassword] = useState(false);
  const inputId = useId();
  const isPassword = type === "password";

  return (
    <div className="mb-4">
      <label htmlFor={inputId} className="mb-1.5 block text-xs font-semibold text-text">{label}</label>
      <div className="relative">
        <input
          id={inputId}
          className={`${className ?? inputClass}${isPassword ? " pr-12" : ""}`}
          type={isPassword && showPassword ? "text" : type}
          aria-invalid={error ? true : undefined}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-xl text-muted transition hover:text-blue focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-blue"
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setShowPassword((visible) => !visible)}
          >
            <Icon name={showPassword ? "eyeOff" : "eye"} size={18} />
          </button>
        )}
      </div>
      {error ? (
        <span className="mt-1 block text-xs text-red" role="alert">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-muted">{hint}</span>
      ) : null}
    </div>
  );
}

function FormError({ message }: { message: string }) {
  return message ? (
    <p className="mb-4 rounded-xl border border-red/30 bg-red-soft px-3 py-2 text-[13px] text-red" role="alert">{message}</p>
  ) : null;
}

/** Shared submit handling: busy flag, general error and per-field errors. */
function useSubmit(action: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<FieldErrors>({});

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setFields({});
    try {
      await action();
    } catch (err) {
      if (err instanceof ApiError) {
        setFields(err.fields);
        setError(Object.keys(err.fields).length ? "" : err.message);
      } else {
        setError("Something went wrong.");
      }
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, fields, setError, onSubmit };
}

export function LoginPage({ navigate, next }: { navigate: Navigate; next: string }) {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const form = useSubmit(async () => {
    await login(email, password);
    navigate(next, { replace: true });
  });

  return (
    <Card title="Welcome back" subtitle="Log in to start chatting with the assistants.">
      <form onSubmit={form.onSubmit} noValidate>
        <FormError message={form.error} />
        <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={form.fields.email} autoFocus />
        <Field label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={form.fields.password} />
        <div className="-mt-1 mb-4 text-right">
          <button type="button" className={linkClass} onClick={() => navigate("/forgot-password")}>Forgot password?</button>
        </div>
        <button className={buttonClass} disabled={form.busy || !email || !password}>{form.busy ? "Logging in..." : "Login"}</button>
      </form>
      <p className="mt-5 mb-0 text-center text-[13px] text-muted">
        New here?{" "}
        <button type="button" className={linkClass} onClick={() => navigate(`/register?next=${encodeURIComponent(next)}`)}>Create an account</button>
      </p>
    </Card>
  );
}

export function RegisterPage({ navigate, next }: { navigate: Navigate; next: string }) {
  const { register } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});

  const form = useSubmit(async () => {
    const errors: FieldErrors = {};
    if (fullName.trim().length < 2) errors.fullName = "Enter your full name.";
    if (!/^\S+@\S+\.\S{2,}$/.test(email.trim())) errors.email = "Enter a valid email address.";
    if (password.length < 8) errors.password = PASSWORD_HINT;
    if (password !== confirmPassword) errors.confirmPassword = "Passwords do not match.";
    setClientErrors(errors);
    if (Object.keys(errors).length) return;

    await register({ fullName, email, password, confirmPassword });
    navigate(next, { replace: true });
  });
  const errors = { ...clientErrors, ...form.fields };

  return (
    <Card title="Create your account" subtitle="Register to use Basic Chat and Document Chat.">
      <form onSubmit={form.onSubmit} noValidate>
        <FormError message={form.error} />
        <Field label="Full name" autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} error={errors.fullName} autoFocus />
        <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <Field label="Password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} hint={PASSWORD_HINT} />
        <Field label="Confirm password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} error={errors.confirmPassword} />
        <button className={buttonClass} disabled={form.busy}>{form.busy ? "Creating account..." : "Register"}</button>
      </form>
      <p className="mt-5 mb-0 text-center text-[13px] text-muted">
        Already registered?{" "}
        <button type="button" className={linkClass} onClick={() => navigate(`/login?next=${encodeURIComponent(next)}`)}>Log in</button>
      </p>
    </Card>
  );
}

export function ForgotPasswordPage({ navigate }: { navigate: Navigate }) {
  const [email, setEmail] = useState(recovery.email);
  const form = useSubmit(async () => {
    const res = await api.forgotPassword(email);
    recovery.email = res.email;
    recovery.otp = "";
    recovery.expiresAt = Date.now() + res.expiresInSeconds * 1000;
    recovery.resendAt = Date.now() + res.resendAfterSeconds * 1000;
    recovery.devOtp = res.otp; // only ever present when the server runs in development
    navigate("/verify-otp");
  });

  return (
    <Card title="Forgot password" subtitle="Enter your email and we'll send you a 6-digit code.">
      <form onSubmit={form.onSubmit} noValidate>
        <FormError message={form.error} />
        <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={form.fields.email} autoFocus />
        <button className={buttonClass} disabled={form.busy || !email}>{form.busy ? "Sending..." : "Send OTP"}</button>
      </form>
      <p className="mt-5 mb-0 text-center text-[13px]">
        <button type="button" className={linkClass} onClick={() => navigate("/login")}>Back to login</button>
      </p>
    </Card>
  );
}

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function VerifyOtpPage({ navigate }: { navigate: Navigate }) {
  const [otp, setOtp] = useState("");
  const [now, setNow] = useState(Date.now());
  const [notice, setNotice] = useState("");
  const [devOtp, setDevOtp] = useState(recovery.devOtp);
  const [resending, setResending] = useState(false);
  const remaining = recovery.expiresAt - now;
  const expired = remaining <= 0;
  const resendWait = Math.max(0, Math.ceil((recovery.resendAt - now) / 1000));

  // Reached without requesting a code first (e.g. after a reload)
  useEffect(() => {
    if (!recovery.email) navigate("/forgot-password", { replace: true });
  }, [navigate]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const form = useSubmit(async () => {
    await api.verifyOtp(recovery.email, otp);
    recovery.otp = otp;
    navigate("/reset-password");
  });

  async function resend() {
    setResending(true);
    setNotice("");
    form.setError("");
    try {
      const res = await api.forgotPassword(recovery.email);
      recovery.expiresAt = Date.now() + res.expiresInSeconds * 1000;
      recovery.resendAt = Date.now() + res.resendAfterSeconds * 1000;
      recovery.devOtp = res.otp;
      setDevOtp(res.otp);
      setOtp("");
      setNow(Date.now());
      setNotice("A new code has been sent.");
    } catch (err) {
      form.setError(err instanceof Error ? err.message : "Could not resend the code.");
    } finally {
      setResending(false);
    }
  }

  return (
    <Card title="Verify your email" subtitle={`Enter the 6-digit code sent to ${recovery.email || "your email"}.`}>
      <form onSubmit={form.onSubmit} noValidate>
        <FormError message={form.error} />
        {notice && <p className="mb-4 rounded-xl border border-green/30 bg-green-soft px-3 py-2 text-[13px] text-green" role="status">{notice}</p>}
        {devOtp && (
          <p className="mb-4 rounded-xl border border-amber/30 bg-amber-soft px-3 py-2 text-[13px] text-amber">
            Development mode - OTP: <strong className="tracking-widest">{devOtp}</strong>
          </p>
        )}
        <Field
          label="One-time code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="123456"
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className={`${inputClass} text-center text-lg tracking-[0.5em]`}
          autoFocus
        />
        <p className={`-mt-2 mb-4 text-center text-xs ${expired ? "text-red" : "text-muted"}`} aria-live="polite">
          {expired ? "This code has expired. Request a new one." : `Code expires in ${formatCountdown(remaining)}`}
        </p>
        <button className={buttonClass} disabled={form.busy || otp.length !== 6 || expired}>{form.busy ? "Verifying..." : "Verify OTP"}</button>
      </form>
      <p className="mt-5 mb-0 flex items-center justify-between text-[13px] text-muted">
        <button type="button" className={linkClass} onClick={resend} disabled={resending || resendWait > 0}>{resending ? "Sending..." : resendWait > 0 ? `Resend OTP in ${resendWait}s` : "Resend OTP"}</button>
        <button type="button" className={linkClass} onClick={() => navigate("/login")}>Back to login</button>
      </p>
    </Card>
  );
}

export function ResetPasswordPage({ navigate }: { navigate: Navigate }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [done, setDone] = useState(false);

  // The reset step is only reachable after the OTP screen
  useEffect(() => {
    if (!recovery.email || !recovery.otp) navigate("/forgot-password", { replace: true });
  }, [navigate]);

  const form = useSubmit(async () => {
    await api.resetPassword({ email: recovery.email, otp: recovery.otp, password, confirmPassword });
    recovery.email = "";
    recovery.otp = "";
    recovery.devOtp = undefined;
    setDone(true);
  });

  if (done) {
    return (
      <Card title="Password updated" subtitle="Your password has been reset. You can now log in.">
        <button className={buttonClass} onClick={() => navigate("/login")}>Go to login</button>
      </Card>
    );
  }

  return (
    <Card title="Set a new password" subtitle="Choose a strong password for your account.">
      <form onSubmit={form.onSubmit} noValidate>
        <FormError message={form.error} />
        <Field label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={form.fields.password} hint={PASSWORD_HINT} autoFocus />
        <Field label="Confirm password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} error={form.fields.confirmPassword} />
        <button className={buttonClass} disabled={form.busy || !password}>{form.busy ? "Resetting..." : "Reset Password"}</button>
      </form>
    </Card>
  );
}
