import { A } from "@solidjs/router";
import { Show } from "solid-js";

export interface WorkerBottomNavProps {
  pendingWorktimeCount: number;
}

export function WorkerBottomNav(props: WorkerBottomNavProps) {
  return (
    <nav
      aria-label="Navegación principal"
      class="pb-safe shrink-0 border-t border-stone-200 bg-white/95 shadow-[0_-4px_20px_rgba(0,0,0,0.04)] backdrop-blur-md"
    >
      <div class="mx-auto grid w-full max-w-lg grid-cols-3">
        <A
          href="/"
          end
          activeClass="text-[#36671b]"
          inactiveClass="text-stone-500 hover:text-stone-800"
          class="relative flex min-h-[58px] flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold transition"
        >
          <span class="relative">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
              class="h-5 w-5"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z"
              />
            </svg>
            <Show when={props.pendingWorktimeCount > 0}>
              <span
                aria-label={`${props.pendingWorktimeCount} turnos pendientes`}
                class="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white shadow-xs"
              >
                {props.pendingWorktimeCount > 9 ? "9+" : props.pendingWorktimeCount}
              </span>
            </Show>
          </span>
          <span>Inicio</span>
        </A>

        <A
          href="/citas"
          activeClass="text-[#36671b]"
          inactiveClass="text-stone-500 hover:text-stone-800"
          class="flex min-h-[58px] flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold transition"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
            class="h-5 w-5"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M8 2v3m8-3v3M3.5 9.5h17M5 5h14a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 19 21H5a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 5 5Z"
            />
          </svg>
          <span>Agenda</span>
        </A>

        <A
          href="/vacaciones"
          activeClass="text-[#36671b]"
          inactiveClass="text-stone-500 hover:text-stone-800"
          class="flex min-h-[58px] flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold transition"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
            class="h-5 w-5"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M12 3v2m0 14v2m9-9h-2M5 12H3m15.364-6.364-1.414 1.414M7.05 16.95l-1.414 1.414m12.728 0-1.414-1.414M7.05 7.05 5.636 5.636M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z"
            />
          </svg>
          <span>Vacaciones</span>
        </A>
      </div>
    </nav>
  );
}
