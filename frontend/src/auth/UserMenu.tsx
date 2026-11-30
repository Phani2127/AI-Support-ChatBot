import { useEffect, useId, useRef, useState } from "react";
import Icon from "../Icon";
import { initialsOf } from "./initials";

type Props = {
  user: { fullName: string; email: string };
  onLogout: () => void | Promise<void>;
};

/**
 * Profile button with a small disclosure panel: who is signed in, and Log out.
 * Escape closes it and returns focus to the button; so does clicking elsewhere or tabbing away.
 */
export default function UserMenu({ user, onLogout }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function logout() {
    setBusy(true);
    try {
      await onLogout();
    } finally {
      setBusy(false);
      setOpen(false);
    }
  }

  return (
    <div
      className="relative"
      ref={root}
      onBlur={(event) => {
        // Close when focus moves to something outside the menu (e.g. Tab past the panel)
        if (open && !event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-surface-solid py-1 pr-2.5 pl-1.5 text-xs font-semibold text-text transition hover:border-blue/45 hover:bg-blue-soft/50"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Account menu for ${user.fullName}`}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-blue-strong to-accent text-[11px] font-bold text-white dark:text-slate-950" aria-hidden="true">
          {initialsOf(user.fullName)}
        </span>
        <span className="max-w-[120px] truncate max-[900px]:hidden">{user.fullName}</span>
        <Icon className={`text-muted transition-transform ${open ? "rotate-180" : ""}`} name="chevronDown" size={15} />
      </button>

      {open && (
        <div
          id={panelId}
          className="message-in absolute top-full right-0 z-30 mt-2 w-[min(280px,calc(100vw-24px))] rounded-2xl border border-border bg-surface-solid p-2 shadow-xl"
        >
          <div className="flex items-center gap-3 rounded-xl px-2.5 py-2.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-blue-strong to-accent text-sm font-bold text-white dark:text-slate-950" aria-hidden="true">
              {initialsOf(user.fullName)}
            </span>
            <div className="min-w-0">
              <p className="m-0 truncate text-sm font-bold text-text">{user.fullName}</p>
              <p className="m-0 truncate text-xs text-muted" title={user.email}>{user.email}</p>
            </div>
          </div>
          <hr className="my-1 border-0 border-t border-border" />
          <button
            type="button"
            className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-[13px] font-semibold text-text transition hover:bg-red-soft hover:text-red disabled:cursor-not-allowed disabled:opacity-60"
            disabled={busy}
            onClick={() => void logout()}
          >
            <Icon name="logOut" size={17} />
            {busy ? "Logging out..." : "Log out"}
          </button>
        </div>
      )}
    </div>
  );
}
