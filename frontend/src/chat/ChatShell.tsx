import type { ReactNode } from "react";
import Icon, { type IconName } from "../Icon";

type Tone = "blue" | "accent";

const ICON_TONE: Record<Tone, string> = {
  blue: "border-blue/15 from-blue-soft to-accent-soft text-blue",
  accent: "border-accent/25 from-accent-soft to-blue-soft text-accent",
};

type ShellProps = {
  icon: IconName;
  tone?: Tone;
  title: string;
  subtitle: string;
  /** Buttons shown at the right of the header. */
  actions?: ReactNode;
  children: ReactNode;
};

/** The card, header and landmark shared by every chat page. */
export function ChatShell({ icon, tone = "blue", title, subtitle, actions, children }: ShellProps) {
  return (
    <main
      aria-labelledby="chat-title"
      className="chat relative mx-[22px] my-[18px] flex h-[calc(100%-36px)] w-[min(100%-44px,1040px)] min-h-0 flex-col overflow-hidden rounded-3xl border border-border bg-surface shadow-xl backdrop-blur-lg max-[700px]:mx-[11px] max-[700px]:my-[11px] max-[700px]:h-[calc(100%-22px)] max-[700px]:w-[calc(100%-22px)] max-[700px]:rounded-[19px]"
    >
      <header className="flex min-h-[78px] shrink-0 items-center justify-between gap-4 border-b border-border bg-gradient-to-r from-blue-soft via-surface-solid to-accent-soft px-6 py-4 max-[700px]:min-h-[70px] max-[700px]:gap-2 max-[700px]:px-[15px] max-[700px]:py-3">
        <div className="flex min-w-0 items-center gap-3 max-[420px]:gap-2">
          <span className={`grid size-[42px] shrink-0 place-items-center rounded-[14px] border bg-gradient-to-br max-[700px]:size-[37px] max-[700px]:rounded-xl ${ICON_TONE[tone]}`}>
            <Icon name={icon} size={21} />
          </span>
          <div className="min-w-0">
            <h1 className="m-0 text-base font-bold tracking-tight text-text max-[700px]:text-sm" id="chat-title">{title}</h1>
            <p className="mt-1 mb-0 text-xs text-muted max-[700px]:max-w-[45vw] max-[700px]:truncate max-[700px]:text-[11px]">{subtitle}</p>
          </div>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2 max-[420px]:gap-1">{actions}</div>}
      </header>
      {children}
    </main>
  );
}

type HeaderButtonProps = {
  icon: IconName;
  label: string;
  onClick: () => void;
  active?: boolean;
  expanded?: boolean;
};

/** Secondary action in the chat header (New chat, History). */
export function HeaderButton({ icon, label, onClick, active = false, expanded }: HeaderButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-border bg-surface-solid px-3 text-[13px] font-semibold text-text transition hover:-translate-y-px hover:border-blue/45 hover:bg-blue-soft hover:text-blue max-[700px]:px-2.5 max-[700px]:text-xs max-[420px]:px-2 ${active ? "border-blue/45 bg-blue-soft text-blue" : ""}`}
      aria-expanded={expanded}
      onClick={onClick}
    >
      <Icon name={icon} size={17} />
      <span>{label}</span>
    </button>
  );
}

type EmptyProps = {
  title: string;
  prompts: string[];
  disabled?: boolean;
  onPick: (prompt: string) => void;
};

/** Shown on a fresh chat so people know what to try. */
export function StarterPrompts({ title, prompts, disabled = false, onPick }: EmptyProps) {
  return (
    <section className="message-in mx-auto mt-2 w-full max-w-[640px]" aria-label={title}>
      <p className="mb-2 flex items-center justify-center gap-1.5 text-xs font-semibold text-muted">
        <Icon className="text-accent" name="sparkles" size={14} />
        {title}
      </p>
      <div className="grid grid-cols-2 gap-2 max-[560px]:grid-cols-1">
        {prompts.map((prompt) => (
          <button
            type="button"
            key={prompt}
            disabled={disabled}
            className="rounded-xl border border-border bg-surface-solid px-3.5 py-2.5 text-left text-[13px] text-text transition hover:-translate-y-px hover:border-blue/45 hover:bg-blue-soft hover:text-blue-strong disabled:cursor-not-allowed disabled:opacity-55"
            onClick={() => onPick(prompt)}
          >
            {prompt}
          </button>
        ))}
      </div>
    </section>
  );
}
