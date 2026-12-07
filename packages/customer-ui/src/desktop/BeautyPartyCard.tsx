import type { PublicBeautyParty } from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useBeautyParties } from "./beautyPartiesStore";
import {
  extractBeautyPartyInclusions,
  getBeautyPartyHref,
  getLocalizedBeautyPartyDescription,
  getLocalizedBeautyPartyTitle,
  resolveBeautyPartyImage,
} from "./beautyPartyHelpers";
import { useCart } from "./cartStore";
import { COPY, useLocale } from "./i18n";
import { formatEuroPrice } from "./treatmentHelpers";

export interface BeautyPartyCardProps {
  party: PublicBeautyParty;
  allParties?: readonly PublicBeautyParty[];
}

const DEFAULT_BEAUTY_PARTY_IMAGE = "/assets/images/beauty-party.jpg";

/** Editorial beauty party package card with DB photo, included treatments checklist, detail link, and bag action. */
export function BeautyPartyCard(props: BeautyPartyCardProps) {
  const { locale, t } = useLocale();
  const { addItem, items } = useCart();
  const { beautyParties } = useBeautyParties();
  const platform = useCustomerPlatform();

  const allParties = () => props.allParties ?? beautyParties();
  const displayTitle = () => getLocalizedBeautyPartyTitle(props.party, locale());
  const inclusions = () =>
    extractBeautyPartyInclusions(getLocalizedBeautyPartyDescription(props.party, locale()));
  const visibleInclusions = () => inclusions().slice(0, 4);
  const extraCount = () => Math.max(0, inclusions().length - 4);
  const href = () => getBeautyPartyHref(props.party, allParties(), locale());
  const resolvedSrc = () => resolveBeautyPartyImage(props.party, platform().apiBaseUrl);
  const [imgSrc, setImgSrc] = createSignal(resolvedSrc());

  createEffect(() => {
    setImgSrc(resolvedSrc());
  });

  const inCart = () => items().some((item) => item.id === props.party.id);

  const handleAddToCart = () => {
    const p = props.party;
    const countEs = extractBeautyPartyInclusions(
      getLocalizedBeautyPartyDescription(p, "es"),
    ).length;
    const countEn = extractBeautyPartyInclusions(
      getLocalizedBeautyPartyDescription(p, "en"),
    ).length;
    addItem({
      id: p.id,
      kind: "beautyParty",
      title: { es: p.title, en: getLocalizedBeautyPartyTitle(p, "en") },
      subtitle: {
        es: `Beauty Party · ${countEs} ${countEs === 1 ? COPY.partiesPage.includedSingle.es : COPY.partiesPage.includedPlural.es}`,
        en: `Beauty Party · ${countEn} ${countEn === 1 ? COPY.partiesPage.includedSingle.en : COPY.partiesPage.includedPlural.en}`,
      },
      price: p.price,
      image: imgSrc(),
    });
  };

  return (
    <article
      id={props.party.id}
      class="group flex flex-col justify-between overflow-hidden rounded-3xl border border-black/8 bg-white shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#56ab29]/45 hover:shadow-md"
    >
      <div>
        <a href={href()} class="relative block aspect-[16/10] overflow-hidden bg-[#111111]">
          <img
            src={imgSrc()}
            alt={displayTitle()}
            loading="lazy"
            decoding="async"
            onError={() => {
              if (imgSrc() !== DEFAULT_BEAUTY_PARTY_IMAGE) {
                setImgSrc(DEFAULT_BEAUTY_PARTY_IMAGE);
              }
            }}
            class="card-photo-zoom h-full w-full object-cover"
          />
          <div class="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

          <div class="absolute top-3.5 left-3.5 flex flex-wrap gap-1.5">
            <span class="rounded-full bg-[#feaeff] px-3 py-1 text-[11px] font-bold text-[#111111]">
              Beauty Party
            </span>
          </div>

          <div class="absolute right-3.5 bottom-3.5 left-3.5 flex items-end justify-between gap-2">
            <span class="inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
              <span class="h-1.5 w-1.5 rounded-full bg-[#56ab29]" aria-hidden="true" />
              <span class="tabular-nums">
                {inclusions().length}{" "}
                {inclusions().length === 1
                  ? t(COPY.partiesPage.includedSingle)
                  : t(COPY.partiesPage.includedPlural)}
              </span>
            </span>
            <span class="rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-[#111111] tabular-nums backdrop-blur-xs">
              {formatEuroPrice(props.party.price)} / {t(COPY.partiesPage.perGuestShort)}
            </span>
          </div>
        </a>

        <div class="p-5">
          <a href={href()} class="block">
            <h3 class="font-display text-xl leading-tight font-bold tracking-tight text-[#111111] uppercase transition-colors group-hover:text-[#36671b]">
              {displayTitle()}
            </h3>
          </a>

          <Show when={visibleInclusions().length > 0}>
            <div class="mt-4 rounded-2xl border border-black/6 bg-[#f7f7f6] p-3.5">
              <div class="text-[10px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                {t(COPY.partiesPage.includesLabel)}
              </div>
              <ul class="mt-2 space-y-1.5">
                <For each={visibleInclusions()}>
                  {(item) => (
                    <li class="flex items-start gap-2 text-xs text-[#111111]">
                      <span
                        class="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#56ab29]"
                        aria-hidden="true"
                      />
                      <span class="leading-snug">{item}</span>
                    </li>
                  )}
                </For>
              </ul>
              <Show when={extraCount() > 0}>
                <a
                  href={href()}
                  class="mt-2 inline-block text-[11px] font-semibold text-[#36671b] hover:underline"
                >
                  +{extraCount()} {t(COPY.partiesPage.moreIncluded)} →
                </a>
              </Show>
            </div>
          </Show>
        </div>
      </div>

      <div class="flex items-center justify-between gap-3 border-t border-stone-100 px-5 py-4">
        <div>
          <span class="font-display text-2xl font-bold text-[#111111] tabular-nums">
            {formatEuroPrice(props.party.price)}
          </span>
          <div class="text-[11px] text-[#7d7d7d]">{t(COPY.partiesPage.perGuest)}</div>
        </div>

        <div class="flex items-center gap-2">
          <a
            href={href()}
            class="rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
          >
            {t(COPY.partiesPage.viewDetail)}
          </a>
          <button
            type="button"
            onClick={handleAddToCart}
            class={`cursor-pointer rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors ${
              inCart()
                ? "bg-[#d3edc4] text-[#36671b]"
                : "bg-[#111111] text-white hover:bg-[#56ab29]"
            }`}
          >
            {inCart() ? t(COPY.partiesPage.added) : t(COPY.partiesPage.addToCart)}
          </button>
        </div>
      </div>
    </article>
  );
}
