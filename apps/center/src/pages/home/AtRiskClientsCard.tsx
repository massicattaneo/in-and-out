import type {
  DesktopAtRiskClient,
  DesktopAtRiskRange,
  DesktopAtRiskRangeCounts,
} from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { For, Show } from "solid-js";
import { formatShortSpanishDate, getMadridDateTimeParts } from "../cashDateUtils";

export interface AtRiskClientsCardProps {
  clients: DesktopAtRiskClient[];
  counts: DesktopAtRiskRangeCounts;
  selectedRange: DesktopAtRiskRange;
  onSelectRange: (range: DesktopAtRiskRange) => void;
  loading: boolean;
  error: string | null;
  showCenterBadge?: boolean;
}

const AT_RISK_TABS: ReadonlyArray<{ id: Exclude<DesktopAtRiskRange, "all">; label: string }> = [
  { id: "60-90", label: "Hace 60–90 d" },
  { id: "90-120", label: "Hace 90–120 d" },
  { id: "120-150", label: "Hace 120–150 d" },
  { id: "150-180", label: "Hace 150–180 d" },
];

function formatClientFullName(client: DesktopAtRiskClient): string {
  const full = `${client.name} ${client.surname}`.trim();
  return full || client.email || "Clienta sin nombre";
}

function formatLastVisitDate(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return "";
  return formatShortSpanishDate(getMadridDateTimeParts(timestampMs).dateStr);
}

function MailIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" class="h-3 w-3 shrink-0">
      <path d="M3 4a2 2 0 0 0-2 2v1.161l8.441 4.221a1.25 1.25 0 0 0 1.118 0L19 7.162V6a2 2 0 0 0-2-2H3Z" />
      <path d="m19 8.839-7.77 3.885a2.75 2.75 0 0 1-2.46 0L1 8.839V14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.839Z" />
    </svg>
  );
}

function AtRiskEmailAction(props: { client: DesktopAtRiskClient }) {
  const hasEmail = () => Boolean(props.client.email.trim());
  const newsletterDisabled = () => props.client.wantsNewsletter === false;

  return (
    <>
      <Show when={props.client.emailBounced}>
        <span class="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-rose-700">
          Email no válida
        </span>
      </Show>
      <Show when={hasEmail() && !props.client.emailBounced}>
        <Show
          when={!newsletterDisabled()}
          fallback={
            <button
              type="button"
              disabled
              title="Newsletter: No — esta clienta no desea recibir correos promocionales"
              class="inline-flex cursor-not-allowed items-center gap-1 rounded-lg border border-stone-200 bg-stone-100 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-stone-400"
            >
              <MailIcon />
              <span>Redactar correo</span>
            </button>
          }
        >
          <A
            href={`/clientes/${encodeURIComponent(props.client.id)}/comunicaciones?template=atRiskEmail`}
            title="Redactar correo de reactivación"
            class="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-amber-900 shadow-2xs transition hover:border-[#56ab29] hover:bg-[#f2f9ee] hover:text-[#36671b]"
          >
            <MailIcon />
            <span>Redactar correo</span>
          </A>
        </Show>
      </Show>
    </>
  );
}

