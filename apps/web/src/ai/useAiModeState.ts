import { stripTrailingSlashes } from "@in-and-out/domain";
import { createSignal, onCleanup, onMount } from "solid-js";
import { isServer } from "solid-js/web";
import type { AiChatMessage } from "./AiModeOverlay";
import { consumeAiOAuthResumeForApp } from "./aiOAuthResume";

export function useAiModeState(resolvedApiBaseUrl: string) {
  const [aiAvailable, setAiAvailable] = createSignal(false);
  const [aiOpen, setAiOpen] = createSignal(false);
  const [aiMounted, setAiMounted] = createSignal(false);
  const [aiMessages, setAiMessages] = createSignal<AiChatMessage[]>([]);

  const toggleAiMode = () => {
    if (aiOpen()) {
      setAiOpen(false);
    } else {
      setAiMounted(true);
      setAiOpen(true);
    }
  };

  if (!isServer) {
    onMount(() => {
      const resumed = consumeAiOAuthResumeForApp();
      if (resumed && resumed.messages.length > 0) {
        setAiMessages(resumed.messages);
      }

      const apiBase = stripTrailingSlashes(resolvedApiBaseUrl.trim());
      const statusUrl = apiBase ? `${apiBase}/api/ai/status` : "/api/ai/status";
      let cancelled = false;
      void fetch(statusUrl, { credentials: "include" })
        .then((res) => (res.ok ? res.json() : null))
        .then((payload: { enabled?: boolean } | null) => {
          if (!cancelled && payload?.enabled) {
            setAiAvailable(true);
            if (resumed) {
              setAiMounted(true);
              setAiOpen(true);
            }
          }
        })
        .catch(() => {
          // Silently keep AI Mode hidden when status endpoint is unavailable.
        });
      onCleanup(() => {
        cancelled = true;
      });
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
  };
}
