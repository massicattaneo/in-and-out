import type { DesktopClientDetail, DesktopClientWorkspaceResponse } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import {
  formatClientPhone,
  formatCompactSpanishDate,
  formatUpcomingBookingWindow,
} from "./clientDetailFormatting";
import { ClientVisitStatsRow, RequestReviewBadge } from "./ClientProfileBadges";

type ClientBooking = DesktopClientWorkspaceResponse["bookings"][number];

export function ClientProfileCard(props: { detail: DesktopClientDetail; isWorker?: boolean }) {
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
                <Show when={props.detail.emailBounced}>
                  <span
                    title={
                      props.detail.emailBounceReason ?? "Correo rebotado (destinatario no válido)"
                    }
                    class="inline-flex shrink-0 items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700"
                  >
                    Email no válida
                  </span>
                </Show>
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

      <Show
        when={props.detail.stats}
        fallback={
          <Show when={props.detail.canRequestReview}>
            <div class="mt-2 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-2 text-[11px]">
              <RequestReviewBadge
                clientId={props.detail.id}
                clientEmail={props.detail.email}
                emailBounced={props.detail.emailBounced}
                reviewCenterId={props.detail.reviewCenterId}
                isWorker={props.isWorker}
              />
            </div>
          </Show>
        }
      >
        {(st) => (
          <ClientVisitStatsRow
            stats={st()}
            clientId={props.detail.id}
            clientEmail={props.detail.email}
            wantsNewsletter={props.detail.wantsNewsletter}
            emailBounced={props.detail.emailBounced}
            canRequestReview={props.detail.canRequestReview}
            reviewCenterId={props.detail.reviewCenterId}
            isWorker={props.isWorker}
          />
        )}
      </Show>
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
