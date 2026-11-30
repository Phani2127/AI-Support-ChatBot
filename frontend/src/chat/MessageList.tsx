import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Icon from "../Icon";

type Props = {
  /** Used to detect new content and to jump to the bottom when the user sends. */
  messages: { role: string; content: string }[];
  /** An answer is being produced. */
  busy: boolean;
  children: ReactNode;
};

const NEAR_BOTTOM_PX = 96;

/**
 * Scrollable conversation. It follows new content only while the reader is at the
 * bottom (so scrolling up to re-read is not hijacked), shows a "Latest" button when
 * content arrives out of view, and announces progress to screen readers without
 * reading every streamed token.
 */
export default function MessageList({ messages, busy, children }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const previousCount = useRef(messages.length);
  const [hasUnseen, setHasUnseen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const wasBusy = useRef(false);

  function scrollToBottom(smooth: boolean) {
    const el = scroller.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth && !reduce ? "smooth" : "auto" });
  }

  function onScroll() {
    const el = scroller.current;
    if (!el) return;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    if (stick.current) setHasUnseen(false);
  }

  useLayoutEffect(() => {
    const added = messages.length > previousCount.current;
    previousCount.current = messages.length;

    // Sending a message always brings you to the bottom
    if (added && messages[messages.length - 1]?.role === "user") stick.current = true;

    if (stick.current) scrollToBottom(added && !busy);
    else setHasUnseen(true);
  }, [messages, busy, children]);

  useEffect(() => {
    if (busy) setAnnouncement("The assistant is responding.");
    else if (wasBusy.current) setAnnouncement("Response complete.");
    wasBusy.current = busy;
  }, [busy]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scroller}
        className="messages flex min-h-0 flex-1 flex-col gap-[19px] overflow-y-auto bg-[radial-gradient(ellipse_at_50%_0,color-mix(in_srgb,var(--blue-soft)_46%,transparent),transparent_56%),var(--surface)] px-[clamp(16px,5vw,58px)] py-[26px] max-[700px]:gap-[15px] max-[700px]:px-[13px] max-[700px]:py-[19px]"
        role="log"
        aria-live="off"
        aria-label="Conversation"
        aria-busy={busy}
        tabIndex={0}
        onScroll={onScroll}
      >
        {children}
      </div>

      {hasUnseen && (
        <button
          type="button"
          className="absolute bottom-3 left-1/2 inline-flex min-h-9 -translate-x-1/2 items-center gap-1.5 rounded-full border border-blue/30 bg-surface-solid px-3.5 text-xs font-semibold text-blue shadow-lg transition hover:bg-blue-soft"
          onClick={() => {
            stick.current = true;
            setHasUnseen(false);
            scrollToBottom(true);
          }}
        >
          <Icon name="arrowDown" size={14} />
          Latest messages
        </button>
      )}

      <div className="sr-only" role="status" aria-live="polite">{announcement}</div>
    </div>
  );
}
