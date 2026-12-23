import type { PublicTreatment } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import {
  formatTreatmentDescription,
  getLocalizedTreatmentDescription,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
  getTreatmentHref,
} from "../treatmentHelpers";
import type { GroupedGiftTreatment } from "./giftCardModel";

interface GiftCardTreatmentCardProps {
  entry: GroupedGiftTreatment;
  treatments: PublicTreatment[];
  onBookTreatment: (treatmentId: string) => void;
}

function GiftCardTreatmentCard(props: GiftCardTreatmentCardProps) {
  const { locale, t } = useLocale();

  const allUsed = () => props.entry.usedCount >= props.entry.quantity;
  const treatment = () => props.entry.treatment;
  const title = () => {
    const tr = treatment();
    return tr ? getLocalizedTreatmentTitle(tr, locale()) : props.entry.id;
  };
  const type = () => {
    const tr = treatment();
    return tr ? getLocalizedTreatmentType(tr, locale()) : "";
  };
  const description = () => {
    const tr = treatment();
    return tr ? formatTreatmentDescription(getLocalizedTreatmentDescription(tr, locale())) : "";
  };
  const detailHref = () => {
    const tr = treatment();
    return tr ? `${getTreatmentHref(tr, props.treatments, locale())}?booking=true` : undefined;
  };

  return (
    <article class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Show when={type()}>
            <span class="text-xs font-semibold tracking-wider text-[#36671b] uppercase">
              {type()}
            </span>
          </Show>
          <h3 class="font-display mt-1 text-xl font-bold text-[#111111] uppercase">
            {props.entry.quantity} × {title()}
          </h3>
        </div>

        <span
          class={`rounded-full px-3 py-1 text-xs font-semibold ${
            allUsed() ? "bg-stone-200 text-stone-600" : "bg-[#d3edc4] text-[#36671b]"
          }`}
        >
          {allUsed() ? t(COPY.giftCardPage.alreadyUsedBadge) : t(COPY.giftCardPage.availableBadge)}
        </span>
      </div>

      <Show when={description()}>
        <p class="mt-3 line-clamp-2 text-sm text-[#555555]">{description()}</p>
      </Show>

      <Show when={!allUsed()}>
        <div class="mt-5 flex flex-wrap items-center gap-3 border-t border-stone-100 pt-4">
          <button
            type="button"
            onClick={() => props.onBookTreatment(props.entry.id)}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
          >
            {t(COPY.giftCardPage.bookAppointment)}
          </button>
          <Show when={detailHref()}>
            {(href) => (
              <a
                href={href()}
                class="rounded-xl border border-black/15 px-4 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
              >
                {t(COPY.giftCardPage.viewDetails)} →
              </a>
            )}
          </Show>
        </div>
      </Show>
    </article>
  );
}

export interface GiftCardTreatmentsSectionProps {
  entries: GroupedGiftTreatment[];
  treatments: PublicTreatment[];
  onBookTreatment: (treatmentId: string) => void;
}

export function GiftCardTreatmentsSection(props: GiftCardTreatmentsSectionProps) {
  const { t } = useLocale();

  return (
    <Show when={props.entries.length > 0}>
      <div class="space-y-4">
        <h2 class="font-display text-2xl font-bold tracking-tight text-[#111111] uppercase">
          {t(COPY.giftCardPage.includedTreatmentsTitle)}
        </h2>
        <div class="space-y-4">
          <For each={props.entries}>
            {(entry) => (
              <GiftCardTreatmentCard
                entry={entry}
                treatments={props.treatments}
                onBookTreatment={props.onBookTreatment}
              />
            )}
          </For>
        </div>
      </div>
    </Show>
  );
}
