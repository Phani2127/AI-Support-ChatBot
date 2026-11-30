import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import Icon from "../Icon";

const MAX_HEIGHT_PX = 168;

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  /** When provided, the Send button turns into Stop while `loading`. */
  onStop?: () => void;
  loading: boolean;
  disabled?: boolean;
  placeholder: string;
  label: string;
  autoFocus?: boolean;
};

/** Message input: grows with its content, Enter sends, Shift+Enter adds a line, Stop cancels a reply. */
export default function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  loading,
  disabled = false,
  placeholder,
  label,
  autoFocus = false,
}: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const wasLoading = useRef(false);
  const canSend = !loading && !disabled && value.trim() !== "";

  // Grow with the content up to a cap, then scroll
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [value]);

  // Hand focus back when a reply finishes, unless the user moved on to something else
  useEffect(() => {
    if (wasLoading.current && !loading && !disabled) {
      const active = document.activeElement;
      if (!active || active === document.body) ref.current?.focus();
    }
    wasLoading.current = loading;
  }, [loading, disabled]);

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // isComposing: don't send while an IME (Japanese, Chinese, ...) is confirming text
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (canSend) onSubmit();
    }
  }

  const showStop = loading && onStop;

  return (
    <div className="mx-6 mb-5 max-[700px]:mx-3 max-[700px]:mb-3">
      <form
        className="flex items-end gap-2.5 rounded-[17px] border border-border bg-surface-subtle p-2 shadow-sm transition focus-within:border-blue/60 focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--blue)_10%,transparent)] max-[700px]:gap-1.5 max-[700px]:rounded-[14px] max-[700px]:p-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSend) onSubmit();
        }}
        autoComplete="off"
      >
        <textarea
          ref={ref}
          className="min-h-[42px] min-w-0 flex-1 resize-none rounded-[11px] border-0 bg-transparent px-3 py-2.5 text-sm leading-6 text-text outline-none placeholder:text-muted focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 max-[700px]:min-h-[42px] max-[700px]:px-[9px] max-[700px]:text-[16px]"
          rows={1}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label={label}
          disabled={disabled}
          autoFocus={autoFocus}
        />
        {showStop ? (
          <button
            type="button"
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-red/40 bg-red-soft px-[15px] text-[13px] font-bold text-red transition hover:-translate-y-px max-[700px]:px-[11px] max-[700px]:text-xs"
            onClick={onStop}
          >
            <Icon name="stop" size={15} />
            <span>Stop</span>
          </button>
        ) : (
          <button
            type="submit"
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-strong to-accent px-[15px] text-[13px] font-bold text-white shadow-md transition hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-50 max-[700px]:px-[11px] max-[700px]:text-xs dark:text-slate-950"
            disabled={!canSend}
          >
            <span>Send</span>
            <Icon name="send" size={17} />
          </button>
        )}
      </form>
      <p className="mt-1.5 mb-0 px-1 text-[11px] text-muted max-[700px]:hidden">
        <kbd className="rounded border border-border bg-surface-subtle px-1 font-sans">Enter</kbd> to send ·{" "}
        <kbd className="rounded border border-border bg-surface-subtle px-1 font-sans">Shift</kbd>+
        <kbd className="rounded border border-border bg-surface-subtle px-1 font-sans">Enter</kbd> for a new line
      </p>
    </div>
  );
}
