import { FormEvent, useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from "react";
import * as api from "./authApi";
import { ApiError, type FieldErrors } from "./authApi";
import { useAuth } from "./AuthContext";
import { OTP_LENGTH, isValidEmail, normalizeOtp, passwordStrength, validateFullName } from "./authValidation";
import OtpInput from "./OtpInput";
import PasswordStrengthMeter from "./PasswordStrengthMeter";
import BrandLogo from "../BrandLogo";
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

const inputClass =
  "min-h-[46px] w-full rounded-xl border bg-surface-subtle px-3 text-sm text-text outline-none transition placeholder:text-muted focus:border-blue/60 focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--blue)_10%,transparent)] disabled:opacity-60 max-[700px]:text-[16px]";
const buttonClass =
  "inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-strong to-accent px-4 text-sm font-bold text-white shadow-md transition hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-950";
const linkClass = "inline-flex min-h-8 cursor-pointer items-center border-0 bg-transparent p-0 text-[13px] font-semibold text-blue hover:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60";

function Spinner() {
  return <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />;
}

function SubmitButton({ busy, idle, working, disabled }: { busy: boolean; idle: string; working: string; disabled?: boolean }) {
  return (
    <button className={buttonClass} disabled={busy || disabled}>
      {busy && <Spinner />}
      {busy ? working : idle}
    </button>
  );
}

function Card({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main
      aria-labelledby="auth-title"
      className="mx-auto flex min-h-0 w-full flex-1 items-start justify-center overflow-y-auto px-4 py-8 max-[700px]:py-5 min-[701px]:items-center"
    >
      <div className="w-full max-w-[420px]">
        <div className="mb-5 flex items-center justify-center gap-2.5">
          <BrandLogo className="size-9 rounded-xl shadow-[0_6px_16px_rgba(40,100,223,0.22)]" />
          <span className="text-[15px] font-bold tracking-[-0.02em] text-blue-strong"><span className="text-accent">AI</span> Customer Support</span>
        </div>
        <div className="message-in rounded-3xl border border-border bg-surface p-8 shadow-xl backdrop-blur-lg max-[420px]:p-5">
          <h1 className="m-0 text-xl font-bold tracking-tight text-text" id="auth-title">{title}</h1>
          <p className="mt-1.5 mb-6 text-[13px] text-muted">{subtitle}</p>
          {children}
        </div>
      </div>
    </main>
  );
}

type FieldProps = {
  label: string;
  error?: string | null;
  hint?: string;
  /** Extra content rendered between the input and the error, e.g. a strength meter */
  below?: ReactNode;
} & InputHTMLAttributes<HTMLInputElement>;

function Field({ label, error, hint, below, className, type = "text", ...props }: FieldProps) {
  const [showPassword, setShowPassword] = useState(false);
  const inputId = useId();
  const messageId = `${inputId}-message`;
  const isPassword = type === "password";
  const message = error || hint;

  return (
    <div className="mb-4">
      <label htmlFor={inputId} className="mb-1.5 block text-xs font-semibold text-text">{label}</label>
      <div className="relative">
        <input
          id={inputId}
          className={`${className ?? inputClass} ${error ? "border-red" : "border-border"}${isPassword ? " pr-12" : ""}`}
          type={isPassword && showPassword ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? messageId : undefined}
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
      {below}
      {message && (
        <span
          className={`mt-1 block text-xs ${error ? "text-red" : "text-muted"}`}
          id={messageId}
          role={error ? "alert" : undefined}
        >
          {message}
        </span>
      )}
    </div>
  );
}

function Notice({ tone, children }: { tone: "error" | "success" | "warning" | "dev"; children: ReactNode }) {
  const style = {
    error: "border-red/30 bg-red-soft text-red",
    success: "border-green/30 bg-green-soft text-green",
    warning: "border-amber/30 bg-amber-soft text-amber",
    dev: "border-amber/30 bg-amber-soft text-amber"
  }[tone];

  return (
    <p className={`mb-4 rounded-xl border px-3 py-2 text-[13px] ${style}`} role={tone === "error" ? "alert" : "status"}>
      {children}
    </p>
  );
}

function FormError({ message }: { message: string }) {
  return message ? <Notice tone="error">{message}</Notice> : null;
}

/** Shared submit handling: busy flag, general error and per-field errors from the server. */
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

  return { busy, error, fields, setError, setFields, onSubmit };
}

