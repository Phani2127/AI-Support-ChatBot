import { FormEvent, useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { MessageBubble, TypingIndicator } from "./MessageBubble";
import { streamBasicChat } from "./chatStream";

type Message = {
  role: "user" | "assistant" | "error";
  content: string;
};

const GREETING: Message = { role: "assistant", content: "Hi! Ask me anything." };

export default function App() {
  const [messages, setMessages] = useState<Message[]>([GREETING]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const chatEpochRef = useRef(0);
  const streamAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const message = input.trim();
    if (!message || loading) return;
    const chatEpoch = chatEpochRef.current;

    setMessages((prev) => [
      ...prev,
      { role: "user", content: message },
      { role: "assistant", content: "" }
    ]);
    setInput("");
    setLoading(true);
    const controller = new AbortController();
    streamAbortRef.current = controller;

    try {
      await streamBasicChat(
        message,
        conversationId,
        (id) => {
          if (chatEpoch === chatEpochRef.current) setConversationId(id);
        },
        (token) => {
          if (chatEpoch !== chatEpochRef.current) return;
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (!last || last.role !== "assistant") return prev;
            return [...prev.slice(0, -1), { ...last, content: last.content + token }];
          });
        },
        controller.signal
      );
    } catch (error) {
      if (chatEpoch !== chatEpochRef.current) return;
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        return last?.role === "assistant" && last.content === ""
          ? prev.slice(0, -1)
          : prev;
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "error",
          content: error instanceof Error ? error.message : "Something went wrong."
        }
      ]);
    } finally {
      if (streamAbortRef.current === controller) streamAbortRef.current = null;
      if (chatEpoch === chatEpochRef.current) {
        setLoading(false);
      }
    }
  }

  function newChat() {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    chatEpochRef.current += 1;
    setConversationId(null);
    setMessages([GREETING]);
    setInput("");
    setLoading(false);
  }

  return (
    <main className="chat relative mx-[22px] my-[18px] flex h-[calc(100%-36px)] w-[min(100%-44px,1040px)] min-h-0 flex-col overflow-hidden rounded-3xl border border-border bg-surface shadow-xl backdrop-blur-lg max-[700px]:mx-[11px] max-[700px]:my-[11px] max-[700px]:h-[calc(100%-22px)] max-[700px]:w-[calc(100%-22px)] max-[700px]:rounded-[19px]">
      <header className="flex min-h-[78px] shrink-0 items-center justify-between gap-4 border-b border-border bg-gradient-to-r from-blue-soft via-surface-solid to-red-soft px-6 py-4 max-[700px]:min-h-[70px] max-[700px]:gap-2 max-[700px]:px-[15px] max-[700px]:py-3">
        <div className="flex min-w-0 items-center gap-3 max-[420px]:gap-2">
          <span className="grid size-[42px] shrink-0 place-items-center rounded-[14px] border border-blue/15 bg-gradient-to-br from-blue-soft to-red-soft text-blue max-[700px]:size-[37px] max-[700px]:rounded-xl"><Icon name="chat" size={21} /></span>
          <div>
            <h1 className="m-0 text-base font-bold tracking-tight text-text max-[700px]:text-sm">AI Assistant</h1>
            <p className="mt-1 mb-0 text-xs text-muted max-[700px]:max-w-[45vw] max-[700px]:overflow-hidden max-[700px]:text-[10px] max-[700px]:text-ellipsis max-[700px]:whitespace-nowrap">A simple conversational assistant</p>
          </div>
        </div>
        <button type="button" className="inline-flex min-h-[39px] shrink-0 items-center justify-center gap-2 rounded-xl border border-border bg-surface-solid px-3 text-[13px] font-semibold text-text transition hover:-translate-y-px hover:border-blue/45 hover:bg-blue-soft hover:text-blue max-[700px]:min-h-9 max-[700px]:px-2.5 max-[700px]:text-xs" onClick={newChat}>
          <Icon name="plus" size={17} />
          <span>New chat</span>
        </button>
      </header>

      <div className="messages flex min-h-0 flex-1 flex-col gap-[19px] overflow-y-auto bg-[radial-gradient(ellipse_at_50%_0,color-mix(in_srgb,var(--blue-soft)_46%,transparent),transparent_56%),var(--surface)] px-[clamp(16px,5vw,58px)] py-[26px] max-[700px]:gap-[15px] max-[700px]:px-[13px] max-[700px]:py-[19px]" aria-live="polite">
        {messages.map((m, i) => (
          m.role === "assistant" && m.content === ""
            ? null
            : <MessageBubble key={i} role={m.role} content={m.content} />
        ))}
        {loading && messages[messages.length - 1]?.content === "" && <TypingIndicator />}
        <div ref={bottomRef} />
      </div>

      <form className="mx-6 mb-5 flex items-end gap-2.5 rounded-[17px] border border-border bg-surface-subtle p-2 shadow-sm transition focus-within:border-blue/60 focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--blue)_10%,transparent)] max-[700px]:mx-3 max-[700px]:mb-3 max-[700px]:gap-1.5 max-[700px]:rounded-[14px] max-[700px]:p-1.5" onSubmit={handleSubmit} autoComplete="off">
        <input
          className="min-h-[42px] min-w-0 flex-1 rounded-[11px] border-0 bg-transparent px-3 py-2.5 text-sm leading-6 text-text outline-none placeholder:text-muted focus-visible:outline-none disabled:cursor-not-allowed max-[700px]:min-h-[39px] max-[700px]:px-[9px] max-[700px]:py-[9px] max-[700px]:text-[13px]"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Message your assistant..."
          autoFocus
          aria-label="Message your assistant"
        />
        <button
          type="submit"
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-strong to-red px-[15px] text-[13px] font-bold text-white shadow-md transition hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-50 max-[700px]:min-h-[39px] max-[700px]:px-[11px] max-[700px]:text-xs dark:text-slate-950"
          disabled={loading || !input.trim()}
          aria-label="Send message"
        >
          <span>Send</span>
          <Icon name="send" size={17} />
        </button>
      </form>
    </main>
  );
}
