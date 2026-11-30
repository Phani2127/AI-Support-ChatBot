import Icon from "./Icon";
import CopyButton from "./chat/CopyButton";
import Markdown from "./chat/Markdown";

export type MessageRole = "user" | "assistant" | "error";

/** A document an answer was grounded in (document chat). */
export type MessageSource = {
  fileName: string;
  chunkIndexes: number[];
};

type MessageProps = {
  role: MessageRole;
  content: string;
  sources?: MessageSource[];
  /** True while the answer is still arriving: hides actions that need the full text. */
  streaming?: boolean;
};

const SPEAKER: Record<MessageRole, string> = {
  user: "You said: ",
  assistant: "Assistant said: ",
  error: "Error: ",
};

export function MessageBubble({ role, content, sources, streaming = false }: MessageProps) {
  const bubbleTone = role === "user"
    ? "border-transparent bg-gradient-to-br from-blue-strong via-blue-strong to-accent text-white shadow-md"
    : role === "error"
      ? "border-red/25 bg-red-soft text-red"
      : "border-blue/15 bg-gradient-to-br from-surface-solid to-blue-soft/25 text-text";
  const avatarTone = role === "user"
    ? "border-transparent bg-gradient-to-br from-blue to-blue-strong text-white"
    : role === "error"
      ? "border-red/25 bg-red-soft text-red"
      : "border-blue/15 bg-gradient-to-br from-surface-solid to-blue-soft text-blue";
  const canCopy = role === "assistant" && !streaming && content.trim() !== "";

  return (
    <div className={`message-in group flex w-full items-end gap-2 ${role === "user" ? "justify-end" : ""}`}>
      {role !== "user" && (
        <span className={`grid size-[30px] shrink-0 place-items-center self-start rounded-[11px] border ${avatarTone} max-[700px]:size-[27px] max-[700px]:rounded-[10px]`}>
          <Icon name={role === "error" ? "alert" : "bot"} size={16} />
        </span>
      )}
      <div className={`flex min-w-0 max-w-[min(78%,720px)] flex-col ${role === "user" ? "items-end" : "items-start"} max-[700px]:max-w-[84%]`}>
        <div
          className={`wrap-anywhere rounded-[17px] border px-[15px] py-3 text-sm leading-relaxed shadow-sm max-[700px]:px-3 max-[700px]:py-2.5 max-[700px]:text-[13px] ${role === "user" ? "whitespace-pre-wrap rounded-br-[5px]" : role === "assistant" ? "w-full rounded-bl-[5px]" : ""} ${bubbleTone}`}
          role={role === "error" ? "alert" : undefined}
        >
          <span className="sr-only">{SPEAKER[role]}</span>
          {role === "assistant" ? <Markdown content={content} /> : content}
          {streaming && role === "assistant" && (
            <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-current align-baseline" aria-hidden="true" />
          )}
        </div>

        {sources && sources.length > 0 && !streaming && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5" aria-label="Sources used for this answer">
            <span className="text-[11px] font-semibold text-muted">Sources</span>
            {sources.map((source) => (
              <span
                className="inline-flex max-w-[220px] items-center gap-1 rounded-full border border-border bg-surface-subtle px-2 py-0.5 text-[11px] text-muted"
                key={source.fileName}
                title={`${source.fileName} (${source.chunkIndexes.length === 1 ? "section" : "sections"} ${source.chunkIndexes.map((i) => i + 1).join(", ")})`}
              >
                <Icon name="file" size={12} />
                <span className="truncate">{source.fileName}</span>
              </span>
            ))}
          </div>
        )}

        {canCopy && (
          <div className="mt-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
            <CopyButton text={content.trim()} label="Copy" ariaLabel="Copy answer" />
          </div>
        )}
      </div>
      {role === "user" && (
        <span className="grid size-[30px] shrink-0 place-items-center self-start rounded-[11px] border border-transparent bg-gradient-to-br from-blue to-accent text-white max-[700px]:size-[27px] max-[700px]:rounded-[10px]">
          <Icon name="user" size={16} />
        </span>
      )}
    </div>
  );
}

export function TypingIndicator({ label = "Thinking..." }: { label?: string }) {
  return (
    <div className="message-in flex w-full items-end gap-2" role="status" aria-live="polite">
      <span className="grid size-[30px] shrink-0 place-items-center rounded-[11px] border border-blue/15 bg-gradient-to-br from-surface-solid to-blue-soft text-blue max-[700px]:size-[27px] max-[700px]:rounded-[10px]">
        <Icon name="bot" size={16} />
      </span>
      <div className="inline-flex items-center gap-2.5 rounded-[17px] rounded-bl-[5px] border border-border bg-surface-solid px-[15px] py-3 text-[13px] text-muted shadow-sm max-[700px]:px-3 max-[700px]:py-2.5">
        <span>{label}</span>
        <span className="typing-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>
    </div>
  );
}