/** Per-field "touched" tracking so errors appear after the user leaves a field or submits. */
function useTouched() {
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);

  return {
    touch: (name: string) => setTouched((current) => (current[name] ? current : { ...current, [name]: true })),
    submit: () => setSubmitted(true),
    visible: <T extends string>(name: string, message: T | null): T | undefined =>
      (touched[name] || submitted) && message ? message : undefined
  };
}

export function LoginPage({ navigate, next }: { navigate: Navigate; next: string }) {
  const { login, sessionExpired } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const form = useSubmit(async () => {
    await login(email.trim(), password);
    navigate(next, { replace: true });
  });

  return (
    <Card title="Welcome back" subtitle="Log in to start chatting with the assistants.">
      <form onSubmit={form.onSubmit} noValidate>
        {sessionExpired && !form.error && <Notice tone="warning">Your session expired. Please log in again.</Notice>}
        <FormError message={form.error} />
        <Field
          label="Email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={form.fields.email}
          autoFocus
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={form.fields.password}
        />
        <div className="-mt-2 mb-3 text-right">
          <button type="button" className={linkClass} onClick={() => navigate("/forgot-password")}>Forgot password?</button>
        </div>
        <SubmitButton busy={form.busy} idle="Login" working="Logging in..." disabled={!email || !password} />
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
  const formRef = useRef<HTMLFormElement>(null);
  const meterId = useId();
  const field = useTouched();

  const strength = passwordStrength(password);
  const problems = {
    fullName: validateFullName(fullName),
    email: isValidEmail(email) ? null : "Enter a valid email address.",
    password: strength.valid
      ? null
      : strength.tooLong
        ? "Use at most 72 bytes."
        : "Your password does not meet all the requirements.",
    confirmPassword: password === confirmPassword ? null : "Passwords do not match."
  };

  const form = useSubmit(async () => {
    field.submit();
    const firstInvalid = (Object.keys(problems) as (keyof typeof problems)[]).find((name) => problems[name]);
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLInputElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }

    await register({ fullName: fullName.trim(), email: email.trim(), password, confirmPassword });
    navigate(next, { replace: true });
  });

  // Server errors win; otherwise show local ones once a field was visited
  const error = (name: keyof typeof problems) => form.fields[name] ?? field.visible(name, problems[name]);

  return (
    <Card title="Create your account" subtitle="Register to use Basic Chat and Document Chat.">
      <form onSubmit={form.onSubmit} noValidate ref={formRef}>
        <FormError message={form.error} />
        <Field
          label="Full name"
          name="fullName"
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          onBlur={() => field.touch("fullName")}
          error={error("fullName")}
          autoFocus
        />
        <Field
          label="Email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => field.touch("email")}
          error={error("email")}
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onBlur={() => field.touch("password")}
          error={error("password")}
          below={<PasswordStrengthMeter password={password} id={meterId} />}
        />
        <Field
          label="Confirm password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          onBlur={() => field.touch("confirmPassword")}
          error={error("confirmPassword")}
        />
        <SubmitButton busy={form.busy} idle="Register" working="Creating account..." />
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
  const [localError, setLocalError] = useState("");
  const form = useSubmit(async () => {
    if (!isValidEmail(email)) {
      setLocalError("Enter a valid email address.");
      return;
    }
    setLocalError("");

    const res = await api.forgotPassword(email.trim());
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
        <Field
          label="Email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => { setEmail(e.target.value); setLocalError(""); }}
          error={localError || form.fields.email}
          autoFocus
        />
        <SubmitButton busy={form.busy} idle="Send OTP" working="Sending..." disabled={!email} />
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
  const labelId = useId();
  const errorId = useId();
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

  function changeOtp(value: string) {
    setOtp(value);
    if (form.error) form.setError("");
  }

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

  // Screen readers hear about the expiry at two moments, not on every tick
  const expiryAnnouncement = expired
    ? "The code has expired."
    : remaining <= 60_000
      ? "The code expires in under a minute."
      : "";

  return (
    <Card title="Verify your email" subtitle={`Enter the 6-digit code sent to ${recovery.email || "your email"}.`}>
      <form onSubmit={form.onSubmit} noValidate>
        {notice && <Notice tone="success">{notice}</Notice>}
        {devOtp && (
          <Notice tone="dev">
            Development mode - OTP: <strong className="tracking-widest">{devOtp}</strong>{" "}
            <button type="button" className="ml-1 font-semibold underline" onClick={() => changeOtp(normalizeOtp(devOtp))}>Fill it in</button>
          </Notice>
        )}

        <span className="mb-1.5 block text-xs font-semibold text-text" id={labelId}>One-time code</span>
        <OtpInput
          value={otp}
          onChange={changeOtp}
          invalid={Boolean(form.error)}
          disabled={form.busy}
          autoFocus
          labelledBy={labelId}
          describedBy={form.error ? errorId : undefined}
        />
        {form.error && (
          <p className="mt-2 mb-0 text-xs text-red" id={errorId} role="alert">{form.error}</p>
        )}

        <p className={`mt-3 mb-4 text-center text-xs ${expired ? "text-red" : "text-muted"}`}>
          {expired ? "This code has expired. Request a new one." : `Code expires in ${formatCountdown(remaining)}`}
        </p>
        <span className="sr-only" role="status" aria-live="polite">{expiryAnnouncement}</span>

        <SubmitButton busy={form.busy} idle="Verify OTP" working="Verifying..." disabled={otp.length !== OTP_LENGTH || expired} />
      </form>
      <p className="mt-5 mb-0 flex items-center justify-between text-[13px] text-muted">
        <button type="button" className={linkClass} onClick={resend} disabled={resending || resendWait > 0}>
          {resending ? "Sending..." : resendWait > 0 ? `Resend OTP in ${resendWait}s` : "Resend OTP"}
        </button>
        <button type="button" className={linkClass} onClick={() => navigate("/login")}>Back to login</button>
      </p>
    </Card>
  );
}

export function ResetPasswordPage({ navigate }: { navigate: Navigate }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [done, setDone] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const meterId = useId();
  const field = useTouched();

  // The reset step is only reachable after the OTP screen
  useEffect(() => {
    if (!recovery.email || !recovery.otp) navigate("/forgot-password", { replace: true });
  }, [navigate]);

  const strength = passwordStrength(password);
  const problems = {
    password: strength.valid ? null : strength.tooLong ? "Use at most 72 bytes." : "Your password does not meet all the requirements.",
    confirmPassword: password === confirmPassword ? null : "Passwords do not match."
  };

  const form = useSubmit(async () => {
    field.submit();
    const firstInvalid = (Object.keys(problems) as (keyof typeof problems)[]).find((name) => problems[name]);
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLInputElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }

    await api.resetPassword({ email: recovery.email, otp: recovery.otp, password, confirmPassword });
    recovery.email = "";
    recovery.otp = "";
    recovery.devOtp = undefined;
    setDone(true);
  });

  const error = (name: keyof typeof problems) => form.fields[name] ?? field.visible(name, problems[name]);

  if (done) {
    return (
      <Card title="Password updated" subtitle="Your password has been reset. You can now log in.">
        <div className="mb-4 grid size-12 place-items-center rounded-full bg-green-soft text-green" aria-hidden="true">
          <Icon name="check" size={26} />
        </div>
        <button className={buttonClass} onClick={() => navigate("/login")} autoFocus>Go to login</button>
      </Card>
    );
  }

  return (
    <Card title="Set a new password" subtitle="Choose a strong password for your account.">
      <form onSubmit={form.onSubmit} noValidate ref={formRef}>
        <FormError message={form.error} />
        <Field
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onBlur={() => field.touch("password")}
          error={error("password")}
          below={<PasswordStrengthMeter password={password} id={meterId} />}
          autoFocus
        />
        <Field
          label="Confirm password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          onBlur={() => field.touch("confirmPassword")}
          error={error("confirmPassword")}
        />
        <SubmitButton busy={form.busy} idle="Reset Password" working="Resetting..." disabled={!password} />
      </form>
    </Card>
  );
}
