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

function createStatusRefreshAction(params: {
  statusUrl: string;
  scheduler: ReturnType<typeof createStatusRecheckScheduler>;
  isOpen: () => boolean;
  setAvailable: (v: boolean) => void;
  setOpen: (v: boolean) => void;
  setMounted: (v: boolean) => void;
  setQuotaLimitUntil: (v: string | null) => void;
  setQuotaModalOpen: (v: boolean) => void;
}) {
  return async (openIfResumed: boolean) => {
    const payload = await fetchAiModeStatus(params.statusUrl);
    if (params.scheduler.isDisposed()) return;
    if (payload?.enabled) {
      params.scheduler.clear();
      params.setQuotaLimitUntil(null);
      params.setQuotaModalOpen(false);
      params.setAvailable(true);
      if (openIfResumed) {
        params.setMounted(true);
        params.setOpen(true);
      }
      return;
    }
    params.setAvailable(false);
    params.setQuotaLimitUntil(payload?.disabledUntil ?? null);
    if (!params.isOpen()) params.setMounted(false);
    params.scheduler.schedule(payload?.disabledUntil);
  };
}

function registerAiModeMount(params: {
  setAiMessages: (messages: AiChatMessage[]) => void;
  refreshStatus: (openIfResumed: boolean) => Promise<void>;
  disposeScheduler: () => void;
}): void {
  if (isServer) return;
  onMount(() => {
    const resumed = consumeAiOAuthResumeForApp();
    if (resumed && resumed.messages.length > 0) params.setAiMessages(resumed.messages);
    void params.refreshStatus(Boolean(resumed));

    const handleVisibilityChange = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void params.refreshStatus(false);
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }

    onCleanup(() => {
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
      params.disposeScheduler();
    });
  });
}

function createAiModeActions(params: {
  isAvailable: () => boolean;
  isOpen: () => boolean;
  setAvailable: (v: boolean) => void;
  setOpen: (v: boolean) => void;
  setMounted: (v: boolean) => void;
  setQuotaLimitUntil: (v: string | null) => void;
  setQuotaModalOpen: (v: boolean) => void;
  scheduler: ReturnType<typeof createStatusRecheckScheduler>;
}) {
  return {
    handleQuotaExceeded: (disabledUntilIso?: string) => {
      params.setAvailable(false);
      params.setQuotaLimitUntil(disabledUntilIso ?? null);
      params.scheduler.schedule(disabledUntilIso);
      if (params.isOpen()) params.setQuotaModalOpen(true);
      else params.setMounted(false);
    },
    handleAiDisabled: () => {
      params.setAvailable(false);
      params.setQuotaLimitUntil(null);
      params.setQuotaModalOpen(false);
      params.scheduler.clear();
      if (!params.isOpen()) params.setMounted(false);
    },
    dismissQuotaModal: () => {
      params.setQuotaModalOpen(false);
      params.setOpen(false);
    },
    toggleAiMode: () => {
      if (!params.isAvailable()) return;
      if (params.isOpen()) {
        params.setOpen(false);
        return;
      }
      params.setMounted(true);
      params.setOpen(true);
    },
  };
}

export function useAiModeState(resolvedApiBaseUrl: string) {
  const [aiAvailable, setAiAvailable] = createSignal(false);
  const [aiOpen, setAiOpen] = createSignal(false);
  const [aiMounted, setAiMounted] = createSignal(false);
  const [aiMessages, setAiMessages] = createSignal<AiChatMessage[]>([]);
  const [quotaLimitUntil, setQuotaLimitUntil] = createSignal<string | null>(null);
  const [quotaModalOpen, setQuotaModalOpen] = createSignal(false);

  const scheduler = createStatusRecheckScheduler(() => void refreshStatus(false));
  const refreshStatus = createStatusRefreshAction({
    statusUrl: buildStatusUrl(resolvedApiBaseUrl),
    scheduler,
    isOpen: aiOpen,
    setAvailable: setAiAvailable,
    setOpen: setAiOpen,
    setMounted: setAiMounted,
    setQuotaLimitUntil,
    setQuotaModalOpen,
  });

  const actions = createAiModeActions({
    isAvailable: aiAvailable,
    isOpen: aiOpen,
    setAvailable: setAiAvailable,
    setOpen: setAiOpen,
    setMounted: setAiMounted,
    setQuotaLimitUntil,
    setQuotaModalOpen,
    scheduler,
  });

  registerAiModeMount({
    setAiMessages,
    refreshStatus,
    disposeScheduler: () => scheduler.dispose(),
  });

  return {
    aiAvailable,
    aiOpen,
    setAiOpen,
    aiMounted,
    setAiMounted,
    aiMessages,
    setAiMessages,
    quotaLimitUntil,
    quotaModalOpen,
    ...actions,
  };
}