function AtRiskClientRow(props: { client: DesktopAtRiskClient; showCenterBadge?: boolean }) {
  return (
    <div class="flex items-start justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50/40 px-3 py-2.5 text-xs transition hover:border-amber-200 hover:bg-amber-50/70">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-1.5">
          <A
            href={`/clientes/${encodeURIComponent(props.client.id)}`}
            class="truncate font-semibold text-stone-900 hover:text-[#36671b] hover:underline"
          >
            {formatClientFullName(props.client)}
          </A>
          <Show when={props.showCenterBadge && props.client.centerLabel}>
            {(label) => (
              <span class="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-stone-600 ring-1 ring-stone-200/80">
                {label()}
              </span>
            )}
          </Show>
        </div>

        <p class="mt-0.5 text-[11px] text-stone-600">
          {props.client.visitsCountYear} visitas último año · Última:{" "}
          {formatLastVisitDate(props.client.lastVisitMs)}
        </p>

        <Show when={props.client.tel || props.client.email}>
          <div class="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px]">
            <Show when={props.client.tel}>
              <a
                href={`tel:${props.client.tel}`}
                class="font-medium text-[#36671b] hover:underline"
              >
                {props.client.tel}
              </a>
            </Show>
            <Show when={props.client.email}>
              <a
                href={`mailto:${props.client.email}`}
                class="truncate text-stone-500 hover:text-stone-900 hover:underline"
              >
                {props.client.email}
              </a>
            </Show>
          </div>
        </Show>
      </div>

      <div class="flex shrink-0 flex-col items-end gap-1.5">
        <span class="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-amber-900 tabular-nums">
          Hace {props.client.daysSinceLastVisit} d
        </span>
        <AtRiskEmailAction client={props.client} />
      </div>
    </div>
  );
}

export function AtRiskClientsCard(props: AtRiskClientsCardProps) {
  return (
    <section
      aria-label="Clientas Habituales en Riesgo de Fuga"
      class="flex flex-col rounded-xl border border-amber-200/90 bg-white shadow-xs"
    >
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100/80 px-4 py-3">
        <div>
          <h2 class="text-sm font-semibold text-stone-900">
            Clientas Habituales en Riesgo de Fuga
          </h2>
          <p class="mt-0.5 text-xs text-stone-500">
            Clientas con ≥2 visitas en el último año que llevan entre 60 y 180 días sin volver.
          </p>
        </div>
        <Show when={!props.loading}>
          <span class="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900 tabular-nums">
            {props.counts.all}
          </span>
        </Show>
      </div>

      <div
        role="tablist"
        aria-label="Filtrar clientas en riesgo por rango de días"
        class="flex flex-wrap items-center gap-1.5 border-b border-stone-100 bg-stone-50/60 px-4 py-2"
      >
        <For each={AT_RISK_TABS}>
          {(tab) => {
            const active = () => props.selectedRange === tab.id;
            return (
              <button
                type="button"
                role="tab"
                aria-selected={active()}
                onClick={() => props.onSelectRange(tab.id)}
                class={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                  active()
                    ? "bg-stone-900 text-white shadow-2xs"
                    : "bg-white text-stone-600 ring-1 ring-stone-200/80 hover:bg-amber-50 hover:text-amber-900"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  class={`py-0.2 rounded-full px-1.5 text-[10px] font-bold tabular-nums ${
                    active() ? "bg-white/20 text-white" : "bg-stone-100 text-stone-600"
                  }`}
                >
                  {props.counts[tab.id]}
                </span>
              </button>
            );
          }}
        </For>
      </div>

      <div class="p-4">
        <Show when={props.error}>
          {(msg) => (
            <p
              role="alert"
              class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
            >
              {msg()}
            </p>
          )}
        </Show>

        <Show
          when={!props.loading}
          fallback={
            <p class="py-5 text-center text-xs text-stone-500">
              Cargando clientas en riesgo de fuga...
            </p>
          }
        >
          <Show
            when={props.clients.length > 0}
            fallback={
              <Show when={!props.error}>
                <div class="flex flex-col items-center justify-center rounded-xl border border-dashed border-stone-200 bg-stone-50/70 px-4 py-6 text-center">
                  <span class="mb-1.5 inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#f2f9ee] text-sm font-bold text-[#36671b]">
                    ✓
                  </span>
                  <p class="text-xs font-medium text-stone-700">
                    No hay clientas en riesgo en este tramo de días.
                  </p>
                </div>
              </Show>
            }
          >
            <div class="grid max-h-[460px] grid-cols-1 gap-2 overflow-y-auto pr-1 md:grid-cols-2">
              <For each={props.clients}>
                {(client) => (
                  <AtRiskClientRow client={client} showCenterBadge={props.showCenterBadge} />
                )}
              </For>
            </div>
          </Show>
        </Show>
      </div>
    </section>
  );
}
