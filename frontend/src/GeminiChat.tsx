import { authFetch } from "./auth/session";
import { FormEvent, useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { MessageBubble, TypingIndicator } from "./MessageBubble";

type Message = {
  role: "user" | "assistant" | "error";
  content: string;
};

const GREETING: Message = {
  role: "assistant",
  content:
    "Hi! Ask about our policies (FAQ search) or an order, e.g. \"Where is my order 12345?\"",
};

const SAMPLES = [
  // Order lookups
  "Where is my order 12345?",
  "How do I return my order 12345?",
  // FAQs (match src/scripts/ingest-faqs.ts)
  "How can I reset my password?",
  "How can I contact customer support?",
  "Can I get a refund?",
  "How do I update my email address?",
  "What payment methods do you accept?",
  "How do I create an account?",
  "How do I change my password?",
  "How do I delete my account?",
  "Why am I not receiving the verification email?",
  "How do I update my phone number?",
  "How do I enable two-factor authentication?",
  "My account is locked. What should I do?",
  "How do I track my order?",
  "How long does shipping take?",
  "How much does shipping cost?",
  "Do you ship internationally?",
  "Can I change my shipping address after placing an order?",
  "Can I cancel my order?",
  "Can I modify my order after placing it?",
  "My order has not arrived. What should I do?",
  "I received a damaged item. What should I do?",
  "I received the wrong item. What should I do?",
  "What is your return policy?",
  "How do I return an item?",
  "How long does a refund take?",
  "Will I get my shipping fee refunded?",
  "Can I exchange an item instead of returning it?",
  "Which credit cards do you accept?",
  "Is it safe to enter my payment information?",
  "Why was my payment declined?",
  "I was charged twice. What should I do?",
  "Where can I find my invoice?",
  "How do I apply a promo code?",
  "Why is my promo code not working?",
  "Do you offer gift cards?",
  "How do I redeem a gift card?",
  "Do you offer discounts for students or bulk orders?",
  "What are your customer support hours?",
  "How quickly will support respond to my email?",
  "Is there a phone number for support?",
  "How do I report a bug or technical problem?",
  "Which browsers do you support?",
  "Do you have a mobile app?",
  "How do I unsubscribe from marketing emails?",
  "How do I manage my notification preferences?",
  "How is my personal data used?",
  "Can I download a copy of my data?",
  "How do I cancel my subscription?",
  "Will my subscription renew automatically?",
  "How do I leave a product review?"
];

// Combined RAG + function-calling chat. Calls POST /api/gemini-chat.
export default function GeminiChat() {
  const [messages, setMessages] = useState<Message[]>([GREETING]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const chatEpochRef = useRef(0);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || loading) return;
    const chatEpoch = chatEpochRef.current;

    setMessages((prev) => [...prev, { role: "user", content: message }]);
    setInput("");
    setLoading(true);

    try {
      const res = await authFetch("/api/gemini-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, conversationId: conversationId ?? undefined })
      });
      const json = await res.json();
      if (chatEpoch !== chatEpochRef.current) return;

      if (!res.ok || !json.success) {
        setMessages((prev) => [
          ...prev,
          { role: "error", content: json.message || "Something went wrong." }
        ]);
      } else {
        setConversationId(json.conversationId);
        setMessages((prev) => [...prev, { role: "assistant", content: json.answer }]);
      }
    } catch {
      if (chatEpoch !== chatEpochRef.current) return;
      setMessages((prev) => [...prev, { role: "error", content: "Could not reach the server." }]);
    } finally {
      if (chatEpoch === chatEpochRef.current) {
        setLoading(false);
      }
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void send(input);
  }

  function newChat() {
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
          <span className="grid size-[42px] shrink-0 place-items-center rounded-[14px] border border-red/25 bg-gradient-to-br from-red-soft to-blue-soft text-red max-[700px]:size-[37px] max-[700px]:rounded-xl"><Icon name="headset" size={21} /></span>
          <div>
            <h1 className="m-0 text-base font-bold tracking-tight text-text max-[700px]:text-sm">Customer support</h1>
            <p className="mt-1 mb-0 text-xs text-muted max-[700px]:max-w-[45vw] max-[700px]:overflow-hidden max-[700px]:text-[10px] max-[700px]:text-ellipsis max-[700px]:whitespace-nowrap">Answers from FAQs, with live order lookup</p>
          </div>
        </div>
        <button type="button" className="inline-flex min-h-[39px] shrink-0 items-center justify-center gap-2 rounded-xl border border-border bg-surface-solid px-3 text-[13px] font-semibold text-text transition hover:-translate-y-px hover:border-blue/45 hover:bg-blue-soft hover:text-blue max-[700px]:min-h-9 max-[700px]:px-2.5 max-[700px]:text-xs" onClick={newChat}>
          <Icon name="plus" size={17} />
          <span>New chat</span>
        </button>
      </header>

      <div className="shrink-0 border-b border-border bg-gradient-to-r from-blue-soft/50 via-surface-subtle to-red-soft/40 px-6 pt-3 max-[700px]:px-[14px] max-[700px]:pt-2.5">
        <span className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-muted uppercase"><Icon className="text-red" name="sparkles" size={15} /> Try a prompt</span>
        <div className="flex gap-2 overflow-x-auto px-0 pb-3 [scrollbar-width:thin] max-[700px]:pb-[9px]">
          {SAMPLES.map((s) => (
            <button className="shrink-0 rounded-full border border-border bg-surface-solid px-3 py-2 text-xs whitespace-nowrap text-muted transition hover:border-blue/45 hover:bg-blue-soft hover:text-blue-strong disabled:cursor-not-allowed disabled:opacity-55" key={s} type="button" disabled={loading} onClick={() => void send(s)}>
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="messages flex min-h-0 flex-1 flex-col gap-[19px] overflow-y-auto bg-[radial-gradient(ellipse_at_50%_0,color-mix(in_srgb,var(--blue-soft)_46%,transparent),transparent_56%),var(--surface)] px-[clamp(16px,5vw,58px)] py-[26px] max-[700px]:gap-[15px] max-[700px]:px-[13px] max-[700px]:py-[19px]" aria-live="polite">
        {messages.map((m, i) => (
          <MessageBubble key={i} role={m.role} content={m.content} />
        ))}
        {loading && <TypingIndicator />}
        <div ref={bottomRef} />
      </div>

      <form className="mx-6 mb-5 flex items-end gap-2.5 rounded-[17px] border border-border bg-surface-subtle p-2 shadow-sm transition focus-within:border-blue/60 focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--blue)_10%,transparent)] max-[700px]:mx-3 max-[700px]:mb-3 max-[700px]:gap-1.5 max-[700px]:rounded-[14px] max-[700px]:p-1.5" onSubmit={handleSubmit} autoComplete="off">
        <input
          className="min-h-[42px] min-w-0 flex-1 rounded-[11px] border-0 bg-transparent px-3 py-2.5 text-sm leading-6 text-text outline-none placeholder:text-muted focus-visible:outline-none disabled:cursor-not-allowed max-[700px]:min-h-[39px] max-[700px]:px-[9px] max-[700px]:py-[9px] max-[700px]:text-[13px]"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a support question..."
          autoFocus
          aria-label="Ask customer support"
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
