import type { DesktopClientDetail } from "@in-and-out/domain";
import { Show } from "solid-js";

export interface ClientDetailToolbarProps {
  client: DesktopClientDetail | null;
  hasEditableCenters: boolean;
  isWorker?: boolean;
  onBack: () => void;
  onOpenCashModal: () => void;
  onOpenBills: () => void;
  onOpenCommunications: () => void;
  onOpenEdit: () => void;
  onDeleteClient: () => void;
}

export function ClientDetailToolbar(props: ClientDetailToolbarProps) {
  return (
    <div class="mb-2 flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={() => props.onBack()}
        class="inline-flex cursor-pointer items-center gap-1 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50 hover:text-stone-900"
      >
        <span aria-hidden="true">←</span>
        <span>Citas de hoy</span>
      </button>

      <div class="flex items-center gap-2">
        <Show when={props.client?.inactive}>
          <span class="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
            Cliente eliminado
          </span>
        </Show>
        <Show when={props.client && props.hasEditableCenters && !props.client?.inactive}>
          <button
            type="button"
            onClick={() => props.onOpenCashModal()}
            class="inline-flex cursor-pointer items-center gap-1 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900"
          >
            <span>+ Caja</span>
          </button>
        </Show>
        <Show when={props.client && !props.isWorker}>
          <button
            type="button"
            onClick={() => props.onOpenBills()}
            class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
              class="h-3.5 w-3.5 text-stone-500"
            >
              <path
                fill-rule="evenodd"
                d="M4.5 2A1.5 1.5 0 0 0 3 3.5v13A1.5 1.5 0 0 0 4.5 18h11a1.5 1.5 0 0 0 1.5-1.5V7.621a1.5 1.5 0 0 0-.44-1.06l-4.12-4.122A1.5 1.5 0 0 0 11.378 2H4.5Zm2.25 8.5a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5h-6.5Zm0 3a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5h-6.5Z"
                clip-rule="evenodd"
              />
            </svg>
            <span>Facturas</span>
          </button>
          <button
            type="button"
            onClick={() => props.onOpenCommunications()}
            class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
              class="h-3.5 w-3.5 text-stone-500"
            >
              <path d="M3 4a2 2 0 0 0-2 2v1.161l8.441 4.221a1.25 1.25 0 0 0 1.118 0L19 7.162V6a2 2 0 0 0-2-2H3Z" />
              <path d="m19 8.839-7.77 3.885a2.75 2.75 0 0 1-2.46 0L1 8.839V14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.839Z" />
            </svg>
            <span>Comunicaciones</span>
          </button>
        </Show>
        <Show when={props.client}>
          <button
            type="button"
            onClick={() => props.onOpenEdit()}
            class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900"
          >
            <svg
              viewBox="0 0 24 24"
              class="h-3.5 w-3.5 text-stone-500"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1.003 1.003 0 0 0 0-1.42l-2.34-2.34a1.003 1.003 0 0 0-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z" />
            </svg>
            <span>Editar</span>
          </button>
        </Show>
        <Show when={props.client && !props.client?.inactive && !props.isWorker}>
          <button
            type="button"
            onClick={() => props.onDeleteClient()}
            class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
              class="h-3.5 w-3.5 text-rose-600"
            >
              <path
                fill-rule="evenodd"
                d="M8.75 1A2.75 2.75 0 0 0 6 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 1 0 .23 1.482l.149-.022.841 10.518A2.75 2.75 0 0 0 7.596 19h4.807a2.75 2.75 0 0 0 2.742-2.53l.841-10.52.149.023a.75.75 0 0 0 .23-1.482A41.03 41.03 0 0 0 14 4.193V3.75A2.75 2.75 0 0 0 11.25 1h-2.5ZM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4ZM8.58 7.72a.75.75 0 0 0-1.5.06l.3 7.5a.75.75 0 1 0 1.5-.06l-.3-7.5Zm4.34.06a.75.75 0 1 0-1.5-.06l-.3 7.5a.75.75 0 1 0 1.5.06l.3-7.5Z"
                clip-rule="evenodd"
              />
            </svg>
            <span>Eliminar</span>
          </button>
        </Show>
      </div>
    </div>
  );
}
