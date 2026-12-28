import { stripTrailingSlashes } from "@in-and-out/domain";
import { createSignal, onCleanup, onMount } from "solid-js";
import { isServer } from "solid-js/web";
import type { AiChatMessage } from "./AiModeOverlay";
import { consumeAiOAuthResumeForApp } from "./aiOAuthResume";

const MAX_TIMEOUT_MS = 2_147_483_000;
const RECHECK_BUFFER_MS = 1_000;

interface AiStatusResponse {
  enabled?: boolean;
  reason?: string;
  disabledUntil?: string;
}

function buildStatusUrl(resolvedApiBaseUrl: string): string {
  const apiBase = stripTrailingSlashes(resolvedApiBaseUrl.trim());
  return apiBase ? `${apiBase}/api/ai/status` : "/api/ai/status";
}

function computeRecheckDelayMs(disabledUntilIso?: string): number | null {
  if (!disabledUntilIso) return null;
  const targetMs = Date.parse(disabledUntilIso);
  if (!Number.isFinite(targetMs)) return null;
  return Math.min(
    MAX_TIMEOUT_MS,
    Math.max(RECHECK_BUFFER_MS, targetMs - Date.now() + RECHECK_BUFFER_MS),
  );
}

async function fetchAiModeStatus(statusUrl: string): Promise<AiStatusResponse | null> {
  try {
    const res = await fetch(statusUrl, { credentials: "include", cache: "no-store" });
    return res.ok ? ((await res.json()) as AiStatusResponse | null) : null;
  } catch {
    return null;
  }
}

function createStatusRecheckScheduler(onRecheck: () => void) {
  let timer: number | undefined;
  let disposed = false;

  const clear = () => {
    if (typeof window !== "undefined" && timer !== undefined) {
      window.clearTimeout(timer);
      timer = undefined;
    }
  };

  return {
    isDisposed: () => disposed,
    clear,
    dispose: () => {
      disposed = true;
      clear();
    },
    schedule: (disabledUntilIso?: string) => {
      clear();
      const delayMs = computeRecheckDelayMs(disabledUntilIso);
      if (isServer || typeof window === "undefined" || disposed || delayMs === null) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        onRecheck();
      }, delayMs);
    },
  };
}

export function useAiModeState(resolvedApiBaseUrl: string) {
  const [aiAvailable, setAiAvailable] = createSignal(false);
  const [aiOpen, setAiOpen] = createSignal(false);
  const [aiMounted, setAiMounted] = createSignal(false);
  const [aiMessages, setAiMessages] = createSignal<AiChatMessage[]>([]);

  const statusUrl = buildStatusUrl(resolvedApiBaseUrl);
  const scheduler = createStatusRecheckScheduler(() => {
    void refreshStatus(false);
  });

  const handleQuotaExceeded = (disabledUntilIso?: string) => {
    setAiAvailable(false);
    setAiOpen(false);
    setAiMounted(false);
    scheduler.schedule(disabledUntilIso);
  };

  const refreshStatus = async (openIfResumed: boolean) => {
    const payload = await fetchAiModeStatus(statusUrl);
    if (scheduler.isDisposed()) return;
    if (payload?.enabled) {
      scheduler.clear();
      setAiAvailable(true);
      if (openIfResumed) {
        setAiMounted(true);
        setAiOpen(true);
      }
      return;
    }
    handleQuotaExceeded(payload?.disabledUntil);
  };

  const toggleAiMode = () => {
    if (!aiAvailable()) return;
    if (aiOpen()) {
      setAiOpen(false);
      return;
    }
    setAiMounted(true);
    setAiOpen(true);
  };

  if (!isServer) {
    onMount(() => {
      const resumed = consumeAiOAuthResumeForApp();
      if (resumed && resumed.messages.length > 0) setAiMessages(resumed.messages);
      void refreshStatus(Boolean(resumed));
      onCleanup(() => scheduler.dispose());
    });
  }

  return {
    aiAvailable,
    aiOpen,
    setAiOpen,
    aiMounted,
    setAiMounted,
    aiMessages,
    setAiMessages,
    toggleAiMode,
    handleQuotaExceeded,
  };
}
