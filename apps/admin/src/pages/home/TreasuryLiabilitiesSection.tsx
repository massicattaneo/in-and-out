import type { AdminDashboardLiabilities, AdminDashboardOverviewResponse } from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { For, Show } from "solid-js";
import { formatExactEur, formatWholeEur } from "./homeFormatting";

export interface TreasuryLiabilitiesSectionProps {
  cashDrawers: AdminDashboardOverviewResponse["cashDrawers"];
  quarterlyVat: AdminDashboardOverviewResponse["quarterlyVat"];
  liabilities: AdminDashboardLiabilities;
}

function CashDrawersCard(props: { cashDrawers: AdminDashboardOverviewResponse["cashDrawers"] }) {
  return (
    <div class="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
      <div>
        <div class="flex items-start justify-between gap-2">
          <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">Efectivo en Caja</p>
          <A href="/ajustes" class="text-xs font-medium text-stone-500 hover:text-stone-900">
            Ajustes →
          </A>
        </div>
        <p class="mt-2.5 text-2xl font-semibold tracking-tight text-stone-900">
          {formatExactEur(props.cashDrawers.totalDrawerCashEur)}
        </p>
        <p class="mt-0.5 text-[11px] text-stone-400">Total acumulado en cajones físicos</p>
      </div>

      <div class="mt-4 space-y-2 border-t border-stone-100 pt-3">
        <For each={props.cashDrawers.centers}>
          {(center) => (
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="flex items-center gap-2 text-stone-700">
                <span
                  class="h-2.5 w-2.5 rounded-full"
                  style={{ "background-color": center.color || "#a8a29e" }}
                />
                <span>{center.label}</span>
                <Show when={center.isHighCash}>
                  <span class="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                    Depositar
                  </span>
                </Show>
              </span>
              <span class="font-semibold text-stone-900">
                {formatExactEur(center.drawerCashEur)}
              </span>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}

function QuarterlyVatCard(props: { quarterlyVat: AdminDashboardOverviewResponse["quarterlyVat"] }) {
  return (
    <div class="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
      <div>
        <div class="flex items-start justify-between gap-2">
          <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">
            IVA Estimado {props.quarterlyVat.year}
          </p>
          <A href="/trimestres" class="text-xs font-medium text-stone-500 hover:text-stone-900">
            Detalle →
          </A>
        </div>
        <p class="mt-2.5 text-2xl font-semibold tracking-tight text-stone-900">
          {formatWholeEur(props.quarterlyVat.totalVatPayableEur)}
        </p>
        <p class="mt-0.5 text-[11px] text-stone-400">Acumulado anual (21% sobre base neta)</p>
      </div>

      <div class="mt-4 grid grid-cols-2 gap-2 border-t border-stone-100 pt-3">
        <For each={props.quarterlyVat.quarters}>
          {(quarter) => (
            <div
              class={`rounded-xl border px-3 py-2 ${
                quarter.isCurrent
                  ? "border-emerald-300 bg-emerald-50/70"
                  : quarter.isFuture
                    ? "border-stone-100 bg-stone-50/50 opacity-55"
                    : "border-stone-200/80 bg-stone-50/80"
              }`}
            >
              <div class="flex items-center justify-between text-[11px]">
                <span class="font-semibold text-stone-700">{quarter.label}</span>
                <Show when={quarter.isCurrent}>
                  <span class="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                    Actual
                  </span>
                </Show>
              </div>
              <p class="mt-1 text-sm font-semibold text-stone-900">
                {quarter.isFuture ? "—" : formatWholeEur(quarter.vatPayableEur)}
              </p>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}

function OnlineLiabilitiesCard(props: { liabilities: AdminDashboardLiabilities }) {
  return (
    <div class="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
      <div>
        <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">
          Pasivos Online Activos
        </p>
        <p class="mt-2.5 text-2xl font-semibold tracking-tight text-stone-900">
          {formatWholeEur(props.liabilities.totalActiveLiabilityEur)}
        </p>
        <p class="mt-0.5 text-[11px] text-stone-400">Servicios ya cobrados pendientes de canjear</p>
      </div>

      <div class="mt-4 space-y-2.5 border-t border-stone-100 pt-3">
        <div class="rounded-xl bg-stone-50 px-3 py-2.5">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-stone-800">
              Regalos Online ({props.liabilities.giftsValidCount})
            </span>
            <span class="font-semibold text-stone-900">
              {formatWholeEur(props.liabilities.giftsValidEur)}
            </span>
          </div>
          <p class="mt-0.5 text-[11px] text-stone-400">
            Caducados ({props.liabilities.giftsExpiredCount}):{" "}
            {formatWholeEur(props.liabilities.giftsExpiredEur)}
          </p>
        </div>

        <div class="rounded-xl bg-stone-50 px-3 py-2.5">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-stone-800">
              Bonos Activos ({props.liabilities.bonusesValidCount})
            </span>
            <span class="font-semibold text-stone-900">
              {formatWholeEur(props.liabilities.bonusesValidEur)}
            </span>
          </div>
          <p class="mt-0.5 text-[11px] text-stone-400">
            Caducados ({props.liabilities.bonusesExpiredCount}):{" "}
            {formatWholeEur(props.liabilities.bonusesExpiredEur)}
          </p>
        </div>
      </div>
    </div>
  );
}

export function TreasuryLiabilitiesSection(props: TreasuryLiabilitiesSectionProps) {
  return (
    <div class="space-y-2.5">
      <h2 class="text-xs font-semibold tracking-wider text-stone-500 uppercase">
        Tesorería, Fiscalidad y Pasivos
      </h2>
      <div class="grid gap-4 lg:grid-cols-3">
        <CashDrawersCard cashDrawers={props.cashDrawers} />
        <QuarterlyVatCard quarterlyVat={props.quarterlyVat} />
        <OnlineLiabilitiesCard liabilities={props.liabilities} />
      </div>
    </div>
  );
}
