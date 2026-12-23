import { For, Show } from "solid-js";
import type { SendResult } from "./workerDocumentBatch";

export interface DocumentSendResultBannerProps {
  result: SendResult;
}

export function DocumentSendResultBanner(props: DocumentSendResultBannerProps) {
  return (
    <div role="status" class="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-xs">
      <h3 class="text-xs font-bold tracking-wide text-emerald-900 uppercase">
        Resultado del envío
      </h3>
      <p class="mt-1 text-xs text-emerald-800">
        Enviados correctamente: <strong>{props.result.sent.length}</strong> · Errores:{" "}
        <strong>{props.result.failed.length}</strong>
      </p>
      <Show when={props.result.sent.length > 0}>
        <div class="mt-2 flex flex-wrap gap-1.5">
          <For each={props.result.sent}>
            {(item) => (
              <span class="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 shadow-2xs">
                ✓ {item.workerLabel} ({item.pageCount} pág.)
              </span>
            )}
          </For>
        </div>
      </Show>
      <Show when={props.result.failed.length > 0}>
        <div class="mt-2 space-y-1 text-xs text-rose-700">
          <For each={props.result.failed}>
            {(item) => (
              <div>
                ✕ <strong>{item.workerLabel}</strong>: {item.reason}
              </div>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
