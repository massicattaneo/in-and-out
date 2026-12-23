import {
  assertNever,
  type DesktopClientDetail,
  type DesktopClientWorkspaceResponse,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";
import {
  formatClientPhone,
  formatCompactSpanishDate,
  formatUpcomingBookingWindow,
} from "./clientDetailFormatting";

type ClientStats = NonNullable<DesktopClientDetail["stats"]>;
type ClientBooking = DesktopClientWorkspaceResponse["bookings"][number];

function resolveClientTierBadge(tier: ClientStats["tier"]) {
  switch (tier) {
    case "vip":
      return {
        label: "Clienta VIP",
        cls: "bg-stone-900 text-amber-300 border-stone-900",
      };
    case "frequent":
      return {
        label: "Frecuente",
        cls: "bg-[#f2f9ee] text-[#2d5717] border-[#56ab29]/30",
      };
    case "regular":
      return {
        label: "Habitual",
        cls: "bg-stone-100 text-stone-700 border-stone-200",
      };
    case "new":
      return {
        label: "Nueva",
        cls: "bg-sky-50 text-sky-700 border-sky-200",
      };
    case null:
      return null;
    default:
      return assertNever(tier, "ClientDetailPanel.tierMeta");
  }
}

function ClientVisitStatsRow(props: { stats: ClientStats }) {
  const tierMeta = () => resolveClientTierBadge(props.stats.tier);

  return (
    <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-stone-100 pt-2 text-[11px] text-stone-600">
      <Show when={tierMeta()}>
        {(meta) => (
          <span
            class={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta().cls}`}
          >
            {meta().label}
          </span>
        )}
      </Show>
      <Show when={props.stats.atRisk}>
        <span
          title="Clienta habitual que lleva más de 60 días sin venir"
          class="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800"
        >
          Hace tiempo sin venir
        </span>
      </Show>
      <span>
        <strong class="font-medium text-stone-700">Visitas:</strong> {props.stats.visitsCountYear}{" "}
        año · {props.stats.visitsCount} total
      </span>
      <Show when={props.stats.avgDaysBetweenVisits !== null}>
        <span>
          <strong class="font-medium text-stone-700">Cadencia:</strong> cada{" "}
          {String(props.stats.avgDaysBetweenVisits).replace(".", ",")} días
        </span>
      </Show>
      <Show when={props.stats.firstVisited}>
        <span>
          <strong class="font-medium text-stone-700">Primera visita:</strong>{" "}
          {formatCompactSpanishDate(props.stats.firstVisited)}
        </span>
      </Show>
      <Show when={props.stats.favoriteCenterLabel}>
        <span>
          <strong class="font-medium text-stone-700">Centro habitual:</strong>{" "}
          {props.stats.favoriteCenterLabel}
        </span>
      </Show>
      <Show when={props.stats.favoriteWorkerName}>
        <span>
          <strong class="font-medium text-stone-700">Esteticista:</strong>{" "}
          {props.stats.favoriteWorkerName}
          <Show
            when={
              props.stats.lastWorkerName &&
              props.stats.lastWorkerName !== props.stats.favoriteWorkerName
            }
          >
            {" "}
            (última: {props.stats.lastWorkerName})
          </Show>
        </span>
      </Show>
      <Show when={props.stats.favoriteTreatmentTitle}>
        <span class="max-w-xs truncate" title={props.stats.favoriteTreatmentTitle ?? undefined}>
          <strong class="font-medium text-stone-700">Favorito:</strong>{" "}
          {props.stats.favoriteTreatmentTitle}
        </span>
      </Show>
    </div>
  );
}

export function ClientProfileCard(props: { detail: DesktopClientDetail }) {
  return (
    <section
      aria-label="Información básica del cliente"
      class={`rounded-xl border px-4 py-3 shadow-xs ${
        props.detail.inactive ? "border-stone-300 bg-stone-200/80" : "border-stone-200/80 bg-white"
      }`}
    >
      <div class="flex flex-col gap-2.5 lg:flex-row lg:items-start lg:justify-between">
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 class="text-base font-semibold text-stone-900 capitalize">
              {props.detail.name.toLowerCase()} {props.detail.surname.toLowerCase()}
            </h1>
            <span
              class={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                props.detail.wantsNewsletter
                  ? "bg-[#d3edc4] text-[#36671b]"
                  : "bg-stone-100 text-stone-500"
              }`}
            >
              {props.detail.wantsNewsletter ? "Newsletter: Sí" : "Newsletter: No"}
            </span>
          </div>

          <div class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-700">
            <span class="inline-flex items-center gap-1 font-medium text-stone-900 tabular-nums">
              <svg
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
                class="h-3.5 w-3.5 text-stone-400"
              >
                <path
                  fill-rule="evenodd"
                  d="M2 3.5A1.5 1.5 0 0 1 3.5 2h1.148a1.5 1.5 0 0 1 1.465 1.175l.716 3.223a1.5 1.5 0 0 1-1.052 1.767l-.933.267c-.41.117-.643.555-.48.95a11.542 11.542 0 0 0 6.254 6.254c.395.163.833-.07.95-.48l.267-.933a1.5 1.5 0 0 1 1.767-1.052l3.223.716A1.5 1.5 0 0 1 18 15.352V16.5a1.5 1.5 0 0 1-1.5 1.5H15c-1.149 0-2.263-.15-3.326-.43A13.022 13.022 0 0 1 2.43 8.326 13.019 13.019 0 0 1 2 5V3.5Z"
                  clip-rule="evenodd"
                />
              </svg>
              {props.detail.tel ? formatClientPhone(props.detail.tel) : "Sin teléfono"}
            </span>

            <span class="inline-flex min-w-0 items-center gap-1">
              <svg
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
                class="h-3.5 w-3.5 shrink-0 text-stone-400"
              >
                <path d="M3 4a2 2 0 0 0-2 2v1.161l8.441 4.221a1.25 1.25 0 0 0 1.118 0L19 7.162V6a2 2 0 0 0-2-2H3Z" />
                <path d="m19 8.839-7.77 3.885a2.75 2.75 0 0 1-2.46 0L1 8.839V14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.839Z" />
              </svg>
              <Show
                when={props.detail.email}
                fallback={<span class="text-stone-400">Sin email</span>}
              >
                <a
                  href={`mailto:${props.detail.email}`}
                  class="truncate font-medium text-[#36671b] underline-offset-2 hover:underline"
                >
                  {props.detail.email}
                </a>
              </Show>
            </span>
          </div>
        </div>

        <Show when={props.detail.notes && !props.detail.inactive}>
          <div class="max-h-16 w-full shrink-0 overflow-y-auto rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-[11px] leading-snug text-amber-950 lg:w-64">
            <span class="font-semibold tracking-wider text-amber-900 uppercase">Notas: </span>
            <span class="whitespace-pre-wrap">{props.detail.notes}</span>
          </div>
        </Show>
      </div>

      <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 border-t border-stone-100 pt-2 text-[11px] text-stone-500">
        <span>
          <strong class="font-medium text-stone-600">Alta:</strong> {props.detail.user || "—"} ·{" "}
          {formatCompactSpanishDate(props.detail.created)}
        </span>
        <Show when={props.detail.lastVisited}>
          <span>
            <strong class="font-medium text-stone-600">Última visita:</strong>{" "}
            {props.detail.lastVisitedCenterLabel ?? "—"},{" "}
            {formatCompactSpanishDate(props.detail.lastVisited)}
          </span>
        </Show>
        <Show when={props.detail.lastActionOnline}>
          <span>
            <strong class="font-medium text-stone-600">Acceso online:</strong>{" "}
            {formatCompactSpanishDate(props.detail.lastActionOnline)}
          </span>
        </Show>
      </div>

      <Show when={props.detail.stats}>{(st) => <ClientVisitStatsRow stats={st()} />}</Show>
    </section>
  );
}

export function ClientUpcomingBookingsBanner(props: { bookings: readonly ClientBooking[] }) {
  return (
    <Show when={props.bookings.length > 0}>
      <div class="rounded-xl border border-stone-200/80 bg-white px-3.5 py-2 shadow-xs">
        <div class="space-y-1 text-xs text-stone-700">
          <For each={props.bookings}>
            {(ev) => (
              <div class="truncate">
                <span class="font-medium text-[#36671b]">Próxima cita:</span>{" "}
                {formatUpcomingBookingWindow(ev.start, ev.end)}{" "}
                <Show when={ev.workerLabel}>({ev.workerLabel}) </Show>- {ev.summary}
              </div>
            )}
          </For>
        </div>
      </div>
    </Show>
  );
}
