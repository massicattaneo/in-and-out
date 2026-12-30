import { For, Show, Suspense, createEffect, createSignal } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useCart } from "./cartStore";
import { HighlightDetailModal } from "./HighlightDetailModal";
import {
  buildHomeHighlightCards,
  formatHighlightDate,
  formatHighlightExcerpt,
  getLocalizedNewsDescription,
  getLocalizedNewsTitle,
  getLocalizedPromotionDescription,
  getLocalizedPromotionTitle,
  resolveHighlightCardSpanClass,
  resolveHighlightImage,
  type HomeHighlightCardItem,
} from "./highlightHelpers";
import { useHomeHighlights } from "./homeHighlightsStore";
import { COPY, useLocale } from "./i18n";
import { PROMO_ITEMS } from "./mockCatalog";
import { formatEuroPrice, getNewsBasePath } from "./treatmentHelpers";

export interface DesktopHighlightsSectionProps {
  onBookClick?: (context?: string) => void;
}

interface HighlightCardFooterProps {
  card: HomeHighlightCardItem;
  isInCart: boolean;
  onOpenDetail: (card: HomeHighlightCardItem) => void;
  onAddPromoToCart: () => void;
}

function HighlightCardFooter(props: HighlightCardFooterProps) {
  const { locale, t } = useLocale();
  const pricedPromotion = () =>
    props.card.kind === "promotion" && props.card.promotion.price !== undefined
      ? {
          price: props.card.promotion.price,
          originalPrice: props.card.promotion.originalPrice,
        }
      : null;

  return (
    <div class="mt-5 flex items-center justify-between gap-3 border-t border-white/15 pt-4">
      <Show
        when={pricedPromotion()}
        fallback={
          <>
            <span class="text-xs font-medium text-stone-300 tabular-nums">
              {props.card.kind === "promotion"
                ? `${t(COPY.promos.validUntil)} ${formatHighlightDate(props.card.promotion.to, locale())}`
                : formatHighlightDate(props.card.news.date, locale())}
            </span>
            <button
              type="button"
              onClick={() => props.onOpenDetail(props.card)}
              class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
            >
              {props.card.kind === "promotion" ? t(COPY.promos.viewPromo) : t(COPY.promos.readMore)}
            </button>
          </>
        }
      >
        {(promo) => (
          <>
            <div class="flex items-baseline gap-2">
              <span class="font-display text-2xl font-bold text-white tabular-nums">
                {formatEuroPrice(promo().price)}
              </span>
              <Show when={promo().originalPrice}>
                {(orig) => (
                  <span class="text-sm text-stone-400 tabular-nums line-through">
                    {formatEuroPrice(orig())}
                  </span>
                )}
              </Show>
            </div>
            <button
              type="button"
              onClick={() => props.onAddPromoToCart()}
              class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
            >
              {props.isInCart ? t(COPY.shop.added) : t(COPY.promos.bookOrAdd)}
            </button>
          </>
        )}
      </Show>
    </div>
  );
}

