import { passwordStrength, PASSWORD_MAX_BYTES } from "./authValidation";

const SEGMENT_TONE = ["", "bg-red", "bg-amber", "bg-blue", "bg-green"] as const;
const LABEL_TONE = ["text-muted", "text-red", "text-amber", "text-blue", "text-green"] as const;

/** Strength bar plus a checklist of the rules the server enforces. */
export default function PasswordStrengthMeter({ password, id }: { password: string; id: string }) {
  const { score, label, checks, tooLong } = passwordStrength(password);

  return (
    <div className="-mt-2 mb-4" id={id}>
      <div className="flex gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <span
            key={segment}
            className={`h-1.5 flex-1 rounded-full transition-colors ${segment <= score ? SEGMENT_TONE[score] : "bg-border"}`}
          />
        ))}
      </div>

      <p className={`mt-1.5 mb-1 text-xs font-semibold ${LABEL_TONE[score]}`} role="status" aria-live="polite">
        {score === 0 ? "Choose a strong password" : `Password strength: ${label}`}
      </p>

      <ul className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-0.5 p-0 max-[380px]:grid-cols-1">
        {checks.map((check) => (
          <li
            key={check.id}
            className={`flex items-center gap-1.5 text-xs ${check.passed ? "text-green" : "text-muted"}`}
          >
            <span
              className={`grid size-3.5 shrink-0 place-items-center rounded-full border text-[9px] leading-none ${check.passed ? "border-green bg-green text-white dark:text-slate-950" : "border-border"}`}
              aria-hidden="true"
            >
              {check.passed ? "✓" : ""}
            </span>
            {check.label}
            <span className="sr-only">{check.passed ? " (met)" : " (not met)"}</span>
          </li>
        ))}
      </ul>

      {tooLong && (
        <p className="mt-1.5 mb-0 text-xs text-red" role="alert">
          Use at most {PASSWORD_MAX_BYTES} bytes (about {PASSWORD_MAX_BYTES} characters).
        </p>
      )}
    </div>
  );
}
