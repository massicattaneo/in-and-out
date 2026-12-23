import { Show } from "solid-js";

export interface HomeStatusBannersProps {
  error: string | null;
  feedback: string | null;
  onRetry: () => void;
  onDismissFeedback: () => void;
}

export function HomeStatusBanners(props: HomeStatusBannersProps) {
  return (
    <>
      <Show when={props.error}>
        {(msg) => (
          <div
            role="alert"
            class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <div class="font-semibold">No pudimos cargar tu resumen</div>
            <p class="mt-0.5 text-xs">{msg()}</p>
            <button
              type="button"
              onClick={() => props.onRetry()}
              class="mt-2.5 min-h-[40px] cursor-pointer rounded-xl bg-rose-900 px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Reintentar
            </button>
          </div>
        )}
      </Show>

      <Show when={props.feedback}>
        {(msg) => (
          <div
            role="status"
            class="flex items-center justify-between gap-3 rounded-2xl border border-[#d3edc4] bg-[#f5faf2] px-4 py-3 text-xs font-medium text-[#36671b]"
          >
            <span>{msg()}</span>
            <button
              type="button"
              onClick={() => props.onDismissFeedback()}
              aria-label="Cerrar aviso"
              class="cursor-pointer rounded-lg p-1 text-[#36671b]/70 hover:bg-[#d3edc4]/40"
            >
              ✕
            </button>
          </div>
        )}
      </Show>
    </>
  );
}
