import { DragEvent, useRef, useState } from "react";
import { ACCEPTED_FILES, ACCEPTED_LABEL } from "./api";
import type { DocumentStatus, UploadedDocument } from "./types";
import Icon, { type IconName } from "../Icon";

const STATUS_ICON: Record<DocumentStatus, IconName> = {
  processing: "clock",
  completed: "check",
  failed: "alert"
};
const STATUS_LABEL: Record<DocumentStatus, string> = {
  processing: "Processing...",
  completed: "Ready",
  failed: "Failed"
};

type Props = {
  documents: UploadedDocument[];
  uploading: boolean;
  deletingId: number | null;
  onFiles: (files: File[]) => void;
  onDelete: (documentId: number) => void;
};

// Drag-and-drop / click-to-upload area plus the list of attached documents.
export default function UploadZone({ documents, uploading, deletingId, onFiles, onDelete }: Props) {
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function pick(files: File[]) {
    onFiles(files);
    if (fileRef.current) fileRef.current.value = "";
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    pick(Array.from(e.dataTransfer.files));
  }

  return (
    <div
      className="mx-5 mt-3.5 shrink-0 max-[700px]:mx-3 max-[700px]:mt-[11px]"
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <label className={`group flex min-h-[76px] cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-blue/40 bg-gradient-to-r from-blue-soft via-surface-subtle to-accent-soft px-[15px] py-3 text-muted transition hover:border-blue hover:shadow-[0_0_0_3px_color-mix(in_srgb,var(--blue)_9%,transparent)] max-[700px]:min-h-[68px] max-[700px]:gap-2 max-[700px]:p-[9px] ${dragging ? "border-blue shadow-[0_0_0_3px_color-mix(in_srgb,var(--blue)_9%,transparent)]" : ""}`}>
        <input
          ref={fileRef}
          type="file"
          multiple
          className="sr-only-input"
          accept={ACCEPTED_FILES}
          disabled={uploading}
          onChange={(e) => pick(Array.from(e.target.files ?? []))}
        />
        <span className="grid size-10 shrink-0 place-items-center rounded-[13px] bg-surface-solid text-blue max-[700px]:size-[34px]"><Icon name="upload" size={21} /></span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <strong className="text-[13px] font-semibold text-text max-[700px]:text-xs">{uploading ? "Uploading your documents..." : "Add documents to your conversation"}</strong>
          <span className="overflow-hidden text-[11px] text-ellipsis whitespace-nowrap max-[700px]:text-[10px]">{uploading ? "Your files will be searchable when processing finishes" : `Drop files here or click to browse · ${ACCEPTED_LABEL}`}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-blue/25 bg-surface-solid px-3 py-2 text-xs font-semibold text-blue-strong transition group-hover:border-accent/40 group-hover:text-accent max-[700px]:p-[7px] max-[700px]:text-[0px]">
          <Icon name="plus" size={16} />
          Browse files
        </span>
      </label>

      {documents.length > 0 && (
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0 pt-2" aria-label="Attached documents">
          {documents.map((document) => (
            <li
              key={document.id}
              className={`inline-flex max-w-[260px] items-center gap-1.5 overflow-hidden rounded-full border px-2 py-1 text-[11px] max-[700px]:max-w-full ${document.status === "processing" ? "border-amber/25 bg-amber-soft text-amber" : document.status === "completed" ? "border-green/25 bg-green-soft text-green" : "border-red/25 bg-red-soft text-red"}`}
              title={`${document.file_name} — ${STATUS_LABEL[document.status]}`}
            >
              <span className="inline-flex shrink-0"><Icon name={STATUS_ICON[document.status]} size={14} /></span>
              <span className="overflow-hidden text-ellipsis whitespace-nowrap">{document.file_name}</span>
              <span className="sr-only">{STATUS_LABEL[document.status]}</span>
              <button
                type="button"
                className="grid size-8 shrink-0 place-items-center rounded-full text-inherit transition hover:bg-surface-solid hover:text-red disabled:cursor-not-allowed disabled:opacity-55"
                aria-label={`Delete ${document.file_name}`}
                title={`Delete ${document.file_name}`}
                disabled={deletingId !== null}
                onClick={() => onDelete(document.id)}
              >
                {deletingId === document.id ? <span className="size-2.5 animate-spin rounded-full border-[1.5px] border-current border-r-transparent" /> : <Icon name="trash" size={13} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
