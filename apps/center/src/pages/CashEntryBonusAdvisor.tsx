import { A } from "@solidjs/router";
import { For, Show } from "solid-js";
import { formatCurrencyEur } from "./cashDateUtils";
import type {
  BonusAdvisorState,
  SuggestedBonusView,
  UsableBonusOption,
} from "./cashEntryBonusHelpers";

export {
  redeemSelectedBonus,
  useCashEntryBonusAdvisor,
  type BonusAdvisorState,
  type SuggestedBonusView,
  type UsableBonusOption,
} from "./cashEntryBonusHelpers";

function SuggestedBonusesNotice(props: {
  suggested: readonly SuggestedBonusView[];
  otherActive: readonly UsableBonusOption[];
  clientHref: string;
  onNavigateClient: () => void;
}) {
  return (
    <div class="rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-950">
      <div class="flex items-center justify-between gap-2">
        <span class="font-semibold">Sin bono para este servicio · Bonos para vender</span>
        <A
          href={props.clientHref}
          onClick={() => props.onNavigateClient()}
          class="shrink-0 text-[11px] font-semibold text-amber-800 underline-offset-2 hover:underline"
        >
          Vender en ficha ↗
        </A>
      </div>
      <ul class="mt-1.5 space-y-1">
        <For each={props.suggested}>
          {(item) => (
            <li class="flex items-center justify-between gap-2 text-[11.5px]">
              <span class="truncate font-medium">{item.title}</span>
              <span class="flex shrink-0 items-center gap-1.5 tabular-nums">
                <Show when={item.sessionsLabel}>
                  <span class="text-[10.5px] text-amber-800/80">{item.sessionsLabel}</span>
                </Show>
                <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-semibold text-amber-900">
                  {formatCurrencyEur(item.price)}
                </span>
              </span>
            </li>
          )}
        </For>
      </ul>
      <Show when={props.otherActive.length > 0}>
        <p class="mt-1.5 border-t border-amber-200/70 pt-1 text-[10.5px] text-amber-900/80">
          Otros bonos activos:{" "}
          {props.otherActive.map((b) => `${b.title} (${b.detail})`).join(" · ")}
        </p>
      </Show>
    </div>
  );
}

export function CashEntryBonusBanner(props: {
  open: boolean;
  mode: "create" | "edit";
  clientId: string | null;
  advisor: BonusAdvisorState;
  isUsingBonus: boolean;
  onSelectUseBonus: () => void;
  onNavigateClient: () => void;
}) {
  const clientHref = () =>
    props.clientId ? `/clientes/${encodeURIComponent(props.clientId)}` : "/clientes";

  return (
    <Show when={props.open && props.mode === "create" && Boolean(props.clientId)}>
      <Show when={props.advisor.loading}>
        <div class="rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-[11px] text-stone-500">
          Comprobando bonos del cliente...
        </div>
      </Show>

      <Show when={!props.advisor.loading && props.advisor.usable.length > 0}>
        <div class="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/90 px-3 py-2 text-xs text-emerald-950">
          <span class="min-w-0 font-semibold">
            {props.advisor.usable.length === 1
              ? "Tiene un bono disponible para esta cita"
              : `Tiene ${props.advisor.usable.length} bonos disponibles`}
          </span>
          <div class="flex shrink-0 items-center gap-2">
            <Show when={!props.isUsingBonus}>
              <button
                type="button"
                onClick={() => props.onSelectUseBonus()}
                class="cursor-pointer rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700"
              >
                Usar bono
              </button>
            </Show>
            <A
              href={clientHref()}
              onClick={() => props.onNavigateClient()}
              class="text-[11px] font-semibold text-emerald-700 underline-offset-2 hover:underline"
            >
              Ficha ↗
            </A>
          </div>
        </div>
      </Show>

      <Show
        when={
          !props.advisor.loading &&
          props.advisor.usable.length === 0 &&
          props.advisor.suggested.length > 0
        }
      >
        <SuggestedBonusesNotice
          suggested={props.advisor.suggested}
          otherActive={props.advisor.otherActive}
          clientHref={clientHref()}
          onNavigateClient={props.onNavigateClient}
        />
      </Show>

      <Show
        when={
          !props.advisor.loading &&
          props.advisor.usable.length === 0 &&
          props.advisor.suggested.length === 0 &&
          props.advisor.otherActive.length > 0
        }
      >
        <div class="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-[11.5px] text-stone-700">
          <span class="truncate">
            <span class="font-semibold text-stone-800">Otros bonos activos:</span>{" "}
            {props.advisor.otherActive.map((b) => `${b.title} (${b.detail})`).join(" · ")}
          </span>
          <A
            href={clientHref()}
            onClick={() => props.onNavigateClient()}
            class="shrink-0 text-[11px] font-semibold text-stone-600 underline-offset-2 hover:underline"
          >
            Ficha ↗
          </A>
        </div>
      </Show>
    </Show>
  );
}
