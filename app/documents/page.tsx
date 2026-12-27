"use client";

import { useCallback, useState, useEffect } from "react";
import Link from "next/link";
import BackendSelector from "../components/backend-selector";
import { useBackendTarget } from "../components/backend-target";

type IndexedDoc = {
  source: string;
  chunks: number;
};

export default function DocumentsPage() {
  const { target } = useBackendTarget();
  const API_URL = target.apiUrl;
  const [docs, setDocs] = useState<IndexedDoc[]>([]);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState("");

  const loadDocs = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/documents`);
      if (res.ok) setDocs(await res.json());
    } catch {
      setStatus("Could not reach FastAPI backend.");
    }
  }, [API_URL]);

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/documents`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (active) setDocs(data);
      })
      .catch(() => {
        if (active) setStatus("Could not reach FastAPI backend.");
      });

    return () => {
      active = false;
    };
  }, [API_URL]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setStatus("");
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch(`${API_URL}/ingest`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Upload failed");

      setStatus(`Indexed ${data.filename} (${data.chunks_indexed} chunks).`);
      loadDocs();
    } catch (err) {
      setStatus(
        `Error: ${err instanceof Error ? err.message : "Unknown error"}`
      );
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleDelete(source: string) {
    try {
      const res = await fetch(
        `${API_URL}/documents/${encodeURIComponent(source)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setStatus(`Deleted ${source}.`);
        loadDocs();
      }
    } catch {
      setStatus(`Failed to delete ${source}.`);
    }
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center p-4 sm:p-6">
      <div className="w-full max-w-2xl border border-zinc-800 rounded-xl bg-zinc-900 overflow-hidden shadow-lg">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3">
          <div>
            <h1 className="font-semibold text-base">Indexed Documents</h1>
            <p className="text-xs text-zinc-400">
              rag_db.documents · .txt, .md, .pdf
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <BackendSelector disabled={uploading} />
            <label className="text-xs px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white cursor-pointer font-medium">
              {uploading ? "Indexing..." : "+ Upload Doc"}
              <input
                type="file"
                accept=".txt,.md,.pdf"
                onChange={handleUpload}
                disabled={uploading}
                className="hidden"
              />
            </label>
            <Link
              href="/"
              className="text-xs px-2.5 py-1.5 rounded-md border border-zinc-700 hover:bg-zinc-800 text-zinc-300"
            >
              Back to Chat
            </Link>
          </div>
        </header>

        {/* Status banner */}
        {status && (
          <div className="px-4 py-2 text-xs bg-zinc-800/80 border-b border-zinc-800 text-emerald-300">
            {status}
          </div>
        )}

        {/* Document List */}
        <div className="p-4">
          {docs.length === 0 ? (
            <p className="text-sm text-zinc-500 text-center py-10">
              No documents indexed yet. Click <strong>+ Upload Doc</strong> to add one.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-800 border border-zinc-800 rounded-lg overflow-hidden">
              {docs.map((doc) => (
                <li
                  key={doc.source}
                  className="px-4 py-3 flex items-center justify-between bg-zinc-950/40"
                >
                  <div>
                    <p className="text-sm font-medium text-zinc-100">
                      {doc.source}
                    </p>
                    <p className="text-xs text-zinc-400">
                      {doc.chunks} chunk{doc.chunks === 1 ? "" : "s"} in MongoDB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(doc.source)}
                    className="text-xs px-2.5 py-1 rounded-md border border-red-900/60 text-red-400 hover:bg-red-950/50"
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  );
}