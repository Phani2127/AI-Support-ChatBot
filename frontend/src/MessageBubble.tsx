import { Fragment, type ReactNode } from "react";
import Icon from "./Icon";

export type MessageRole = "user" | "assistant" | "error";

type MessageProps = {
  role: MessageRole;
  content: string;
};

function renderInline(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*|_[^_\n]+_)/g);

  return tokens.map((token, index) => {
    if (token.startsWith("**") && token.endsWith("**")) {
      return <strong key={index}>{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith("__") && token.endsWith("__")) {
      return <strong key={index}>{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith("`") && token.endsWith("`")) {
      return <code key={index}>{token.slice(1, -1)}</code>;
    }
    if (token.startsWith("*") && token.endsWith("*")) {
      return <em key={index}>{token.slice(1, -1)}</em>;
    }
    if (token.startsWith("_") && token.endsWith("_")) {
      return <em key={index}>{token.slice(1, -1)}</em>;
    }
    return token;
  });
}

function renderMarkdown(content: string): ReactNode[] {
  const blocks: ReactNode[] = [];
  let paragraph: string[] = [];
  let listItems: string[] = [];
  let listKind: "ul" | "ol" | null = null;

  function flushParagraph() {
    if (paragraph.length === 0) return;

    blocks.push(
      <p key={blocks.length}>
        {paragraph.map((line, index) => (
          <Fragment key={index}>
            {index > 0 && <br />}
            {renderInline(line)}
          </Fragment>
        ))}
      </p>
    );
    paragraph = [];
  }

  function flushList() {
    if (!listKind || listItems.length === 0) return;

    const items = listItems.map((item, index) => (
      <li key={index}>{renderInline(item)}</li>
    ));
    blocks.push(
      listKind === "ul"
        ? <ul key={blocks.length}>{items}</ul>
        : <ol key={blocks.length}>{items}</ol>
    );
    listItems = [];
    listKind = null;
  }

  for (const line of content.split(/\r?\n/)) {
    const unorderedItem = line.match(/^\s*[-*+]\s+(.+)$/);
    const orderedItem = line.match(/^\s*\d+[.)]\s+(.+)$/);
    const nextListKind = unorderedItem ? "ul" : orderedItem ? "ol" : null;

    if (nextListKind) {
      flushParagraph();
      if (listKind !== nextListKind) flushList();
      listKind = nextListKind;
      listItems.push((unorderedItem ?? orderedItem)?.[1] ?? "");
      continue;
    }

    flushList();
    if (!line.trim()) {
      flushParagraph();
      continue;
    }
    paragraph.push(line);
  }

  flushList();
  flushParagraph();
  return blocks;
}

export function MessageBubble({ role, content }: MessageProps) {
  const bubbleTone = role === "user"
    ? "border-transparent bg-gradient-to-br from-blue-strong via-blue-strong to-red text-white shadow-md"
    : role === "error"
      ? "border-red/25 bg-red-soft text-red"
      : "border-blue/15 bg-gradient-to-br from-surface-solid to-blue-soft/25 text-text";
  const avatarTone = role === "user"
    ? "border-transparent bg-gradient-to-br from-blue to-blue-strong text-white"
    : role === "error"
      ? "border-red/25 bg-red-soft text-red"
      : "border-blue/15 bg-gradient-to-br from-surface-solid to-blue-soft text-blue";

  return (
    <div className={`flex w-full items-end gap-2 ${role === "user" ? "justify-end" : ""}`}>
      {role !== "user" && (
        <span className={`grid size-[30px] shrink-0 place-items-center rounded-[11px] border ${avatarTone} max-[700px]:size-[27px] max-[700px]:rounded-[10px]`}>
          <Icon name={role === "error" ? "alert" : "bot"} size={16} />
        </span>
      )}
      <div className={`max-w-[min(78%,720px)] wrap-anywhere rounded-[17px] border px-[15px] py-3 text-sm leading-relaxed shadow-sm max-[700px]:max-w-[84%] max-[700px]:px-3 max-[700px]:py-2.5 max-[700px]:text-[13px] ${role === "user" ? "rounded-br-[5px]" : role === "assistant" ? "rounded-bl-[5px]" : ""} ${bubbleTone}`}>
        {role === "assistant"
          ? <div className="whitespace-normal [&_p]:m-0 [&_p]:whitespace-pre-wrap [&_p+p]:mt-[0.65em] [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-[1.4em] [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-[1.4em] [&_li]:pl-0.5 [&_li+li]:mt-1 [&_li::marker]:text-red [&_strong]:font-extrabold [&_strong]:text-blue-strong [&_code]:rounded [&_code]:bg-blue-soft [&_code]:px-1 [&_code]:text-[0.92em] [&_code]:text-blue">{renderMarkdown(content)}</div>
          : content}
      </div>
      {role === "user" && (
        <span className="grid size-[30px] shrink-0 place-items-center rounded-[11px] border border-transparent bg-gradient-to-br from-blue to-red text-white max-[700px]:size-[27px] max-[700px]:rounded-[10px]">
          <Icon name="user" size={16} />
        </span>
      )}
    </div>
  );
}

export function TypingIndicator({ label = "Thinking..." }: { label?: string }) {
  return (
    <div className="flex w-full items-end gap-2" role="status" aria-live="polite">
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
