"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

export type BackendTargetId = "local" | "production";

export type BackendTarget = {
  label: string;
  apiUrl: string;
};

type BackendTargetContextValue = {
  targetId: BackendTargetId;
  setTargetId: Dispatch<SetStateAction<BackendTargetId>>;
  target: BackendTarget;
};

const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL || "";

function isLocalUrl(url: string) {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(url);
}

const localApiUrl =
  process.env.NEXT_PUBLIC_LOCAL_API_URL ||
  (isLocalUrl(configuredApiUrl) ? configuredApiUrl : "http://127.0.0.1:8000");

const productionApiUrl =
  process.env.NEXT_PUBLIC_PRODUCTION_API_URL ||
  (!isLocalUrl(configuredApiUrl) && configuredApiUrl) ||
  "https://llm-1st.onrender.com";

export const BACKEND_TARGETS: Record<BackendTargetId, BackendTarget> = {
  local: { label: "Local · Ollama", apiUrl: localApiUrl },
  production: { label: "Production · Gemini", apiUrl: productionApiUrl },
};

const defaultTargetId: BackendTargetId =
  configuredApiUrl && !isLocalUrl(configuredApiUrl)
    ? "production"
    : process.env.NODE_ENV === "production" && !configuredApiUrl
      ? "production"
      : "local";

const BackendTargetContext =
  createContext<BackendTargetContextValue | null>(null);

export function BackendTargetProvider({ children }: { children: ReactNode }) {
  const [targetId, setTargetId] = useState<BackendTargetId>(defaultTargetId);
  const value = useMemo(
    () => ({ targetId, setTargetId, target: BACKEND_TARGETS[targetId] }),
    [targetId],
  );

  return (
    <BackendTargetContext.Provider value={value}>
      {children}
    </BackendTargetContext.Provider>
  );
}

export function useBackendTarget() {
  const context = useContext(BackendTargetContext);
  if (!context) {
    throw new Error("useBackendTarget must be used within BackendTargetProvider.");
  }
  return context;
}
