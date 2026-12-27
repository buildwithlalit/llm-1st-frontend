"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import BackendSelector from "./components/backend-selector";
import { useBackendTarget } from "./components/backend-target";

type ToolLog = {
  tool: string;
  args: Record<string, unknown>;
};

type Message = {
  role: "user" | "assistant";
  content: string;
  tools_used?: ToolLog[];
};

export default function Home() {
  const { target } = useBackendTarget();
  const API_URL = target.apiUrl;
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);

  type ThreadSummary = {
    thread_id: string;
    title?: string;
    updated_at?: string;
  };

  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [threadId, setThreadId] = useState<string>("default");

  const loadThreads = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch(`${API_URL}/threads`, { signal });
      if (res.ok) setThreads(await res.json());
    } catch {}
  }, [API_URL]);

  async function openThread(id: string) {
    setThreadId(id);
    try {
      const res = await fetch(`${API_URL}/threads/${encodeURIComponent(id)}`);
      if (res.ok) setMessages(await res.json());
    } catch {}
  }

  function handleNewChat() {
    const newId = crypto.randomUUID();
    setThreadId(newId);
    setMessages([]);
  }

  async function handleDeleteThread(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    await fetch(`${API_URL}/threads/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (id === threadId) {
      handleNewChat();
    }
    loadThreads();
  }

  useEffect(() => {
    const controller = new AbortController();
    setThreadId("default");
    setMessages([]);
    setThreads([]);
    void loadThreads(controller.signal);
    fetch(`${API_URL}/history`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => setMessages(data))
      .catch(() => {});
    return () => controller.abort();
  }, [API_URL, loadThreads]);

async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
  const file = e.target.files?.[0];
  if (!file) return;

  setUploading(true);
  const formData = new FormData();
  formData.append("file", file);

  try {
    const res = await fetch(`${API_URL}/ingest`, {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Upload failed");

    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        content: `Indexed **${data.filename}** (${data.chunks_indexed} chunks). You can now ask questions about it!`,
      },
    ]);
  } catch (err) {
    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        content: `Upload error: ${err instanceof Error ? err.message : "Unknown error"}`,
      },
    ]);
  } finally {
    setUploading(false);
    e.target.value = "";
  }
}

async function handleClear() {
  await fetch(`${API_URL}/clear`, { method: "POST" });
  setMessages([]);
}

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    setMessages((prev) => [
      ...prev,
      { role: "user", content: text },
      { role: "assistant", content: "", tools_used: [] },
    ]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/chat/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, thread_id: threadId }),
      });

      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const event of events) {
          if (!event.startsWith("data: ")) continue;
          const data = JSON.parse(event.slice(6));

          setMessages((prev) => {
            const updated = [...prev];
            const last = { ...updated[updated.length - 1] };

            if (data.type === "tool") {
              last.tools_used = [
                ...(last.tools_used || []),
                { tool: data.tool, args: data.args },
              ];
            } else if (data.type === "token") {
              last.content += data.content;
            }

            updated[updated.length - 1] = last;
            return updated;
          });
        }
      }
    } catch (err) {
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: "assistant",
          content: `Could not reach backend: ${err instanceof Error ? err.message : "Unknown error"}`,
        };
        return updated;
      });
    } finally {
      setLoading(false);
      loadThreads();
    }
  }

  function resetForTargetChange() {
    setThreadId("default");
    setMessages([]);
    setThreads([]);
  }

  if (!hasStarted) {
    return (
      <main className="h-dvh bg-zinc-950 text-zinc-100 flex items-center justify-center p-6">
        <section className="w-full max-w-2xl rounded-3xl border border-zinc-800 bg-zinc-900/80 px-8 py-12 text-center shadow-2xl sm:px-14 sm:py-16">
          <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-zinc-700 bg-zinc-800/70 px-3 py-1.5 text-xs font-medium tracking-[0.2em] text-zinc-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            YOUR AI WORKSPACE
          </p>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">
            Come on, chat.
          </h1>
          <p className="mx-auto mt-5 max-w-md text-sm leading-6 text-zinc-400 sm:text-base">
            Ask a question, explore your documents, and let&apos;s figure it out
            together.
          </p>
          <div className="mt-7 flex justify-center">
            <BackendSelector />
          </div>
          <button
            type="button"
            onClick={() => setHasStarted(true)}
            className="mt-7 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
          >
            Let&apos;s go
            <span aria-hidden="true">&rarr;</span>
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="h-dvh min-h-0 overflow-hidden bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 sm:p-6">
      {/* Outer horizontal wrapper holding BOTH sidebar and chat box */}
      <div className="w-full max-w-5xl h-full min-h-0 flex flex-row gap-4">
        {/* LEFT: Sidebar */}
        <aside className="w-60 shrink-0 min-h-0 border border-zinc-800 rounded-xl bg-zinc-900 flex flex-col overflow-hidden">
          <div className="p-3 border-b border-zinc-800">
            <button
              type="button"
              onClick={handleNewChat}
              className="w-full text-xs font-medium py-2 rounded-md bg-blue-600 hover:bg-blue-500 text-white"
            >
              + New Chat
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {threads.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-6">
                No saved chats yet
              </p>
            ) : (
              threads.map((t) => (
                <div
                  key={t.thread_id}
                  onClick={() => openThread(t.thread_id)}
                  className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer ${
                    t.thread_id === threadId
                      ? "bg-zinc-800 text-zinc-100"
                      : "text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200"
                  }`}
                >
                  <span className="truncate">
                    {t.title || "Untitled chat"}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteThread(t.thread_id, e)}
                    className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 px-1"
                    title="Delete chat"
                  >
                    ×
                  </button>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* RIGHT: Chat box */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col border border-zinc-800 rounded-xl bg-zinc-900 overflow-hidden shadow-lg">
          {/* Header */}
          <header className="shrink-0 px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-3">
            <div>
              <h1 className="font-semibold text-base">Agent Chat</h1>
              <p className="text-xs text-zinc-400">
                Switch between your local and production backend
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <BackendSelector
                disabled={loading || uploading}
                onTargetChange={resetForTargetChange}
              />
              <label className="text-xs px-2.5 py-1 rounded-md border border-zinc-700 hover:bg-zinc-800 text-zinc-300 cursor-pointer">
                {uploading ? "Indexing..." : "Upload Doc"}
                <input
                  type="file"
                  accept=".txt,.md,.pdf"
                  onChange={handleUpload}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
              <Link
                href="/documents"
                className="text-xs px-2.5 py-1 rounded-md border border-zinc-700 hover:bg-zinc-800 text-zinc-300"
              >
                Manage Docs
              </Link>
              <button
                type="button"
                onClick={() => handleClear()}
                className="text-xs px-2.5 py-1 rounded-md border border-zinc-700 hover:bg-zinc-800 text-zinc-300"
              >
                Clear UI
              </button>
            </div>
          </header>

          {/* Messages */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">
            {messages.length === 0 && (
              <p className="text-sm text-zinc-500 text-center mt-12">
                Try asking: &ldquo;Check my test database and users collection
                in MongoDB&rdquo;
              </p>
            )}

            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                {/* Tool call pills */}
                {msg.tools_used && msg.tools_used.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-1.5">
                    {msg.tools_used.map((t, idx) => (
                      <span
                        key={idx}
                        className="text-[11px] font-mono bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded-full"
                      >
                        {t.tool}({JSON.stringify(t.args)})
                      </span>
                    ))}
                  </div>
                )}

                <div
                  className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "bg-blue-600 text-white"
                      : "bg-zinc-800 text-zinc-100 border border-zinc-700"
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}

            {loading && !messages[messages.length - 1]?.content && (
              <div
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-sm text-zinc-300"
                role="status"
                aria-label="Assistant is thinking"
              >
                <span>Thinking</span>
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="thinking-dot h-1.5 w-1.5 rounded-full bg-blue-400" />
                  <span className="thinking-dot h-1.5 w-1.5 rounded-full bg-blue-400" />
                  <span className="thinking-dot h-1.5 w-1.5 rounded-full bg-blue-400" />
                </span>
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={sendMessage}
            className="shrink-0 p-3 border-t border-zinc-800 flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask your local agent..."
              className="flex-1 rounded-lg bg-zinc-950 border border-zinc-700 px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-medium"
            >
              Send
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}