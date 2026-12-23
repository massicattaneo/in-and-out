import type { PublicGift } from "@in-and-out/domain";
import { For, Show, Suspense } from "solid-js";
import { getCenterDisplayName, getCenterSectionHref, getCenterTodayHours } from "../centerHelpers";
import { useCenters } from "../centersStore";
import { COPY, useLocale } from "../i18n";
import { formatEuroPrice } from "../treatmentHelpers";

export interface GiftCardCreditCardProps {
  credit: PublicGift["credit"];
}

export function GiftCardCreditCard(props: GiftCardCreditCardProps) {
  const { t } = useLocale();

  return (
    <Show when={props.credit.amount > 0}>
      <article class="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-black/8 bg-white p-6 shadow-xs">
        <div>
          <p class="text-xs font-semibold tracking-wider text-[#36671b] uppercase">
            {t(COPY.giftCardPage.creditCardTitle)}
          </p>
          <p class="font-display mt-1 text-3xl font-bold text-[#111111] tabular-nums">
            {formatEuroPrice(props.credit.amount)}
          </p>
        </div>
        <span
          class={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
            props.credit.used ? "bg-stone-200 text-stone-600" : "bg-[#d3edc4] text-[#36671b]"
          }`}
        >
          {props.credit.used
            ? t(COPY.giftCardPage.creditUsedBadge)
            : t(COPY.giftCardPage.creditAvailableBadge)}
        </span>
      </article>
    </Show>
  );
}

export function GiftCardCentersSection() {
  const { locale, t } = useLocale();
  const { centers, selectCenter } = useCenters();

  return (
    <Suspense>
      <Show when={centers().length > 0}>
        <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs md:p-8">
          <h2 class="font-display text-2xl font-bold tracking-tight text-[#111111] uppercase">
            {t(COPY.giftCardPage.ourCentersTitle)}
          </h2>
          <p class="mt-1 text-sm text-[#7d7d7d]">{t(COPY.giftCardPage.ourCentersSubtitle)}</p>
          <div class="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            <For each={centers()}>
              {(center) => {
                const todayHours = () => getCenterTodayHours(center, locale());
                return (
                  <a
                    href={getCenterSectionHref(center.id, locale())}
                    onClick={() => selectCenter(center.id, { syncUrl: true })}
                    class="rounded-2xl border border-stone-200 bg-[#f7f7f6] p-4 transition-colors hover:border-[#56ab29]"
                  >
                    <div class="font-display text-base font-bold text-[#111111] uppercase">
                      {getCenterDisplayName(center)}
                    </div>
                    <div class="mt-1 text-xs text-[#555555]">{center.address}</div>
                    <div class="mt-2 text-xs font-medium text-[#36671b]">
                      {center.phone} · {center.mobile}
                    </div>
                    <Show when={todayHours()}>
                      {(hours) => <div class="mt-1 text-[11px] text-[#7d7d7d]">{hours()}</div>}
                    </Show>
                  </a>
                );
              }}
            </For>
          </div>
        </div>
      </Show>
    </Suspense>
  );
}
