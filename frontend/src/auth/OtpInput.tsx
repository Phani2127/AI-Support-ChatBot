import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { OTP_LENGTH, normalizeOtp } from "./authValidation";

type Props = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  /** id of the element that labels the group */
  labelledBy: string;
  describedBy?: string;
};

/**
 * One box per digit. Typing advances, Backspace steps back, arrow keys move, and pasting
 * (or an SMS autofill into the first box) fills every box at once.
 */
export default function OtpInput({ value, onChange, disabled, invalid, autoFocus, labelledBy, describedBy }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  function focusBox(index: number) {
    const target = refs.current[Math.max(0, Math.min(index, OTP_LENGTH - 1))];
    target?.focus();
    target?.select();
  }

  function setValue(next: string, focusIndex: number) {
    onChange(normalizeOtp(next));
    // Wait for React to render the new digits before moving focus
    requestAnimationFrame(() => focusBox(focusIndex));
  }

  function handleChange(index: number, raw: string) {
    const typed = normalizeOtp(raw);

    if (typed === "") {
      // The digit in this box was deleted
      setValue(value.slice(0, index) + value.slice(index + 1), index);
      return;
    }

    // One digit, or several (paste / SMS autofill): write them from this box onwards
    const start = Math.min(index, value.length);
    const next = value.slice(0, start) + typed + value.slice(start + typed.length);
    setValue(next, start + typed.length);
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace" && !value[index] && index > 0) {
      event.preventDefault();
      setValue(value.slice(0, index - 1) + value.slice(index), index - 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusBox(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      focusBox(index + 1);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = normalizeOtp(event.clipboardData.getData("text"));
    if (!pasted) return;
    event.preventDefault();
    setValue(pasted, pasted.length);
  }

  return (
    <div className="flex justify-between gap-2" role="group" aria-labelledby={labelledBy} aria-describedby={describedBy}>
      {Array.from({ length: OTP_LENGTH }, (_, index) => (
        <input
          key={index}
          ref={(element) => { refs.current[index] = element; }}
          className={`h-12 w-full min-w-0 rounded-xl border bg-surface-subtle text-center text-lg font-semibold text-text outline-none transition focus:border-blue/60 focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--blue)_10%,transparent)] disabled:opacity-60 ${invalid ? "border-red" : "border-border"}`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          // a longer limit on every box so an autofilled or pasted code is not truncated
          maxLength={OTP_LENGTH}
          autoComplete={index === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${index + 1} of ${OTP_LENGTH}`}
          aria-invalid={invalid ? true : undefined}
          value={value[index] ?? ""}
          disabled={disabled}
          autoFocus={autoFocus && index === 0}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          onFocus={(event) => event.target.select()}
        />
      ))}
    </div>
  );
}
