"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import {
  BACKEND_TARGETS,
  useBackendTarget,
  type BackendTargetId,
} from "./backend-target";

type RuntimeInfo = {
  provider: string;
  model: string;
};

type RuntimeState = {
  apiUrl: string;
  info: RuntimeInfo | null;
};

type BackendSelectorProps = {
  disabled?: boolean;
  onTargetChange?: (targetId: BackendTargetId) => void;
};

function isRuntimeInfo(value: unknown): value is RuntimeInfo {
  return (
    typeof value === "object" &&
    value !== null &&
    "provider" in value &&
    typeof value.provider === "string" &&
    "model" in value &&
    typeof value.model === "string"
  );
}

function formatProvider(provider: string) {
  return provider.charAt(0).toUpperCase() + provider.slice(1);
}

export default function BackendSelector({
  disabled = false,
  onTargetChange,
}: BackendSelectorProps) {
  const { targetId, setTargetId, target } = useBackendTarget();
  const [runtimeState, setRuntimeState] = useState<RuntimeState | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    fetch(`${target.apiUrl}/runtime`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const info: unknown = await response.json();
        if (!isRuntimeInfo(info)) {
          throw new Error("Invalid runtime information");
        }
        setRuntimeState({ apiUrl: target.apiUrl, info });
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }
        setRuntimeState({ apiUrl: target.apiUrl, info: null });
      });

    return () => controller.abort();
  }, [target.apiUrl]);

  const currentState =
    runtimeState?.apiUrl === target.apiUrl ? runtimeState : null;
  const status = currentState
    ? currentState.info
      ? `${formatProvider(currentState.info.provider)} · ${currentState.info.model}`
      : "Backend unavailable"
    : "Checking provider...";

  function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    const nextTargetId = event.target.value as BackendTargetId;
    onTargetChange?.(nextTargetId);
    setTargetId(nextTargetId);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor="backend-target">
        Backend environment
      </label>
      <select
        id="backend-target"
        value={targetId}
        onChange={handleChange}
        disabled={disabled}
        className="rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 outline-none transition-colors focus:border-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <option value="local">{BACKEND_TARGETS.local.label}</option>
        <option value="production">{BACKEND_TARGETS.production.label}</option>
      </select>
      <span
        className="inline-flex max-w-56 items-center gap-2 truncate rounded-full border border-zinc-700 bg-zinc-800/70 px-2.5 py-1 text-[11px] text-zinc-300"
        aria-live="polite"
      >
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            currentState?.info ? "bg-emerald-400" : "bg-zinc-500"
          }`}
        />
        <span className="truncate">{status}</span>
      </span>
    </div>
  );
}
