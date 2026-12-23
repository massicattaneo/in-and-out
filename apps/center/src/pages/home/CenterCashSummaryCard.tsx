import {
  MAX_DRAWER_CASH_EUR,
  type DesktopCashCenterSummary,
  type DesktopCashDayResponse,
  type DesktopUser,
} from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { createMemo, For, Show } from "solid-js";
import { formatCurrencyEur, formatShortSpanishDate } from "../cashDateUtils";

export interface CenterCashSummaryCardProps {
  todayCash: DesktopCashDayResponse | null;
  yesterdayCash: DesktopCashDayResponse | null;
  user: DesktopUser | null;
  todayDateStr: string;
  yesterdayDateStr: string;
  loading: boolean;
  error: string | null;
}

function selectCenterCashSummaries(
  day: DesktopCashDayResponse | null,
  user: DesktopUser | null,
): DesktopCashCenterSummary[] {
  if (!day) return [];
  const physical = day.summaries.filter((summary) => !summary.isOnline);
  if (user?.kind === "center") {
    const own = physical.filter((summary) => summary.centerId === user.id);
    if (own.length > 0) return own;
  }
  return physical;
}

function TodayCashSummaryItem(props: { summary: DesktopCashCenterSummary }) {
  const entradas = () => props.summary.card + props.summary.cash;
  const drawerWarning = () => props.summary.totalDrawerCash >= MAX_DRAWER_CASH_EUR;

  return (
    <div class="rounded-xl border border-stone-200/80 bg-stone-50/70 p-3">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span
            class="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10"
            style={{ "background-color": props.summary.color || "#56ab29" }}
            aria-hidden="true"
          />
          <span class="text-xs font-semibold text-stone-900">{props.summary.label}</span>
        </div>
        <span class="text-sm font-bold text-[#36671b] tabular-nums">
          {formatCurrencyEur(entradas())}
        </span>
      </div>

      <div class="mt-2 grid grid-cols-3 gap-2 text-xs">
        <div class="rounded-lg bg-white px-2 py-1.5 ring-1 ring-stone-200/70">
          <div class="text-[10px] font-medium text-stone-500 uppercase">Tarjeta</div>
          <div class="mt-0.5 font-semibold text-stone-900 tabular-nums">
            {formatCurrencyEur(props.summary.card)}
          </div>
        </div>
        <div class="rounded-lg bg-white px-2 py-1.5 ring-1 ring-stone-200/70">
          <div class="text-[10px] font-medium text-stone-500 uppercase">Efectivo</div>
          <div class="mt-0.5 font-semibold text-stone-900 tabular-nums">
            {formatCurrencyEur(props.summary.cash)}
          </div>
        </div>
        <div
          class={`rounded-lg px-2 py-1.5 ring-1 ${
            drawerWarning() ? "bg-amber-50 ring-amber-300" : "bg-white ring-stone-200/70"
          }`}
        >
          <div class="text-[10px] font-medium text-stone-500 uppercase">En caja</div>
          <div
            class={`mt-0.5 font-semibold tabular-nums ${
              drawerWarning() ? "text-amber-800" : "text-stone-900"
            }`}
          >
            {formatCurrencyEur(props.summary.totalDrawerCash)}
          </div>
        </div>
      </div>

      <Show when={props.summary.debit !== 0 || props.summary.deposit !== 0}>
        <div class="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-stone-600 tabular-nums">
          <Show when={props.summary.debit !== 0}>
            <span>Gastos: {formatCurrencyEur(props.summary.debit)}</span>
          </Show>
          <Show when={props.summary.deposit !== 0}>
            <span>Depósitos: {formatCurrencyEur(props.summary.deposit)}</span>
          </Show>
        </div>
      </Show>
    </div>
  );
}

function YesterdayCashSummaryItem(props: { summary: DesktopCashCenterSummary }) {
  const entradas = () => props.summary.card + props.summary.cash;

  return (
    <div class="rounded-xl border border-stone-200/70 bg-stone-50/40 px-3 py-2.5">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span
            class="h-2 w-2 shrink-0 rounded-full ring-1 ring-black/10"
            style={{ "background-color": props.summary.color || "#56ab29" }}
            aria-hidden="true"
          />
          <span class="text-xs font-semibold text-stone-800">{props.summary.label}</span>
        </div>
        <span class="text-xs font-bold text-stone-900 tabular-nums">
          {formatCurrencyEur(entradas())}
        </span>
      </div>
      <div class="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-stone-600 tabular-nums">
        <span>Tarjeta: {formatCurrencyEur(props.summary.card)}</span>
        <span>Efectivo: {formatCurrencyEur(props.summary.cash)}</span>
        <span>En caja: {formatCurrencyEur(props.summary.totalDrawerCash)}</span>
        <Show when={props.summary.debit !== 0}>
          <span>Gastos: {formatCurrencyEur(props.summary.debit)}</span>
        </Show>
      </div>
    </div>
  );
}

export function CenterCashSummaryCard(props: CenterCashSummaryCardProps) {
  const todayCenterSummaries = createMemo(() =>
    selectCenterCashSummaries(props.todayCash, props.user),
  );
  const yesterdayCenterSummaries = createMemo(() =>
    selectCenterCashSummaries(props.yesterdayCash, props.user),
  );

  return (
    <div class="flex flex-col gap-4 lg:col-span-5">
      <section
        aria-label="Resumen de caja del centro"
        class="rounded-xl border border-stone-200/80 bg-white shadow-xs"
      >
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-4 py-3">
          <h2 class="text-sm font-semibold text-stone-900">Caja del centro</h2>
          <A
            href="/caja"
            class="text-xs font-semibold text-[#36671b] transition hover:text-[#284f13] hover:underline"
          >
            Ir a Caja →
          </A>
        </div>

        <div class="space-y-3 p-4">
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
              <p class="py-4 text-center text-xs text-stone-500">Cargando resumen de caja...</p>
            }
          >
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <h3 class="text-xs font-semibold tracking-wide text-stone-700 uppercase">
                  Caja de hoy
                </h3>
                <span class="text-[11px] text-stone-500">
                  {formatShortSpanishDate(props.todayDateStr)}
                </span>
              </div>

              <Show
                when={todayCenterSummaries().length > 0}
                fallback={
                  <p class="rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-500">
                    Sin datos de caja para hoy.
                  </p>
                }
              >
                <For each={todayCenterSummaries()}>
                  {(summary) => <TodayCashSummaryItem summary={summary} />}
                </For>
              </Show>
            </div>

            <div class="space-y-2 border-t border-stone-100 pt-3">
              <div class="flex items-center justify-between">
                <h3 class="text-xs font-semibold tracking-wide text-stone-700 uppercase">
                  Caja de ayer
                </h3>
                <A
                  href={`/caja?date=${props.yesterdayDateStr}`}
                  class="text-[11px] font-medium text-stone-500 transition hover:text-[#36671b] hover:underline"
                >
                  {formatShortSpanishDate(props.yesterdayDateStr)} →
                </A>
              </div>

              <Show
                when={yesterdayCenterSummaries().length > 0}
                fallback={
                  <p class="rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-500">
                    Sin datos de caja para ayer.
                  </p>
                }
              >
                <For each={yesterdayCenterSummaries()}>
                  {(summary) => <YesterdayCashSummaryItem summary={summary} />}
                </For>
              </Show>
            </div>
          </Show>
        </div>
      </section>
    </div>
  );
}
