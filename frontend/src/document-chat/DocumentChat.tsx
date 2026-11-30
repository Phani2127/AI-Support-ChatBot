import { useEffect, useRef, useState } from "react";
import * as api from "./api";
import HistoryPanel from "./HistoryPanel";
import UploadZone from "./UploadZone";
import type { ConversationSummary, Message, UploadedDocument } from "./types";
import Icon from "../Icon";
import { MessageBubble, TypingIndicator } from "../MessageBubble";
import { ChatShell, HeaderButton } from "../chat/ChatShell";
import Composer from "../chat/Composer";
import MessageList from "../chat/MessageList";

const STORAGE_KEY = "documentChat.conversationId";

const GREETING: Message = {
  role: "assistant",
  content: `Upload one or more documents (${api.ACCEPTED_LABEL}), then ask questions about them.`
};

function readSavedConversationId(): number | null {
  try {
    const id = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

function saveConversationId(id: number | null) {
  try {
    if (id === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, String(id));
  } catch { /* ignore */ }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

// Upload documents and chat with them. Talks to /api/document-chat/*.
export default function DocumentChat() {
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [documents, setDocuments] = useState<UploadedDocument[]>([]);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<UploadedDocument | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [history, setHistory] = useState<ConversationSummary[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([GREETING]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const cancelDeleteButtonRef = useRef<HTMLButtonElement>(null);
  const streamAbortRef = useRef<AbortController | null>(null); // in-flight answer stream
  const epochRef = useRef(0); // bumps when the chat is switched/reset to drop stale responses
  const convRef = useRef<number | null>(null); // synchronous copy of conversationId for batch uploads
  const stoppedRef = useRef(false); // the user pressed Stop (not an error)

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) return;

    if (pendingDelete && !dialog.open) {
      dialog.showModal();
      cancelDeleteButtonRef.current?.focus();
    } else if (!pendingDelete && dialog.open) {
      dialog.close();
    }
  }, [pendingDelete]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 2500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  // Restore the previous conversation (documents + history) after a refresh
  useEffect(() => {
    const saved = readSavedConversationId();
    if (saved !== null) void openConversation(saved, true);
    void refreshHistory();
  }, []);

  function push(m: Message) {
    setMessages((prev) => [...prev, m]);
  }

  // While any document is still processing, poll its status and announce the result
  const documentsRef = useRef<UploadedDocument[]>([]);
  documentsRef.current = documents;
  const hasProcessing = documents.some((d) => d.status === "processing");

  useEffect(() => {
    if (conversationId === null || !hasProcessing) return;
    const epoch = epochRef.current;

    const timer = setInterval(async () => {
      try {
        const latest = await api.listDocuments(conversationId);
        if (!latest || epoch !== epochRef.current) return;

        const previous = documentsRef.current;
        for (const doc of latest) {
          const before = previous.find((d) => d.id === doc.id);
          if (before?.status !== "processing" || doc.status === "processing") continue;
          push(
            doc.status === "completed"
              ? { role: "assistant", content: `"${doc.file_name}" is ready. Ask me anything about it.` }
              : { role: "error", content: `"${doc.file_name}" could not be processed. Please delete it and try again.` }
          );
        }
        // Keep local state authoritative, but don't resurrect documents deleted meanwhile
        setDocuments((cur) =>
          cur.map((d) => latest.find((l) => l.id === d.id) ?? d)
        );
      } catch { /* try again on the next tick */ }
    }, 2000);

    return () => clearInterval(timer);
  }, [conversationId, hasProcessing]);

  function selectConversation(id: number | null) {
    convRef.current = id;
    setConversationId(id);
    saveConversationId(id);
  }

  async function refreshHistory() {
    try {
      setHistory(await api.listConversations());
    } catch { /* ignore */ }
  }

  // Load a past conversation's documents and messages so the chat continues
  async function openConversation(id: number, silent = false) {
    streamAbortRef.current?.abort();
    epochRef.current += 1;
    const epoch = epochRef.current;
    try {
      const data = await api.loadConversation(id);
      if (!data) {
        saveConversationId(null);
        if (!silent) push({ role: "error", content: "Could not open that conversation." });
        return;
      }
      if (epoch !== epochRef.current) return;

      selectConversation(id);
      setDocuments(data.documents);
      const past: Message[] = data.messages.map((m) => ({
        role: m.role === "user" ? "user" : "assistant",
        content: m.content
      }));
      setMessages(
        past.length > 0
          ? past
          : [{ role: "assistant", content: "Conversation reopened. Ask me anything about these documents." }]
      );
      setInput("");
      setLoading(false);
      setShowHistory(false);
    } catch (error) {
      if (!silent) push({ role: "error", content: errorText(error) });
    }
  }

  async function handleFiles(files: File[]) {
    if (files.length === 0 || uploading) return;
    setUploading(true);
    try {
      for (const file of files) {
        if (!(await uploadOne(file))) break;
      }
    } finally {
      setUploading(false);
    }
  }

  // Returns true on success so a batch can stop at the first failure
  async function uploadOne(file: File): Promise<boolean> {
    try {
      // Create the conversation on first upload
      let id = convRef.current;
      if (id === null) {
        id = await api.createConversation(file.name);
        selectConversation(id);
      }

      const document = await api.uploadDocument(id, file);
      setDocuments((prev) => [...prev, document]);
      void refreshHistory();
      push({
        role: "assistant",
        content: `"${document.file_name}" uploaded. Processing it now... I'll let you know when it's ready.`
      });
      return true;
    } catch (error) {
      push({ role: "error", content: errorText(error) });
      return false;
    }
  }

  async function submit() {
    const question = input.trim();
    if (!question || conversationId === null || loading) return;
    const epoch = epochRef.current;

    push({ role: "user", content: question });
    setInput("");
    setLoading(true);

    // Empty assistant bubble that fills up as tokens arrive
    push({ role: "assistant", content: "" });
    stoppedRef.current = false;
    const controller = new AbortController();
    streamAbortRef.current = controller;

    try {
      await api.streamMessage(
        conversationId,
        question,
        (token) => {
          if (epoch !== epochRef.current) return;
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (!last || last.role !== "assistant") return prev;
            return [...prev.slice(0, -1), { ...last, content: last.content + token }];
          });
        },
        controller.signal,
        (sources) => {
          if (epoch !== epochRef.current) return;
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (!last || last.role !== "assistant") return prev;
            return [...prev.slice(0, -1), { ...last, sources }];
          });
        }
      );
    } catch (error) {
      if (epoch !== epochRef.current) return;
      // Keep any partial answer; just drop the bubble if nothing arrived
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        return last?.role === "assistant" && last.content === "" ? prev.slice(0, -1) : prev;
      });
      if (!stoppedRef.current) push({ role: "error", content: errorText(error) });
    } finally {
      if (streamAbortRef.current === controller) streamAbortRef.current = null;
      if (epoch === epochRef.current) setLoading(false);
    }
  }

  function stop() {
    stoppedRef.current = true;
    streamAbortRef.current?.abort();
  }

  function newChat() {
    streamAbortRef.current?.abort();
    epochRef.current += 1;
    selectConversation(null);
    setDocuments([]);
    setMessages([GREETING]);
    setInput("");
    setLoading(false);
  }

  function handleDelete(documentId: number) {
    if (conversationId === null || deletingId !== null || pendingDelete !== null) return;
    const document = documents.find((item) => item.id === documentId);
    if (!document) return;
    setDeleteError(null);
    setPendingDelete(document);
  }

  async function confirmDelete() {
    if (conversationId === null || pendingDelete === null || deletingId !== null) return;
    const document = pendingDelete;
    setDeletingId(document.id);
    setDeleteError(null);
    try {
      const conversationDeleted = await api.deleteDocument(conversationId, document.id);
      if (conversationDeleted) {
        streamAbortRef.current?.abort();
        epochRef.current += 1;
        streamAbortRef.current = null;
        selectConversation(null);
        setDocuments([]);
        setInput("");
        setLoading(false);
        setMessages([GREETING]);
        setToast(`"${document.file_name}" was deleted. Its conversation and message history were also removed because no documents remained.`);
      } else {
        setDocuments((prev) => prev.filter((item) => item.id !== document.id));
        setToast(`"${document.file_name}" was deleted successfully.`);
      }
      setPendingDelete(null);
      await refreshHistory();
    } catch (error) {
      setDeleteError(errorText(error));
    } finally {
      setDeletingId(null);
    }
  }

  const last = messages[messages.length - 1];
  const streaming = loading && last?.role === "assistant" && last.content !== "";

  return (
    <ChatShell
      icon="file"
      title="Document assistant"
      subtitle="Upload files and get answers grounded in their contents"
      actions={
        <>
          <HeaderButton
            icon="history"
            label="History"
            active={showHistory}
            expanded={showHistory}
            onClick={() => { void refreshHistory(); setShowHistory((s) => !s); }}
          />
          <HeaderButton icon="plus" label="New chat" onClick={newChat} />
        </>
      }
    >
      {showHistory && (
        <HistoryPanel
          conversations={history}
          activeId={conversationId}
          onOpen={(id) => void openConversation(id)}
        />
      )}

      <UploadZone
        documents={documents}
        uploading={uploading}
        deletingId={deletingId}
        onFiles={(files) => void handleFiles(files)}
        onDelete={(id) => void handleDelete(id)}
      />

      <MessageList messages={messages} busy={loading}>
        {messages.map((m, i) =>
          m.content === "" ? null : (
            <MessageBubble
              key={i}
              role={m.role}
              content={m.content}
              sources={m.sources}
              streaming={streaming && i === messages.length - 1}
            />
          )
        )}
        {uploading && <TypingIndicator label="Uploading document..." />}
        {/* Shown until the first token arrives */}
        {loading && last?.content === "" && <TypingIndicator />}
      </MessageList>

      <Composer
        value={input}
        onChange={setInput}
        onSubmit={() => void submit()}
        onStop={stop}
        loading={loading}
        disabled={conversationId === null}
        placeholder={conversationId !== null ? "Ask about your documents..." : "Upload a document first"}
        label="Ask about your documents"
      />

      {pendingDelete && (
        <dialog
          ref={deleteDialogRef}
          className="fixed inset-0 m-auto w-[min(440px,calc(100%-2rem))] max-w-full rounded-2xl border border-border bg-surface-solid p-0 text-text shadow-2xl backdrop:bg-slate-950/60"
          aria-labelledby="delete-document-title"
          aria-describedby="delete-document-description"
          onCancel={(event) => {
            event.preventDefault();
            if (deletingId === null) {
              setDeleteError(null);
              setPendingDelete(null);
            }
          }}
        >
          <div className="p-6 max-[700px]:p-5">
            <div className="mb-4 grid size-11 place-items-center rounded-xl bg-red-soft text-red">
              <Icon name="trash" size={20} />
            </div>
            <h2 id="delete-document-title" className="m-0 text-lg font-bold tracking-tight">
              Delete document?
            </h2>
            <p id="delete-document-description" className="mt-2 mb-0 break-words text-sm leading-6 text-muted">
              Are you sure you want to delete <strong className="font-semibold text-text">{pendingDelete.file_name}</strong>? If it is the last document, this will also delete the conversation and its message history.
            </p>
            {deleteError && (
              <p className="mt-4 rounded-xl border border-red/25 bg-red-soft px-3 py-2 text-sm text-red" role="alert">
                Could not delete the document: {deleteError}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                ref={cancelDeleteButtonRef}
                type="button"
                className="min-h-10 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-text transition hover:bg-blue-soft disabled:cursor-not-allowed disabled:opacity-60"
                disabled={deletingId !== null}
                onClick={() => {
                  setDeleteError(null);
                  setPendingDelete(null);
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-red px-4 text-sm font-semibold text-white transition hover:bg-red/90 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={deletingId !== null}
                onClick={() => void confirmDelete()}
              >
                {deletingId !== null && <span className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" />}
                {deletingId !== null ? "Deleting..." : "Delete document"}
              </button>
            </div>
          </div>
        </dialog>
      )}

      {toast && (
        <div
          className="fixed left-1/2 top-3 z-[70] flex w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 items-start gap-3 rounded-2xl border border-green/25 bg-surface-solid/95 px-4 py-3.5 text-text shadow-[0_12px_36px_color-mix(in_srgb,var(--text)_14%,transparent)] backdrop-blur-xl max-[700px]:px-3.5 max-[700px]:py-3"
          role="status"
          aria-live="polite"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-green-soft text-green">
            <Icon name="check" size={17} />
          </span>
          <div className="min-w-0 pt-0.5">
            <p className="m-0 text-[13px] font-bold text-text">Deletion complete</p>
            <p className="mt-0.5 mb-0 break-words text-xs leading-5 text-muted">{toast}</p>
          </div>
        </div>
      )}
    </ChatShell>
  );
}