function HighlightCard(props: {
  card: HomeHighlightCardItem;
  index: number;
  totalCards: number;
  hasPromoAndNewsPair: boolean;
  onOpenDetail: (card: HomeHighlightCardItem) => void;
}) {
  const { locale, t } = useLocale();
  const { addItem, items } = useCart();
  const platform = useCustomerPlatform();

  const rawPhoto = () =>
    props.card.kind === "promotion" ? props.card.promotion.photo : props.card.news.photo;
  const resolvedSrc = () =>
    resolveHighlightImage(rawPhoto(), props.card.kind, props.index, platform().apiBaseUrl);
  const [imgSrc, setImgSrc] = createSignal(resolvedSrc());

  createEffect(() => {
    setImgSrc(resolvedSrc());
  });

  const title = () =>
    props.card.kind === "promotion"
      ? getLocalizedPromotionTitle(props.card.promotion, locale())
      : getLocalizedNewsTitle(props.card.news, locale());
  const rawDescription = () =>
    props.card.kind === "promotion"
      ? getLocalizedPromotionDescription(props.card.promotion, locale())
      : getLocalizedNewsDescription(props.card.news, locale());
  const excerpt = () => formatHighlightExcerpt(rawDescription(), title());

  const badgeLabel = () => {
    if (props.card.kind === "news") return t(COPY.promos.newsBadge);
    const pct = props.card.promotion.discountPercent;
    if (pct !== undefined && pct > 0) {
      return locale() === "en"
        ? `${t(COPY.promos.promoBadge)} · ${pct}% OFF`
        : `${t(COPY.promos.promoBadge)} · -${pct}%`;
    }
    return t(COPY.promos.promoMonthlyBadge);
  };

  const cartItemId = () => {
    if (props.card.kind !== "promotion") return props.card.news.id;
    return props.card.promotion.targetId ?? props.card.promotion.id;
  };
  const isInCart = () => items().some((item) => item.id === cartItemId());

  const handleAddPromoToCart = () => {
    if (props.card.kind !== "promotion") return;
    const promo = props.card.promotion;
    if (promo.price === undefined) return;
    addItem({
      id: promo.targetId ?? promo.id,
      kind: promo.targetKind ?? "treatment",
      title: {
        es: promo.title,
        en: getLocalizedPromotionTitle(promo, "en"),
      },
      subtitle: {
        es: promo.discountPercent
          ? `${COPY.promos.promoBadge.es} · -${promo.discountPercent}%`
          : COPY.promos.promoMonthlyBadge.es,
        en: promo.discountPercent
          ? `${COPY.promos.promoBadge.en} · ${promo.discountPercent}% OFF`
          : COPY.promos.promoMonthlyBadge.en,
      },
      price: promo.price,
      image: imgSrc(),
    });
  };

  const cardSpanClass = () =>
    resolveHighlightCardSpanClass({
      card: props.card,
      totalCards: props.totalCards,
      hasPromoAndNewsPair: props.hasPromoAndNewsPair,
    });

  return (
    <article
      class={`group relative flex flex-col justify-end overflow-hidden rounded-3xl bg-[#111111] text-white shadow-sm ${cardSpanClass()}`}
    >
      <img
        src={imgSrc()}
        alt={title()}
        loading="lazy"
        decoding="async"
        onError={() => {
          if (imgSrc() !== props.card.fallbackImage) {
            setImgSrc(props.card.fallbackImage);
          }
        }}
        class="card-photo-zoom absolute inset-0 h-full w-full object-cover"
      />
      <div class="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />

      <div class="relative z-10 p-6">
        <span class="inline-block rounded-full bg-[#d3ff00] px-3 py-1 text-[11px] font-bold tracking-wide text-[#111111] uppercase">
          {badgeLabel()}
        </span>

        <button
          type="button"
          onClick={() => props.onOpenDetail(props.card)}
          class="mt-3 block w-full cursor-pointer text-left focus:outline-none"
        >
          <h3
            class={`font-display font-bold uppercase transition-colors group-hover:text-[#d3ff00] ${
              props.card.featured ? "text-2xl md:text-3xl" : "text-xl"
            }`}
          >
            {title()}
          </h3>
          <Show when={excerpt()}>
            <p class="mt-2 line-clamp-2 text-sm text-stone-300">{excerpt()}</p>
          </Show>
        </button>

        <HighlightCardFooter
          card={props.card}
          isInCart={isInCart()}
          onOpenDetail={(card) => props.onOpenDetail(card)}
          onAddPromoToCart={handleAddPromoToCart}
        />
      </div>
    </article>
  );
}

