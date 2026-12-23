import { InOutLogo } from "@in-and-out/ui";
import { A } from "@solidjs/router";
import { Show } from "solid-js";

export interface WorkerHeaderProps {
  authenticated: boolean;
  onSignOut: () => void;
}

export function WorkerHeader(props: WorkerHeaderProps) {
  return (
    <header class="shrink-0 border-b border-white/10 bg-[#111111] text-white">
      <div class="mx-auto flex h-14 w-full max-w-lg items-center justify-between px-4">
        <Show when={props.authenticated} fallback={<InOutLogo tone="light" size="sm" />}>
          <A href="/" aria-label="Inicio" class="inline-flex items-center gap-2">
            <InOutLogo tone="light" size="sm" />
          </A>
        </Show>

        <Show when={props.authenticated}>
          <button
            type="button"
            onClick={() => props.onSignOut()}
            class="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-stone-200 transition hover:border-white/25 hover:bg-white/[0.12] hover:text-white active:scale-[0.98]"
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              aria-hidden="true"
              class="h-3.5 w-3.5"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M12.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4.5A1.5 1.5 0 0 0 3 4v12a1.5 1.5 0 0 0 1.5 1.5H11a1.5 1.5 0 0 0 1.5-1.5v-1.5M8.5 10h8.5m0 0-2.75-2.75M17 10l-2.75 2.75"
              />
            </svg>
            Salir
          </button>
        </Show>
      </div>
    </header>
  );
}
