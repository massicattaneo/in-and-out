import type { PublicTreatment } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import {
  formatEuroPrice,
  getBookingHref,
  getLocalizedTreatmentTitle,
  getTreatmentHref,
} from "../treatmentHelpers";
import type { TreatmentGroup } from "./priceListCatalog";

export interface PriceListTreatmentGroupCardProps {
  group: TreatmentGroup;
  allTreatments: PublicTreatment[];
}

export function PriceListTreatmentGroupCard(props: PriceListTreatmentGroupCardProps) {
  const { locale, t } = useLocale();

  return (
    <article class="overflow-hidden rounded-3xl border border-black/8 bg-white shadow-2xs print:break-inside-avoid print:rounded-none print:border-0 print:border-b print:border-black/15 print:shadow-none">
      <header class="flex items-center justify-between gap-4 border-b border-black/8 bg-[#fafaf9] px-6 py-4 print:bg-transparent print:px-0">
        <div>
          <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase sm:text-2xl">
            <a href={props.group.href} class="transition-colors hover:text-[#36671b]">
              {props.group.label}
            </a>
          </h2>
        </div>
        <span class="rounded-full bg-[#e6f4dd] px-3 py-1 text-xs font-semibold text-[#36671b] tabular-nums print:bg-transparent print:text-black">
          {props.group.items.length} {t(COPY.priceList.servicesCountSuffix)}
        </span>
      </header>

      <ul class="divide-y divide-black/6 px-6 print:px-0">
        <For each={props.group.items}>
          {(tr) => {
            const hasPromo = () => tr.promoPrice !== undefined && tr.promoPrice < tr.price;
            const effectivePrice = () => (hasPromo() ? tr.promoPrice! : tr.price);
            const detailHref = () => getTreatmentHref(tr, props.allTreatments, locale());
            const bookHref = () => getBookingHref(locale(), { treatmentIds: [tr.id] });

            return (
              <li class="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <a
                      href={detailHref()}
                      class="text-sm font-semibold text-[#111111] transition-colors hover:text-[#36671b] sm:text-base"
                    >
                      {getLocalizedTreatmentTitle(tr, locale())}
                    </a>
                    <Show when={hasPromo()}>
                      <span class="rounded-full bg-[#111111] px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#d3ff00] uppercase">
                        {t(COPY.priceList.promoBadge)}
                      </span>
                    </Show>
                  </div>
                  <Show when={tr.averageDuration > 0}>
                    <div class="mt-0.5 text-xs text-[#777777] tabular-nums">
                      {tr.averageDuration} min
                    </div>
                  </Show>
                </div>

                <div class="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                  <div class="flex items-baseline gap-2 text-right">
                    <Show when={hasPromo()}>
                      <span class="text-xs text-[#888888] tabular-nums line-through">
                        {formatEuroPrice(tr.price)}
                      </span>
                    </Show>
                    <span class="font-display text-lg font-bold text-[#111111] tabular-nums sm:text-xl">
                      {formatEuroPrice(effectivePrice())}
                    </span>
                  </div>

                  <Show
                    when={tr.canBookOnline}
                    fallback={
                      <span class="rounded-lg border border-black/10 px-3 py-1.5 text-[11px] font-medium text-[#777777] print:hidden">
                        {t(COPY.priceList.onlineOnlyNote)}
                      </span>
                    }
                  >
                    <a
                      href={bookHref()}
                      class="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#111111] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29] print:hidden"
                    >
                      {t(COPY.priceList.bookButton)}
                    </a>
                  </Show>
                </div>
              </li>
            );
          }}
        </For>
      </ul>
    </article>
  );
}
