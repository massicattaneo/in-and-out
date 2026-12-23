import type { PublicBonus } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import {
  formatEuroPrice,
  getGiftBasePath,
  getLocalizedBonusTreatmentTitle,
  getTreatmentHref,
} from "../treatmentHelpers";
import { useTreatments } from "../treatmentsStore";

export interface BonusDetailPurchaseCardProps {
  bonus: PublicBonus;
  sessionsLabel: string;
  savingsAmount: number;
  perSessionPrice: number | undefined;
  inCart: boolean;
  onAddToCart: () => void;
}

export function BonusDetailPurchaseCard(props: BonusDetailPurchaseCardProps) {
  const { locale, t } = useLocale();
  const treatmentsStore = useTreatments();

  return (
    <div class="space-y-3 sm:space-y-6 lg:col-span-6">
      <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-sm sm:p-8">
        <div class="flex flex-wrap items-baseline justify-between gap-4 border-b border-black/8 pb-6">
          <div>
            <div class="text-xs font-semibold tracking-wider text-[#666666] uppercase">
              {props.sessionsLabel}
            </div>
            <div class="mt-1 flex items-baseline gap-3">
              <span class="font-display text-4xl font-bold text-[#111111] tabular-nums">
                {formatEuroPrice(props.bonus.price)}
              </span>
              <Show when={props.savingsAmount > 0 && props.bonus.regularPrice}>
                {(reg) => (
                  <span class="text-base text-[#888888] tabular-nums line-through">
                    {formatEuroPrice(reg())}
                  </span>
                )}
              </Show>
            </div>
            <Show when={props.perSessionPrice}>
              {(unit) => (
                <div class="mt-1 text-xs font-medium text-[#36671b] tabular-nums">
                  {formatEuroPrice(unit())} / {t(COPY.bonusesPage.sessionSingle)}
                </div>
              )}
            </Show>
          </div>

          <Show when={props.savingsAmount > 0}>
            <div class="rounded-2xl bg-[#e6f4dd] px-4 py-2 text-right">
              <div class="text-[10px] font-bold tracking-wider text-[#36671b] uppercase">
                {t(COPY.priceList.saveLabel)}
              </div>
              <div class="font-display text-xl font-bold text-[#2b5414] tabular-nums">
                {formatEuroPrice(props.savingsAmount)}
              </div>
            </div>
          </Show>
        </div>

        {/* Included treatments */}
        <div class="mt-6">
          <h2 class="text-xs font-bold tracking-widest text-[#555555] uppercase">
            {locale() === "en" ? "Included sessions" : "Sesiones incluidas"}
          </h2>
          <ul class="mt-3 divide-y divide-black/6 rounded-2xl border border-black/8 bg-[#fafaf9] px-4">
            <For each={props.bonus.treatments}>
              {(item) => {
                const matchedTreatment = () =>
                  treatmentsStore.treatments().find((tr) => tr.id === item.id);
                const itemTitle = () => getLocalizedBonusTreatmentTitle(item, locale());
                return (
                  <li class="flex items-center justify-between gap-3 py-3.5 text-sm">
                    <Show
                      when={matchedTreatment()}
                      fallback={<span class="font-medium text-[#111111]">{itemTitle()}</span>}
                    >
                      {(tr) => (
                        <a
                          href={getTreatmentHref(tr(), treatmentsStore.treatments(), locale())}
                          class="font-medium text-[#111111] underline decoration-[#56ab29]/50 underline-offset-4 transition-colors hover:text-[#36671b]"
                        >
                          {itemTitle()}
                        </a>
                      )}
                    </Show>
                    <span class="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-[#36671b] tabular-nums ring-1 ring-black/8">
                      ×{item.quantity}
                    </span>
                  </li>
                );
              }}
            </For>
          </ul>
        </div>

        {/* CTAs */}
        <div class="mt-7 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => props.onAddToCart()}
            class={`flex-1 cursor-pointer rounded-xl px-6 py-3.5 text-sm font-semibold transition-colors ${
              props.inCart
                ? "bg-[#d3edc4] text-[#36671b] hover:bg-[#c2e6ad]"
                : "bg-[#56ab29] text-white hover:bg-[#36671b]"
            }`}
          >
            {props.inCart ? t(COPY.shop.added) : t(COPY.shop.addToCart)}
          </button>
          <a
            href={getGiftBasePath(locale())}
            class="inline-flex items-center justify-center rounded-xl border border-black/15 px-5 py-3.5 text-sm font-semibold text-[#111111] transition-colors hover:border-[#111111] hover:bg-black/5"
          >
            {t(COPY.nav.gift)}
          </a>
        </div>

        <p class="mt-4 text-xs text-[#777777]">
          {locale() === "en"
            ? "Valid across all 3 In&Out Belleza studios in Málaga. Book each session whenever it suits you."
            : "Válido en nuestros 3 centros de Málaga. Reserva cada sesión cuando mejor te venga."}
        </p>
      </div>
    </div>
  );
}
