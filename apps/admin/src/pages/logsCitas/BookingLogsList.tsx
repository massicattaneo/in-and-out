import type { AdminBookingLogItem } from "@in-and-out/domain";
import { createSignal, For, Show } from "solid-js";

export interface BookingLogsListProps {
  items: readonly AdminBookingLogItem[];
  onFilterByBookingId: (bookingId: string) => void;
  onFilterByClientId: (clientId: string) => void;
}

const ACTION_BADGE_MAP: Record<string, { label: string; cls: string }> = {
  insert: { label: "Alta", cls: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  update: { label: "Edición", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  delete: { label: "Eliminación", cls: "border-rose-200 bg-rose-50 text-rose-800" },
};

const SOURCE_LABEL_MAP: Record<string, string> = {
  admin: "Admin",
  "admin-web": "Admin Web",
  client: "Cliente",
  "client-web": "Web Cliente",
};

function formatDateTimeMadrid(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return "—";
  return new Date(ms).toLocaleString("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatSlotMadrid(startMs: number | null, endMs: number | null): string {
  if (startMs === null || !Number.isFinite(startMs) || startMs <= 0) return "—";
  const datePart = new Date(startMs).toLocaleDateString("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const startTime = new Date(startMs).toLocaleTimeString("es-ES", {
    timeZone: "Europe/Madrid",
    hour: "2-digit",
    minute: "2-digit",
  });
  if (endMs === null || !Number.isFinite(endMs) || endMs <= 0) {
    return `${datePart} · ${startTime}`;
  }
  const endTime = new Date(endMs).toLocaleTimeString("es-ES", {
    timeZone: "Europe/Madrid",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${datePart} · ${startTime}–${endTime}`;
}

function BookingLogRow(props: {
  item: AdminBookingLogItem;
  onFilterByBookingId: (bookingId: string) => void;
  onFilterByClientId: (clientId: string) => void;
}) {
  const [showRaw, setShowRaw] = createSignal(false);

  const badge = () =>
    ACTION_BADGE_MAP[props.item.action] ?? {
      label: props.item.action,
      cls: "border-stone-200 bg-stone-100 text-stone-700",
    };

  const sourceLabel = () => SOURCE_LABEL_MAP[props.item.source] ?? props.item.source;

  return (
    <div class="rounded-xl border border-stone-200 bg-white p-3.5 transition hover:border-stone-300">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <span
            class={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badge().cls}`}
          >
            {badge().label}
          </span>
          <span class="rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-stone-700">
            {sourceLabel()}
          </span>
          <Show when={props.item.actor}>
            <span class="text-xs font-medium text-stone-700">por {props.item.actor}</span>
          </Show>
        </div>

        <span class="text-xs font-medium text-stone-500 tabular-nums">
          {formatDateTimeMadrid(props.item.timestamp)}
        </span>
      </div>

      <div class="mt-2.5 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <div class="text-[10px] font-semibold tracking-wide text-stone-400 uppercase">Cita</div>
          <div class="mt-0.5 font-semibold text-stone-900 tabular-nums">
            {formatSlotMadrid(props.item.startMs, props.item.endMs)}
          </div>
          <Show when={props.item.previousStartMs}>
            <div class="text-[11px] text-amber-700 tabular-nums">
              Movida desde {formatSlotMadrid(props.item.previousStartMs, null)}
            </div>
          </Show>
          <Show when={props.item.centerLabel || props.item.workerName}>
            <div class="mt-0.5 text-[11px] text-stone-600">
              {[props.item.centerLabel, props.item.workerName].filter(Boolean).join(" · ")}
            </div>
          </Show>
        </div>

        <div>
          <div class="text-[10px] font-semibold tracking-wide text-stone-400 uppercase">
            Cliente
          </div>
          <div class="mt-0.5 font-medium text-stone-900">
            {props.item.clientLabel || props.item.clientEmail || "Sin cliente"}
          </div>
          <Show when={props.item.clientLabel && props.item.clientEmail}>
            <div class="text-[11px] text-stone-500">{props.item.clientEmail}</div>
          </Show>
          <Show when={props.item.clientId}>
            <button
              type="button"
              onClick={() => props.onFilterByClientId(props.item.clientId)}
              title="Filtrar logs por este Client ID"
              class="mt-1 inline-flex cursor-pointer items-center rounded-md border border-stone-200 bg-stone-50 px-1.5 py-0.5 font-mono text-[10px] text-stone-700 transition hover:border-stone-400 hover:bg-stone-100"
            >
              clientId: {props.item.clientId}
            </button>
          </Show>
        </div>

        <div>
          <div class="text-[10px] font-semibold tracking-wide text-stone-400 uppercase">
            Detalle y Booking ID
          </div>
          <Show when={props.item.treatments.length > 0}>
            <div class="mt-0.5 text-[11px] font-medium text-stone-800">
              {props.item.treatments.join(", ")}
            </div>
          </Show>
          <Show when={props.item.summary}>
            <div class="mt-0.5 truncate text-[11px] text-stone-500" title={props.item.summary}>
              {props.item.summary}
            </div>
          </Show>
          <Show when={props.item.bookingId}>
            <button
              type="button"
              onClick={() => props.onFilterByBookingId(props.item.bookingId)}
              title="Filtrar logs por este Booking ID"
              class="mt-1 inline-flex cursor-pointer items-center rounded-md border border-stone-200 bg-stone-50 px-1.5 py-0.5 font-mono text-[10px] text-stone-700 transition hover:border-stone-400 hover:bg-stone-100"
            >
              bookingId: {props.item.bookingId}
            </button>
          </Show>
        </div>
      </div>

      <Show when={props.item.motivation}>
        {(reason) => (
          <div class="mt-2 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1.5 text-[11px] text-rose-900">
            <span class="font-semibold">Motivo:</span> {reason()}
          </div>
        )}
      </Show>

      <div class="mt-2 flex items-center justify-end border-t border-stone-100 pt-2">
        <button
          type="button"
          onClick={() => setShowRaw((v) => !v)}
          class="cursor-pointer text-[11px] font-semibold text-stone-600 underline underline-offset-2 hover:text-stone-900"
        >
          {showRaw() ? "Ocultar JSON" : "Ver evento JSON"}
        </button>
      </div>

      <Show when={showRaw()}>
        <pre class="mt-2 max-h-60 overflow-auto rounded-lg border border-stone-200 bg-stone-50 p-2.5 font-mono text-[11px] text-stone-800">
          {JSON.stringify(props.item.rawEvent, null, 2)}
        </pre>
      </Show>
    </div>
  );
}

export function BookingLogsList(props: BookingLogsListProps) {
  return (
    <div class="space-y-2.5">
      <For each={props.items}>
        {(item) => (
          <BookingLogRow
            item={item}
            onFilterByBookingId={props.onFilterByBookingId}
            onFilterByClientId={props.onFilterByClientId}
          />
        )}
      </For>
    </div>
  );
}
