import type { PublicBonus } from "@in-and-out/domain";
import { createSignal, For, Show } from "solid-js";
import { bonusToCartItem, getBonusCategoryLabel } from "../cartHelpers";
import { useCart } from "../cartStore";
import { COPY, useLocale } from "../i18n";
import {
  formatEuroPrice,
  formatTreatmentDescription,
  getBonusHref,
  getLocalizedBonusDescription,
  getLocalizedBonusTitle,
  getLocalizedBonusTreatmentTitle,
  resolveBonusImage,
} from "../treatmentHelpers";
import { computeBonusPricing, type BonusPricingSummary } from "./bonusesCatalog";

export interface BonusCardProps {
  bonus: PublicBonus;
  allBonuses: readonly PublicBonus[];
}

interface BonusCardMediaProps {
  detailHref: string;
  image: string;
  title: string;
  categoryLabel: string;
  sessionsLabel: string;
  pricing: BonusPricingSummary;
}

interface BonusCardFooterProps {
  price: number;
  regularPrice: number | undefined;
  perSessionPrice: number | undefined;
  inCart: boolean;
  onAddToCart: () => void;
}

function BonusCardMedia(props: BonusCardMediaProps) {
  const { t } = useLocale();

  return (
    <a href={props.detailHref} class="relative block aspect-[16/10] overflow-hidden bg-[#111111]">
      <img src={props.image} alt={props.title} class="card-photo-zoom h-full w-full object-cover" />
      <div class="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

      <div class="absolute top-3.5 left-3.5 flex flex-wrap gap-1.5">
        <span class="rounded-full bg-white/92 px-3 py-1 text-[11px] font-semibold text-[#111111] backdrop-blur-xs">
          {props.categoryLabel}
        </span>
        <Show when={props.pricing.discountPct > 0}>
          <span class="rounded-full bg-[#d3ff00] px-2.5 py-1 text-[11px] font-bold text-[#111111] tabular-nums">
            -{props.pricing.discountPct}%
          </span>
        </Show>
      </div>

      <div class="absolute right-3.5 bottom-3.5 left-3.5 flex items-end justify-between gap-2">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
          <span class="h-1.5 w-1.5 rounded-full bg-[#56ab29]" aria-hidden="true" />
          <span class="tabular-nums">{props.sessionsLabel}</span>
        </span>
        <Show when={props.pricing.savingsAmount > 0}>
          <span class="rounded-full bg-[#56ab29] px-2.5 py-1 text-[11px] font-semibold text-white tabular-nums">
            {t(COPY.bonusesPage.saveLabel)} {formatEuroPrice(props.pricing.savingsAmount)}
          </span>
        </Show>
      </div>
    </a>
  );
}

function BonusCardFooter(props: BonusCardFooterProps) {
  const { t } = useLocale();

  return (
    <div class="flex items-center justify-between gap-3 border-t border-stone-100 px-5 py-4">
      <div>
        <div class="flex items-baseline gap-2">
          <span class="font-display text-2xl font-bold text-[#111111] tabular-nums">
            {formatEuroPrice(props.price)}
          </span>
          <Show when={props.regularPrice}>
            {(reg) => (
              <span class="text-xs text-[#7d7d7d] tabular-nums line-through">
                {formatEuroPrice(reg())}
              </span>
            )}
          </Show>
        </div>
        <Show when={props.perSessionPrice}>
          {(perSession) => (
            <div class="text-[11px] text-[#7d7d7d] tabular-nums">
              {formatEuroPrice(perSession())} / {t(COPY.bonusesPage.perSession)}
            </div>
          )}
        </Show>
      </div>

      <button
        type="button"
        onClick={() => props.onAddToCart()}
        class={`cursor-pointer rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors ${
          props.inCart
            ? "bg-[#d3edc4] text-[#36671b]"
            : "bg-[#111111] text-white hover:bg-[#56ab29]"
        }`}
      >
        {props.inCart ? t(COPY.bonusesPage.added) : t(COPY.bonusesPage.addToCart)}
      </button>
    </div>
  );
}

