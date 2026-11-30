import type { ConversationSummary } from "./types";
import Icon from "../Icon";

type Props = {
  conversations: ConversationSummary[];
  activeId: number | null;
  onOpen: (id: number) => void;
};

export default function HistoryPanel({ conversations, activeId, onOpen }: Props) {
  return (
    <div role="region" aria-label="Previous document conversations" className="mx-5 mt-3 max-h-[190px] shrink-0 overflow-y-auto rounded-[14px] border border-border bg-surface-solid max-[700px]:mx-3 max-[700px]:mt-2.5">
      {conversations.length === 0 && (
        <div className="flex items-center gap-2.5 p-[15px] text-xs text-muted">
          <Icon className="text-blue" name="history" size={18} />
          <span>No previous document conversations yet.</span>
        </div>
      )}
      {conversations.map((c) => (
        <button
          key={c.id}
          type="button"
          className={`grid w-full grid-cols-[27px_minmax(0,1fr)] items-center gap-2.5 border-0 border-b border-border bg-transparent min-h-11 px-[13px] py-2.5 text-left text-text transition last:border-b-0 hover:bg-blue-soft ${c.id === activeId ? "bg-blue-soft" : ""}`}
          aria-current={c.id === activeId ? "true" : undefined}
          onClick={() => onOpen(c.id)}
        >
          <span className="grid size-[27px] place-items-center rounded-[9px] bg-surface-subtle text-blue"><Icon name="file" size={16} /></span>
          <strong className="overflow-hidden text-xs font-semibold text-ellipsis whitespace-nowrap">{c.file_names.join(", ") || c.title}</strong>
        </button>
      ))}
    </div>
  );
}