function DesktopHighlightsContent(props: { onOpenDetail: (item: HomeHighlightCardItem) => void }) {
  const { t } = useLocale();
  const { addItem, items } = useCart();
  const highlightsStore = useHomeHighlights();

  const cards = () => buildHomeHighlightCards(highlightsStore.highlights());
  const isInCart = (id: string) => items().some((item) => item.id === id);
  const hasPromoAndNewsPair = () =>
    cards().length === 2 && cards()[0]?.kind === "promotion" && cards()[1]?.kind === "news";

  const multiCardContainerClass =
    "-mx-2 mt-8 flex snap-x snap-mandatory scroll-px-2 [scrollbar-width:none] gap-3 overflow-x-auto overscroll-x-contain px-2 pb-2 sm:mx-0 sm:grid sm:grid-cols-1 sm:gap-6 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-12 [&::-webkit-scrollbar]:hidden";

  return (
    <Show
      when={cards().length > 0}
      fallback={
        <div class={multiCardContainerClass}>
          <For each={PROMO_ITEMS}>
            {(promo) => (
              <article
                class={`group relative flex w-[86vw] max-w-[360px] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-3xl bg-[#111111] text-white shadow-sm sm:w-auto sm:max-w-none sm:shrink ${
                  promo.featured
                    ? "min-h-96 sm:min-h-104 lg:col-span-6"
                    : "min-h-96 sm:min-h-88 lg:col-span-3"
                }`}
              >
                <img
                  src={promo.image}
                  alt={t(promo.title)}
                  loading="lazy"
                  decoding="async"
                  class="card-photo-zoom absolute inset-0 h-full w-full object-cover"
                />
                <div class="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />

                <div class="relative z-10 p-6">
                  <span class="inline-block rounded-full bg-[#d3ff00] px-3 py-1 text-[11px] font-bold tracking-wide text-[#111111] uppercase">
                    {t(promo.tag)}
                  </span>
                  <h3
                    class={`font-display mt-3 font-bold uppercase ${
                      promo.featured ? "text-2xl md:text-3xl" : "text-xl"
                    }`}
                  >
                    {t(promo.title)}
                  </h3>
                  <p class="mt-2 line-clamp-2 text-sm text-stone-300">{t(promo.subtitle)}</p>

                  <div class="mt-5 flex items-center justify-between gap-3 border-t border-white/15 pt-4">
                    <div class="flex items-baseline gap-2">
                      <span class="font-display text-2xl font-bold text-white tabular-nums">
                        {formatEuroPrice(promo.price)}
                      </span>
                      <Show when={promo.originalPrice}>
                        {(orig) => (
                          <span class="text-sm text-stone-400 tabular-nums line-through">
                            {formatEuroPrice(orig())}
                          </span>
                        )}
                      </Show>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        addItem({
                          id: promo.id,
                          kind: "treatment",
                          title: promo.title,
                          subtitle: promo.tag,
                          price: promo.price,
                          image: promo.image,
                        })
                      }
                      class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
                    >
                      {isInCart(promo.id) ? t(COPY.shop.added) : t(COPY.promos.bookOrAdd)}
                    </button>
                  </div>
                </div>
              </article>
            )}
          </For>
        </div>
      }
    >
      <div
        class={
          cards().length > 1
            ? multiCardContainerClass
            : "mt-8 grid grid-cols-1 gap-3 sm:gap-6 lg:grid-cols-12"
        }
      >
        <For each={cards()}>
          {(card, index) => (
            <HighlightCard
              card={card}
              index={index()}
              totalCards={cards().length}
              hasPromoAndNewsPair={hasPromoAndNewsPair()}
              onOpenDetail={(item) => props.onOpenDetail(item)}
            />
          )}
        </For>
      </div>
    </Show>
  );
}

/** Displays the home page "Promociones y novedades" bento grid driven by active DB promotions and latest news. */
export function DesktopHighlightsSection(props: DesktopHighlightsSectionProps) {
  const { locale, t } = useLocale();
  const [selectedCard, setSelectedCard] = createSignal<HomeHighlightCardItem | null>(null);

  return (
    <section id="promotions" class="mx-auto max-w-7xl px-2 py-20 sm:px-6 xl:px-8">
      <div class="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
            {t(COPY.promos.eyebrow)}
          </p>
          <h2 class="font-display mt-2 text-3xl font-bold tracking-tight uppercase md:text-4xl">
            {t(COPY.promos.title)}
          </h2>
        </div>
        <a
          href={getNewsBasePath(locale())}
          class="text-sm font-semibold text-[#111111] underline decoration-[#56ab29] decoration-2 underline-offset-4 hover:text-[#36671b]"
        >
          {t(COPY.promos.viewAll)} →
        </a>
      </div>

      <Suspense
        fallback={
          <div class="mt-8 grid grid-cols-1 gap-3 sm:gap-6 lg:grid-cols-12">
            <div class="min-h-104 animate-pulse rounded-3xl bg-black/10 lg:col-span-6" />
            <div class="min-h-88 animate-pulse rounded-3xl bg-black/10 lg:col-span-3" />
            <div class="min-h-88 animate-pulse rounded-3xl bg-black/10 lg:col-span-3" />
          </div>
        }
      >
        <DesktopHighlightsContent onOpenDetail={(item) => setSelectedCard(item)} />
      </Suspense>

      <HighlightDetailModal
        card={selectedCard()}
        onClose={() => setSelectedCard(null)}
        onBookClick={props.onBookClick}
      />
    </section>
  );
}
