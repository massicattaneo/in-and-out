import type { PublicBeautyParty } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { getBeautyPartiesBasePath } from "../beautyPartyHelpers";
import { COPY, useLocale } from "../i18n";
import { formatEuroPrice, getLocaleBasePath } from "../treatmentHelpers";

export interface BeautyPartyDetailArticleProps {
  party: PublicBeautyParty;
  displayTitle: string;
  inclusions: string[];
  imgSrc: string;
  isInCart: boolean;
  onImageError: () => void;
  onAddToCart: () => void;
  onBookParty?: (partyId: string) => void;
}

export function BeautyPartyDetailArticle(props: BeautyPartyDetailArticleProps) {
  const { locale, t } = useLocale();

  return (
    <article class="grid grid-cols-1 gap-3 overflow-hidden rounded-3xl border border-black/8 bg-white p-6 shadow-xs sm:gap-8 md:p-10 lg:grid-cols-12">
      <div class="relative overflow-hidden rounded-2xl bg-[#111111] lg:col-span-5">
        <img
          src={props.imgSrc}
          alt={props.displayTitle}
          onError={() => props.onImageError()}
          class="aspect-[4/3] h-full w-full object-cover"
        />
        <div class="absolute top-4 left-4 flex flex-wrap gap-2">
          <span class="rounded-full bg-[#feaeff] px-3 py-1 text-xs font-bold text-[#111111]">
            Beauty Party
          </span>
        </div>
      </div>

      <div class="flex flex-col justify-between lg:col-span-7">
        <div>
          <a
            href={getBeautyPartiesBasePath(locale())}
            class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#36671b] transition-colors hover:text-[#111111]"
          >
            <span aria-hidden="true">←</span>
            <span>Beauty Parties</span>
          </a>

          <h1 class="font-display mt-3 text-3xl font-bold tracking-tight text-[#111111] uppercase md:text-5xl">
            {props.displayTitle}
          </h1>

          <p class="mt-4 text-sm leading-relaxed text-[#555555] md:text-base">
            {t(COPY.partiesPage.detailIntro)}
          </p>

          <Show when={props.inclusions.length > 0}>
            <div class="mt-6 rounded-2xl border border-black/8 bg-[#f7f7f6] p-5">
              <h2 class="text-xs font-bold tracking-wider text-[#36671b] uppercase">
                {t(COPY.partiesPage.includesDetailTitle)}
              </h2>
              <ul class="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <For each={props.inclusions}>
                  {(item) => (
                    <li class="flex items-start gap-2.5 text-sm text-[#111111]">
                      <span
                        class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#56ab29]"
                        aria-hidden="true"
                      />
                      <span class="leading-snug font-medium">{item}</span>
                    </li>
                  )}
                </For>
              </ul>
            </div>
          </Show>

          <dl class="mt-6 grid grid-cols-1 gap-4 rounded-2xl border border-black/8 bg-[#f7f7f6] p-5 sm:grid-cols-3">
            <div>
              <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                {t(COPY.partiesPage.pricePerGuestLabel)}
              </dt>
              <dd class="mt-1 text-sm font-bold text-[#111111] tabular-nums">
                {formatEuroPrice(props.party.price)}
              </dd>
            </div>
            <div>
              <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                {t(COPY.partiesPage.formatLabel)}
              </dt>
              <dd class="mt-1 text-sm font-bold text-[#111111]">
                {t(COPY.partiesPage.formatValue)}
              </dd>
            </div>
            <div>
              <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                {t(COPY.categories.studiosLabel)}
              </dt>
              <dd class="mt-1 text-sm font-bold text-[#111111]">
                {t(COPY.categories.studiosAvailableList)}
              </dd>
            </div>
          </dl>
        </div>

        <div class="mt-8 flex flex-col justify-between gap-4 border-t border-stone-200 pt-6 sm:flex-row sm:items-center">
          <div>
            <div class="flex items-baseline gap-2">
              <span class="font-display text-3xl font-bold text-[#111111] tabular-nums md:text-4xl">
                {formatEuroPrice(props.party.price)}
              </span>
              <span class="text-xs font-medium text-[#7d7d7d]">
                / {t(COPY.partiesPage.perGuestShort)}
              </span>
            </div>
            <p class="mt-1 text-xs text-[#7d7d7d]">{t(COPY.partiesPage.groupNote)}</p>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <Show
              when={props.onBookParty}
              fallback={
                <a
                  href={`${getLocaleBasePath(locale())}#centers`}
                  class="rounded-xl border border-black/15 bg-white px-5 py-3 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
                >
                  {t(COPY.partiesPage.requestEvent)}
                </a>
              }
            >
              {(handler) => (
                <button
                  type="button"
                  onClick={() => handler()(props.party.id)}
                  class="cursor-pointer rounded-xl border border-black/15 bg-white px-5 py-3 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
                >
                  {t(COPY.partiesPage.requestEvent)}
                </button>
              )}
            </Show>

            <button
              type="button"
              onClick={() => props.onAddToCart()}
              class={`cursor-pointer rounded-xl px-6 py-3 text-sm font-semibold transition-colors ${
                props.isInCart
                  ? "bg-[#d3edc4] text-[#36671b]"
                  : "bg-[#56ab29] text-white hover:bg-[#36671b]"
              }`}
            >
              {props.isInCart ? t(COPY.partiesPage.added) : t(COPY.partiesPage.addToCart)}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
