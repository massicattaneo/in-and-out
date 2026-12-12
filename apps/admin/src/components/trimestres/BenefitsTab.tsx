import type { AdminApiClient } from "@in-and-out/api-client";
import { formatSpanishPercent, type AdminBenefitsResponse } from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { formatEuro } from "./quarterUtils";

export interface BenefitsTabProps {
  adminClient: AdminApiClient;
  fromMs: number;
  toMs: number;
  refreshNonce: number;
}

export function BenefitsTab(props: BenefitsTabProps) {
  const [onlyEmitted, setOnlyEmitted] = createSignal(false);
  const [data, setData] = createSignal<AdminBenefitsResponse | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  createEffect(() => {
    const fromMs = props.fromMs;
    const toMs = props.toMs;
    const emitted = onlyEmitted();
    void props.refreshNonce;
    let cancelled = false;

    setLoading(true);
    setError(null);

    void props.adminClient.finance.benefitsPreview
      .query({ fromMs, toMs, onlyEmitted: emitted })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudieron calcular los beneficios.");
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
      <label class="flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2 text-xs font-medium text-stone-800">
        <input
          type="checkbox"
          checked={onlyEmitted()}
          onChange={(e) => setOnlyEmitted(e.currentTarget.checked)}
          class="h-4 w-4 rounded border-stone-300 text-[#56ab29] focus:ring-[#56ab29]"
        />
        <span>Solo facturas emitidas</span>
      </label>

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
          <div class="py-10 text-center text-xs text-stone-400">Calculando beneficios...</div>
        }
      >
        {(summary) => (
          <>
            <div class="grid grid-cols-3 gap-2">
              <div class="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5">
                <p class="text-[11px] font-medium text-stone-500">Ingresos</p>
                <p class="mt-0.5 text-sm font-bold text-stone-900 tabular-nums">
                  {formatEuro(summary().totalPhysicalRevenueEur + summary().totalOnlineRevenueEur)}
                </p>
              </div>
              <div class="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5">
                <p class="text-[11px] font-medium text-stone-500">Gastos BBVA</p>
                <p class="mt-0.5 text-sm font-bold text-rose-700 tabular-nums">
                  -{formatEuro(summary().totalExpensesEur)}
                </p>
              </div>
              <div
                class={`rounded-xl border p-2.5 ${
                  summary().totalNetProfitEur >= 0
                    ? "border-[#56ab29]/30 bg-[#56ab29]/10"
                    : "border-rose-200 bg-rose-50"
                }`}
              >
                <p class="text-[11px] font-medium text-stone-600">Beneficio neto</p>
                <p
                  class={`mt-0.5 text-sm font-bold tabular-nums ${
                    summary().totalNetProfitEur >= 0 ? "text-[#3d7c1c]" : "text-rose-700"
                  }`}
                >
                  {formatEuro(summary().totalNetProfitEur)}
                </p>
              </div>
            </div>

            <div class="space-y-2">
              <For each={summary().centers}>
                {(center) => (
                  <div class="rounded-xl border border-stone-200 bg-white p-3">
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-2">
                        <span class="text-sm font-semibold text-stone-900">{center.label}</span>
                        <span class="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                          {formatSpanishPercent(center.sharePct, 1)} peso
                        </span>
                      </div>
                      <span
                        class={`text-sm font-bold tabular-nums ${
                          center.netProfitEur >= 0 ? "text-[#3d7c1c]" : "text-rose-700"
                        }`}
                      >
                        {formatEuro(center.netProfitEur)}
                      </span>
                    </div>

                    <div class="mt-2 grid grid-cols-3 gap-2 border-t border-stone-100 pt-2 text-[11px]">
                      <div>
                        <p class="text-stone-400">Centro</p>
                        <p class="font-medium text-stone-700 tabular-nums">
                          {formatEuro(center.directRevenueEur)}
                        </p>
                      </div>
                      <div>
                        <p class="text-stone-400">Online asignado</p>
                        <p class="font-medium text-stone-700 tabular-nums">
                          {formatEuro(center.allocatedOnlineEur)}
                        </p>
                      </div>
                      <div class="text-right">
                        <p class="text-stone-400">Gastos BBVA</p>
                        <p class="font-medium text-rose-700 tabular-nums">
                          {formatEuro(center.allocatedExpensesEur)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </>
        )}
      </Show>
    </div>
  );
}
