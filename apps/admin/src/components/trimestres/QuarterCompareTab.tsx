import type { AdminApiClient } from "@in-and-out/api-client";
import {
  formatSpanishSignedPercent,
  type AdminComparisonPeriod,
  type AdminQuarterComparisonResponse,
} from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { formatEuro } from "./quarterUtils";

export interface QuarterCompareTabProps {
  adminClient: AdminApiClient;
  refreshNonce: number;
}

const QUARTERS: ReadonlyArray<{ value: 1 | 2 | 3 | 4; label: string }> = [
  { value: 1, label: "1T (Ene–Mar)" },
  { value: 2, label: "2T (Abr–Jun)" },
  { value: 3, label: "3T (Jul–Sep)" },
  { value: 4, label: "4T (Oct–Dic)" },
];

function formatDeltaPct(pct: number | null): string {
  if (pct === null) return "—";
  return formatSpanishSignedPercent(pct, 1);
}

function ComparisonPeriodCard(props: {
  period: AdminComparisonPeriod;
  year: number;
  previousYear: number;
  highlight?: boolean;
}) {
  return (
    <div
      class={`overflow-hidden rounded-xl border ${
        props.highlight ? "border-[#56ab29]/40 bg-[#56ab29]/5" : "border-stone-200 bg-white"
      }`}
    >
      <div class="flex items-center justify-between border-b border-stone-200 bg-stone-50/80 px-3 py-2">
        <span class="text-xs font-semibold text-stone-900">{props.period.title}</span>
        <span
          class={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
            props.period.totalDeltaEur >= 0
              ? "bg-[#56ab29]/15 text-[#3d7c1c]"
              : "bg-rose-100 text-rose-700"
          }`}
        >
          {formatDeltaPct(props.period.totalDeltaPct)}
        </span>
      </div>
      <table class="w-full text-left text-xs">
        <thead class="text-[11px] text-stone-400">
          <tr>
            <th class="px-3 py-1.5 font-medium">Centro</th>
            <th class="px-2 py-1.5 text-right font-medium">{props.year}</th>
            <th class="px-2 py-1.5 text-right font-medium">{props.previousYear}</th>
            <th class="px-3 py-1.5 text-right font-medium">Δ</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-stone-100">
          <For each={props.period.rows}>
            {(row) => (
              <tr>
                <td class="px-3 py-1.5 font-medium text-stone-800">{row.label}</td>
                <td class="px-2 py-1.5 text-right text-stone-900 tabular-nums">
                  {formatEuro(row.currentEur)}
                </td>
                <td class="px-2 py-1.5 text-right text-stone-500 tabular-nums">
                  {formatEuro(row.previousEur)}
                </td>
                <td
                  class={`px-3 py-1.5 text-right font-medium tabular-nums ${
                    row.deltaEur >= 0 ? "text-[#3d7c1c]" : "text-rose-700"
                  }`}
                >
                  {formatDeltaPct(row.deltaPct)}
                </td>
              </tr>
            )}
          </For>
        </tbody>
        <tfoot class="border-t border-stone-200 bg-stone-50/70 font-semibold text-stone-900">
          <tr>
            <td class="px-3 py-1.5">Total</td>
            <td class="px-2 py-1.5 text-right tabular-nums">
              {formatEuro(props.period.totalCurrentEur)}
            </td>
            <td class="px-2 py-1.5 text-right text-stone-600 tabular-nums">
              {formatEuro(props.period.totalPreviousEur)}
            </td>
            <td
              class={`px-3 py-1.5 text-right tabular-nums ${
                props.period.totalDeltaEur >= 0 ? "text-[#3d7c1c]" : "text-rose-700"
              }`}
            >
              {props.period.totalDeltaEur >= 0 ? "+" : ""}
              {formatEuro(props.period.totalDeltaEur)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function QuarterCompareTab(props: QuarterCompareTabProps) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentQuarter = (Math.floor(now.getMonth() / 3) + 1) as 1 | 2 | 3 | 4;
  const yearOptions = Array.from({ length: 5 }, (_, idx) => currentYear - idx);

  const [year, setYear] = createSignal(currentYear);
  const [quarter, setQuarter] = createSignal<1 | 2 | 3 | 4>(currentQuarter);
  const [data, setData] = createSignal<AdminQuarterComparisonResponse | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  createEffect(() => {
    const y = year();
    const q = quarter();
    void props.refreshNonce;
    let cancelled = false;

    setLoading(true);
    setError(null);

    void props.adminClient.finance.quarterComparison
      .query({ year: y, quarter: q })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "No se pudo cargar la comparativa interanual.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  });

  return (
    <div class="space-y-3">
      <div class="flex flex-wrap items-center gap-2">
        <select
          aria-label="Año a comparar"
          value={year()}
          onChange={(e) => setYear(Number(e.currentTarget.value))}
          class="rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-semibold text-stone-800 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        >
          <For each={yearOptions}>
            {(y) => (
              <option value={y}>
                {y} vs {y - 1}
              </option>
            )}
          </For>
        </select>

        <div class="flex flex-wrap gap-1" role="group" aria-label="Trimestre a comparar">
          <For each={QUARTERS}>
            {(item) => {
              const active = () => quarter() === item.value;
              return (
                <button
                  type="button"
                  aria-pressed={active()}
                  onClick={() => setQuarter(item.value)}
                  class={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    active()
                      ? "border-[#56ab29] bg-[#56ab29] text-white"
                      : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                  }`}
                >
                  {item.label}
                </button>
              );
            }}
          </For>
        </div>
      </div>

      <Show when={error()}>
        {(msg) => (
          <p
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>

      <Show
        when={!loading() && data()}
        fallback={
          <div class="py-10 text-center text-xs text-stone-400">
            Cargando comparativa interanual...
          </div>
        }
      >
        {(res) => (
          <div class="space-y-3">
            <ComparisonPeriodCard
              period={res().quarterTotal}
              year={res().year}
              previousYear={res().previousYear}
              highlight
            />
            <For each={res().months}>
              {(month) => (
                <ComparisonPeriodCard
                  period={month}
                  year={res().year}
                  previousYear={res().previousYear}
                />
              )}
            </For>
          </div>
        )}
      </Show>
    </div>
  );
}