export function BonusCard(props: BonusCardProps) {
  const { locale, t } = useLocale();
  const { addItem, items } = useCart();
  const [expanded, setExpanded] = createSignal(false);

  const localizedTitle = () => getLocalizedBonusTitle(props.bonus, locale());
  const detailHref = () => getBonusHref(props.bonus, props.allBonuses, locale());
  const cleanDescription = () =>
    formatTreatmentDescription(getLocalizedBonusDescription(props.bonus, locale()));
  const needsExpand = () => cleanDescription().length > 155;
  const image = () => resolveBonusImage(props.bonus);
  const categoryLabel = () => getBonusCategoryLabel(props.bonus, locale());
  const inCart = () => items().some((item) => item.id === props.bonus.id);
  const pricing = () => computeBonusPricing(props.bonus);

  const sessionsLabel = () => {
    const total = props.bonus.totalSessions;
    return `${total} ${total === 1 ? t(COPY.bonusesPage.sessionSingle) : t(COPY.bonusesPage.sessionPlural)}`;
  };

  const handleAddToCart = () => {
    addItem(bonusToCartItem(props.bonus));
  };

  return (
    <article
      id={props.bonus.id}
      class="group flex flex-col justify-between overflow-hidden rounded-3xl border border-black/8 bg-white shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#56ab29]/40 hover:shadow-md"
    >
      <div>
        <BonusCardMedia
          detailHref={detailHref()}
          image={image()}
          title={localizedTitle()}
          categoryLabel={categoryLabel()}
          sessionsLabel={sessionsLabel()}
          pricing={pricing()}
        />

        <div class="p-5">
          <h3 class="font-display text-xl leading-tight font-bold tracking-tight text-[#111111] uppercase">
            <a href={detailHref()} class="transition-colors hover:text-[#36671b]">
              {localizedTitle()}
            </a>
          </h3>

          <Show when={cleanDescription().length > 0}>
            <p
              class={`mt-2.5 text-xs leading-relaxed text-[#555555] ${
                expanded() ? "" : "line-clamp-3"
              }`}
            >
              {cleanDescription()}
            </p>
            <Show when={needsExpand()}>
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                class="mt-1.5 cursor-pointer text-[11px] font-semibold text-[#36671b] hover:underline"
              >
                {expanded() ? t(COPY.bonusesPage.readLess) : t(COPY.bonusesPage.readMore)}
              </button>
            </Show>
          </Show>

          <div class="mt-4 rounded-2xl border border-black/6 bg-[#f7f7f6] p-3">
            <div class="text-[10px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
              {t(COPY.bonusesPage.includesLabel)}
            </div>
            <ul class="mt-1.5 space-y-1">
              <For each={props.bonus.treatments}>
                {(tr) => (
                  <li class="flex items-center justify-between gap-2 text-xs text-[#111111]">
                    <span class="min-w-0 truncate font-medium">
                      <span class="font-bold text-[#36671b] tabular-nums">{tr.quantity}×</span>{" "}
                      {getLocalizedBonusTreatmentTitle(tr, locale())}
                    </span>
                    <Show when={tr.averageDuration}>
                      {(dur) => (
                        <span class="shrink-0 text-[11px] text-[#7d7d7d] tabular-nums">
                          {dur()} {t(COPY.categories.durationMin)}
                        </span>
                      )}
                    </Show>
                  </li>
                )}
              </For>
            </ul>
          </div>
        </div>
      </div>

      <BonusCardFooter
        price={props.bonus.price}
        regularPrice={props.bonus.regularPrice}
        perSessionPrice={pricing().perSessionPrice}
        inCart={inCart()}
        onAddToCart={handleAddToCart}
      />
    </article>
  );
}
