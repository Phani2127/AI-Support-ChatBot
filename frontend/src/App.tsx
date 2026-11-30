import { useRef, useState } from "react";
import { MessageBubble, TypingIndicator } from "./MessageBubble";
import { streamBasicChat } from "./chatStream";
import { ChatShell, HeaderButton, StarterPrompts } from "./chat/ChatShell";
import Composer from "./chat/Composer";
import MessageList from "./chat/MessageList";

type Message = {
  role: "user" | "assistant" | "error";
  content: string;
};

const GREETING: Message = { role: "assistant", content: "Hi! Ask me anything." };

const STARTERS = [
  "Explain retrieval-augmented generation in simple terms",
  "Write a polite reply to a customer asking for a refund",
  "Compare live chat and email support in a short table",
  "Give me a checklist for onboarding a new support agent"
];

export default function App() {
  const [messages, setMessages] = useState<Message[]>([GREETING]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const chatEpochRef = useRef(0);
  const streamAbortRef = useRef<AbortController | null>(null);
  const stoppedRef = useRef(false);

  async function send(text: string) {
    const message = text.trim();
    if (!message || loading) return;
    const chatEpoch = chatEpochRef.current;

    setMessages((prev) => [
      ...prev,
      { role: "user", content: message },
      { role: "assistant", content: "" }
    ]);
    setInput("");
    setLoading(true);
    stoppedRef.current = false;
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
      // Drop an empty bubble; keep whatever arrived before the failure or the Stop click
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        return last?.role === "assistant" && last.content === "" ? prev.slice(0, -1) : prev;
      });
      if (!stoppedRef.current) {
        setMessages((prev) => [
          ...prev,
          {
            role: "error",
            content: error instanceof Error ? error.message : "Something went wrong."
          }
        ]);
      }
    } finally {
      if (streamAbortRef.current === controller) streamAbortRef.current = null;
      if (chatEpoch === chatEpochRef.current) {
        setLoading(false);
      }
    }
  }

  function stop() {
    stoppedRef.current = true;
    streamAbortRef.current?.abort();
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

  const last = messages[messages.length - 1];
  const streaming = loading && last?.role === "assistant" && last.content !== "";

  return (
    <ChatShell
      icon="chat"
      title="AI Assistant"
      subtitle="A simple conversational assistant"
      actions={<HeaderButton icon="plus" label="New chat" onClick={newChat} />}
    >
      <MessageList messages={messages} busy={loading}>
        {messages.map((m, i) => (
          m.role === "assistant" && m.content === ""
            ? null
            : <MessageBubble key={i} role={m.role} content={m.content} streaming={streaming && i === messages.length - 1} />
        ))}
        {messages.length === 1 && !loading && (
          <StarterPrompts title="Try asking" prompts={STARTERS} onPick={(prompt) => void send(prompt)} />
        )}
        {loading && last?.content === "" && <TypingIndicator />}
      </MessageList>

      <Composer
        value={input}
        onChange={setInput}
        onSubmit={() => void send(input)}
        onStop={stop}
        loading={loading}
        placeholder="Message your assistant..."
        label="Message your assistant"
        autoFocus
      />
    </ChatShell>
  );
}
