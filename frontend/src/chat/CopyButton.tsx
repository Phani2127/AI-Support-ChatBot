import { useEffect, useRef, useState } from "react";
import Icon from "../Icon";

/** Copies text; falls back to a hidden textarea where the Clipboard API is unavailable (HTTP, old browsers). */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }

  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

type Props = {
  text: string;
  /** Visible label; the button is icon-only when omitted. */
  label?: string;
  /** Accessible name, e.g. "Copy answer". */
  ariaLabel: string;
  className?: string;
};

export default function CopyButton({ text, label, ariaLabel, className = "" }: Props) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    const ok = await copyToClipboard(text);
    setState(ok ? "copied" : "failed");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 1800);
  }

  const visible = state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : label;

  return (
    <button
      type="button"
      className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-transparent px-2 text-xs font-semibold text-muted transition hover:border-border hover:bg-surface-solid hover:text-text ${state === "copied" ? "!text-green" : ""} ${state === "failed" ? "!text-red" : ""} ${className}`}
      aria-label={ariaLabel}
      onClick={() => void copy()}
    >
      <Icon name={state === "copied" ? "check" : "copy"} size={14} />
      {visible && <span>{visible}</span>}
      <span className="sr-only" role="status" aria-live="polite">
        {state === "copied" ? "Copied to clipboard" : state === "failed" ? "Could not copy" : ""}
      </span>
    </button>
  );
}
