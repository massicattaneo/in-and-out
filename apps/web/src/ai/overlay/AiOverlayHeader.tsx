import type { Locale } from "@in-and-out/customer-ui/desktop/i18n";
import { AiAppleIcon, InOutLogo } from "@in-and-out/ui";
import { Show } from "solid-js";

export interface AiOverlayHeaderProps {
  locale: Locale;
  isEn: boolean;
  hasMessages: boolean;
  onSwitchLocale: (nextLocale: "es" | "en") => void;
  onResetMessages: () => void;
  onClose: () => void;
}

/** Top navigation bar for the full-screen AI Mode concierge overlay. */
export function AiOverlayHeader(props: AiOverlayHeaderProps) {
  const exitLabel = () => (props.isEn ? "Exit AI Mode" : "Volver a la web");
  const newChatLabel = () => (props.isEn ? "New chat" : "Nueva consulta");

  return (
    <header class="relative z-10 flex h-16 shrink-0 items-center justify-between gap-1.5 border-b border-white/10 bg-[#111111]/95 px-2 text-[#eeeeee] backdrop-blur-md sm:gap-3 sm:px-6">
      <div class="flex min-w-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => props.onClose()}
          aria-label={exitLabel()}
          title={exitLabel()}
          class="inline-flex cursor-pointer items-center transition-opacity hover:opacity-85"
        >
          <InOutLogo tone="light" size="sm" />
        </button>
        <span class="hidden items-center gap-1.5 rounded-full border border-[#d3ff00]/45 bg-[#d3ff00]/12 px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-[#d3ff00] uppercase sm:inline-flex">
          <AiAppleIcon class="h-3.5 w-3.5" />
          AI Mode
        </span>
      </div>

      <div class="flex shrink-0 items-center gap-1 sm:gap-2">
        <div
          class="relative inline-grid h-8 shrink-0 grid-cols-2 items-center rounded-xl border border-white/15 bg-white/5 p-0.5 text-[11px] font-semibold sm:h-9 sm:text-xs"
          role="group"
          aria-label="Language switcher"
        >
          <span
            aria-hidden="true"
            class="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-lg bg-[#56ab29] transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transform: props.locale === "en" ? "translate3d(100%, 0, 0)" : "translate3d(0, 0, 0)",
            }}
          />
          <button
            type="button"
            onClick={() => props.onSwitchLocale("es")}
            aria-pressed={props.locale === "es"}
            class={`relative z-10 cursor-pointer rounded-lg px-1.5 py-1 whitespace-nowrap transition-colors sm:px-2 ${
              props.locale === "es" ? "text-white" : "text-stone-300 hover:text-white"
            }`}
          >
            ES
          </button>
          <button
            type="button"
            onClick={() => props.onSwitchLocale("en")}
            aria-pressed={props.locale === "en"}
            class={`relative z-10 cursor-pointer rounded-lg px-1.5 py-1 whitespace-nowrap transition-colors sm:px-2 ${
              props.locale === "en" ? "text-white" : "text-stone-300 hover:text-white"
            }`}
          >
            EN
          </button>
        </div>

        <Show when={props.hasMessages}>
          <button
            type="button"
            onClick={() => props.onResetMessages()}
            aria-label={newChatLabel()}
            title={newChatLabel()}
            class="inline-flex h-8 w-8 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 text-xs font-medium text-stone-200 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white sm:h-9 sm:w-auto sm:px-3"
          >
            <svg
              class="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span class="hidden sm:inline">{newChatLabel()}</span>
          </button>
        </Show>

        <button
          type="button"
          onClick={() => props.onClose()}
          aria-label={exitLabel()}
          title={exitLabel()}
          class="inline-flex h-8 w-8 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 text-xs font-semibold text-white transition-colors hover:border-white/35 hover:bg-white/20 sm:h-9 sm:w-auto sm:px-3.5"
        >
          <span class="hidden sm:inline">{exitLabel()}</span>
          <svg
            class="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
    </header>
  );
}
