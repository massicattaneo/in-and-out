import { createEffect, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useCart } from "./cartStore";
import {
  extractHighlightBody,
  formatHighlightDate,
  getLocalizedNewsDescription,
  getLocalizedNewsTitle,
  getLocalizedPromotionDescription,
  getLocalizedPromotionTitle,
  resolveHighlightImage,
  type HomeHighlightCardItem,
} from "./highlightHelpers";
import { COPY, useLocale } from "./i18n";
import { formatEuroPrice, getTreatmentsBasePath } from "./treatmentHelpers";

export interface HighlightDetailModalProps {
  card: HomeHighlightCardItem | null;
  onClose: () => void;
  onBookClick?: (context?: string) => void;
}

/** Accessible detail modal shared between the home highlights section and the infinite news archive page. */
export function HighlightDetailModal(props: HighlightDetailModalProps) {
  const { locale, t } = useLocale();
  const { addItem, items } = useCart();
  const platform = useCustomerPlatform();

  onMount(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && props.card) {
        props.onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    onCleanup(() => window.removeEventListener("keydown", handleKeyDown));
  });

  return (
    <Show when={props.card}>
      {(activeCard) => {
        const card = () => activeCard();
        const title = () =>
          card().kind === "promotion"
            ? getLocalizedPromotionTitle(
                (card() as Extract<HomeHighlightCardItem, { kind: "promotion" }>).promotion,
                locale(),
              )
            : getLocalizedNewsTitle(
                (card() as Extract<HomeHighlightCardItem, { kind: "news" }>).news,
                locale(),
              );
        const rawDesc = () =>
          card().kind === "promotion"
            ? getLocalizedPromotionDescription(
                (card() as Extract<HomeHighlightCardItem, { kind: "promotion" }>).promotion,
                locale(),
              )
            : getLocalizedNewsDescription(
                (card() as Extract<HomeHighlightCardItem, { kind: "news" }>).news,
                locale(),
              );
        const rawPhoto = () =>
          card().kind === "promotion"
            ? (card() as Extract<HomeHighlightCardItem, { kind: "promotion" }>).promotion.photo
            : (card() as Extract<HomeHighlightCardItem, { kind: "news" }>).news.photo;
        const resolvedSrc = () =>
          resolveHighlightImage(rawPhoto(), card().kind, 0, platform().apiBaseUrl);
        const [imgSrc, setImgSrc] = createSignal(resolvedSrc());

        createEffect(() => {
          setImgSrc(resolvedSrc());
        });

        const body = () => extractHighlightBody(rawDesc());

        const badgeLabel = () => {
          const current = card();
          if (current.kind === "news") return t(COPY.promos.newsBadge);
          const pct = current.promotion.discountPercent;
          if (pct !== undefined && pct > 0) {
            return locale() === "en"
              ? `${t(COPY.promos.promoBadge)} · ${pct}% OFF`
              : `${t(COPY.promos.promoBadge)} · -${pct}%`;
          }
          return t(COPY.promos.promoMonthlyBadge);
        };

        const targetCartId = () => {
          const current = card();
          return current.kind === "promotion"
            ? (current.promotion.targetId ?? current.promotion.id)
            : current.news.id;
        };
        const inCart = () => items().some((item) => item.id === targetCartId());

        return (
          <div
            class="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label={title()}
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                props.onClose();
              }
            }}
          >
            <div class="relative max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white text-[#111111] shadow-2xl">
              <button
                type="button"
                aria-label={t(COPY.promos.closeModal)}
                onClick={() => props.onClose()}
                class="absolute top-4 right-4 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-black/70 text-sm font-bold text-white transition-colors hover:bg-black"
              >
                ✕
              </button>

              <div class="relative aspect-[16/9] w-full overflow-hidden bg-[#111111]">
                <img
                  src={imgSrc()}
                  alt={title()}
                  onError={() => {
                    if (imgSrc() !== card().fallbackImage) {
                      setImgSrc(card().fallbackImage);
                    }
                  }}
                  class="h-full w-full object-cover"
                />
                <div class="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                <div class="absolute bottom-4 left-6 flex flex-wrap items-center gap-2">
                  <span class="rounded-full bg-[#d3ff00] px-3 py-1 text-[11px] font-bold tracking-wide text-[#111111] uppercase">
                    {badgeLabel()}
                  </span>
                  <span class="rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white backdrop-blur-xs">
                    {(() => {
                      const current = card();
                      return current.kind === "promotion"
                        ? `${t(COPY.promos.validUntil)} ${formatHighlightDate(current.promotion.to, locale())}`
                        : formatHighlightDate(current.news.date, locale());
                    })()}
                  </span>
                </div>
              </div>

              <div class="p-6 md:p-8">
                <h3 class="font-display text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
                  {title()}
                </h3>

                <Show
                  when={(() => {
                    const current = card();
                    return current.kind === "promotion" && current.promotion.price !== undefined
                      ? current.promotion
                      : null;
                  })()}
                >
                  {(promo) => (
                    <div class="mt-3 flex items-baseline gap-2.5">
                      <span class="font-display text-2xl font-bold text-[#36671b] tabular-nums">
                        {formatEuroPrice(promo().price!)}
                      </span>
                      <Show when={promo().originalPrice}>
                        {(orig) => (
                          <span class="text-sm text-[#7d7d7d] tabular-nums line-through">
                            {formatEuroPrice(orig())}
                          </span>
                        )}
                      </Show>
                    </div>
                  )}
                </Show>

                <Show when={body().paragraphs.length > 0}>
                  <div class="mt-4 space-y-3 text-sm leading-relaxed text-stone-700">
                    <For each={body().paragraphs}>{(para) => <p>{para}</p>}</For>
                  </div>
                </Show>

                <Show when={body().links.length > 0}>
                  <div class="mt-5 flex flex-wrap gap-2">
                    <For each={body().links}>
                      {(link) => (
                        <a
                          href={link.href}
                          target={link.external ? "_blank" : undefined}
                          rel={link.external ? "noopener noreferrer" : undefined}
                          class="inline-flex items-center gap-1.5 rounded-xl border border-black/15 px-3.5 py-2 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:text-[#36671b]"
                        >
                          <span>{link.label}</span>
                          <span aria-hidden="true">→</span>
                        </a>
                      )}
                    </For>
                  </div>
                </Show>

                <div class="mt-7 flex flex-wrap items-center justify-end gap-3 border-t border-black/10 pt-5">
                  <a
                    href={getTreatmentsBasePath(locale())}
                    class="inline-flex min-h-10 items-center justify-center rounded-xl border border-black/15 px-4 py-2 text-xs font-semibold text-[#111111] transition-colors hover:bg-stone-100"
                  >
                    {t(COPY.promos.exploreTreatments)}
                  </a>
                  <Show
                    when={(() => {
                      const current = card();
                      return current.kind === "promotion" && current.promotion.price !== undefined
                        ? current.promotion
                        : null;
                    })()}
                    fallback={
                      <button
                        type="button"
                        onClick={() => {
                          const current = card();
                          props.onClose();
                          props.onBookClick?.(
                            current.kind === "promotion"
                              ? (current.promotion.targetId ?? current.promotion.id)
                              : current.news.id,
                          );
                        }}
                        class="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl bg-[#56ab29] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
                      >
                        {t(COPY.promos.bookAppointment)}
                      </button>
                    }
                  >
                    {(promo) => (
                      <button
                        type="button"
                        onClick={() => {
                          const currentPromo = promo();
                          addItem({
                            id: currentPromo.targetId ?? currentPromo.id,
                            kind: currentPromo.targetKind ?? "treatment",
                            title: {
                              es: currentPromo.title,
                              en: getLocalizedPromotionTitle(currentPromo, "en"),
                            },
                            subtitle: {
                              es: currentPromo.discountPercent
                                ? `${COPY.promos.promoBadge.es} · -${currentPromo.discountPercent}%`
                                : COPY.promos.promoMonthlyBadge.es,
                              en: currentPromo.discountPercent
                                ? `${COPY.promos.promoBadge.en} · ${currentPromo.discountPercent}% OFF`
                                : COPY.promos.promoMonthlyBadge.en,
                            },
                            price: currentPromo.price!,
                            image: imgSrc(),
                          });
                          props.onClose();
                        }}
                        class="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl bg-[#56ab29] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
                      >
                        {inCart() ? t(COPY.shop.added) : t(COPY.promos.bookOrAdd)}
                      </button>
                    )}
                  </Show>
                </div>
              </div>
            </div>
          </div>
        );
      }}
    </Show>
  );
}
