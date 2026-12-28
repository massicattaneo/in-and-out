import type { Locale } from "@in-and-out/customer-ui/desktop/i18n";
import { formatEuroPrice } from "@in-and-out/customer-ui/desktop/treatmentHelpers";
import { AiAppleIcon } from "@in-and-out/ui";
import { For, Show, type Accessor } from "solid-js";
import { resolveAiCardPhoto, type AiChatCard } from "../aiChatTypes";

export interface AiCardsCarouselProps {
  cards: AiChatCard[];
  apiBaseUrl: string;
  locale: Locale;
  isEn: boolean;
  addedIds: Accessor<Record<string, boolean>>;
  onNavigate: (href: string) => void;
  onAddToCart: (card: AiChatCard) => void;
}

const KIND_BADGE_LABELS: Record<Locale, Record<AiChatCard["kind"], string>> = {
  en: {
    treatment: "Treatment",
    product: "Product",
    bonus: "Bonus Pack",
    center: "Center",
    beautyParty: "Beauty Party",
  },
  es: {
    treatment: "Tratamiento",
    product: "Producto",
    bonus: "Bono",
    center: "Centro",
    beautyParty: "Beauty Party",
  },
};

function AiCardThumbnail(props: { card: AiChatCard; apiBaseUrl: string }) {
  const imgSrc = () => resolveAiCardPhoto(props.card.photo, props.apiBaseUrl);

  return (
    <Show
      when={imgSrc()}
      fallback={
        <div class="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-[#1c2e16]/8 bg-[#ebf5e6] text-[#2d6912]">
          <Show when={props.card.kind === "center"} fallback={<AiAppleIcon class="h-8 w-8" />}>
            <svg
              class="h-6 w-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10Z" />
              <circle cx="12" cy="11" r="2" />
            </svg>
          </Show>
        </div>
      }
    >
      {(src) => (
        <img
          src={src()}
          alt={props.card.title}
          loading="lazy"
          class="h-16 w-16 shrink-0 rounded-xl object-cover"
        />
      )}
    </Show>
  );
}

function AiCardPriceRow(props: { card: AiChatCard; isEn: boolean }) {
  return (
    <div class="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
      <Show when={props.card.price != null}>
        <span class="font-bold text-[#2d6912]">{formatEuroPrice(props.card.price!)}</span>
      </Show>
      <Show when={props.card.originalPrice != null}>
        <span class="text-[#708469] line-through">
          {formatEuroPrice(props.card.originalPrice!)}
        </span>
      </Show>
      <Show when={props.card.priceRequiresAuth}>
        <span class="text-[#4a6142] italic">
          {props.isEn ? "Sign in for price" : "Inicia sesión para ver precio"}
        </span>
      </Show>
      <Show when={props.card.durationMinutes}>
        {(mins) => <span class="text-[#4a6142]">· {mins()} min</span>}
      </Show>
    </div>
  );
}

function AiCardActions(props: {
  card: AiChatCard;
  isEn: boolean;
  isAdded: boolean;
  onNavigate: (href: string) => void;
  onAddToCart: (card: AiChatCard) => void;
}) {
  const addButtonLabel = () => {
    if (props.isAdded) {
      return props.isEn ? "Added ✓" : "Añadido ✓";
    }
    return props.isEn ? "Add to bag" : "Añadir";
  };

  return (
    <div class="flex items-center gap-2 border-t border-[#1c2e16]/8 bg-[#f5faf2]/90 px-3.5 py-2.5">
      <button
        type="button"
        onClick={() => props.onNavigate(props.card.href)}
        class="flex-1 cursor-pointer rounded-lg border border-[#1c2e16]/14 bg-white px-2.5 py-1.5 text-center text-xs font-medium text-[#142010] transition-colors hover:border-[#56ab29]/50 hover:bg-[#eff7ec]"
      >
        {props.isEn ? "View" : "Ver detalle"}
      </button>

      <Show when={props.card.bookingHref}>
        {(bookingUrl) => (
          <button
            type="button"
            onClick={() => props.onNavigate(bookingUrl())}
            class="flex-1 cursor-pointer rounded-lg bg-[#56ab29] px-2.5 py-1.5 text-center text-xs font-semibold text-white transition-colors hover:bg-[#3f821c]"
          >
            {props.isEn ? "Book" : "Reservar"}
          </button>
        )}
      </Show>

      <Show when={props.card.canAddToCart && props.card.cartItem}>
        <button
          type="button"
          onClick={() => props.onAddToCart(props.card)}
          class={`flex-1 cursor-pointer rounded-lg px-2.5 py-1.5 text-center text-xs font-semibold transition-colors ${
            props.isAdded
              ? "bg-[#2d6912] text-white"
              : "bg-[#56ab29] text-white hover:bg-[#3f821c]"
          }`}
        >
          {addButtonLabel()}
        </button>
      </Show>
    </div>
  );
}

function AiCatalogCard(props: {
  card: AiChatCard;
  cardIndex: number;
  isMulti: boolean;
  apiBaseUrl: string;
  locale: Locale;
  isEn: boolean;
  isAdded: boolean;
  onNavigate: (href: string) => void;
  onAddToCart: (card: AiChatCard) => void;
}) {
  return (
    <div
      class={`ai-stagger-item flex flex-col justify-between overflow-hidden rounded-2xl border border-[#1c2e16]/12 bg-white/92 shadow-[0_8px_24px_rgba(20,32,16,0.08)] backdrop-blur-md transition-all hover:border-[#56ab29]/55 hover:shadow-[0_10px_28px_rgba(45,105,18,0.14)] ${
        props.isMulti ? "w-[272px] shrink-0 snap-start sm:w-[300px]" : "w-full max-w-sm"
      }`}
      style={{ "animation-delay": `${40 + props.cardIndex * 85}ms` }}
    >
      <div class="flex gap-3 p-3.5">
        <AiCardThumbnail card={props.card} apiBaseUrl={props.apiBaseUrl} />
        <div class="min-w-0 flex-1">
          <span class="inline-block rounded-md bg-[#e6f3de] px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#2d6912] uppercase">
            {KIND_BADGE_LABELS[props.locale][props.card.kind]}
          </span>
          <h3 class="mt-1 truncate text-sm font-semibold text-[#142010]">{props.card.title}</h3>
          <p class="truncate text-xs text-[#4a6142]">{props.card.subtitle}</p>
          <AiCardPriceRow card={props.card} isEn={props.isEn} />
        </div>
      </div>

      <AiCardActions
        card={props.card}
        isEn={props.isEn}
        isAdded={props.isAdded}
        onNavigate={(href) => props.onNavigate(href)}
        onAddToCart={(card) => props.onAddToCart(card)}
      />
    </div>
  );
}

/** Horizontal snap carousel displaying recommended catalog items returned by AI Mode. */
export function AiCardsCarousel(props: AiCardsCarouselProps) {
  let trackRef: HTMLDivElement | undefined;
  const isMulti = () => props.cards.length > 1;

  const scrollTrack = (direction: -1 | 1) => {
    trackRef?.scrollBy({ left: direction * 312, behavior: "smooth" });
  };

  return (
    <div class="mt-4 w-full pl-0 sm:pl-5">
      <Show when={isMulti()}>
        <div
          class="ai-stagger-item mb-2 flex items-center justify-between px-1"
          style={{ "animation-delay": "20ms" }}
        >
          <span class="text-[11px] font-medium tracking-wide text-[#3b5233]">
            {props.cards.length} {props.isEn ? "recommendations" : "recomendaciones"}
          </span>
          <div class="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              onClick={() => scrollTrack(-1)}
              aria-label={props.isEn ? "Scroll left" : "Desplazar izquierda"}
              class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#1c2e16]/12 bg-white/80 text-[#283823] transition-colors hover:border-[#56ab29]/50 hover:bg-white hover:text-[#142010]"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => scrollTrack(1)}
              aria-label={props.isEn ? "Scroll right" : "Desplazar derecha"}
              class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#1c2e16]/12 bg-white/80 text-[#283823] transition-colors hover:border-[#56ab29]/50 hover:bg-white hover:text-[#142010]"
            >
              ›
            </button>
          </div>
        </div>
      </Show>

      <div
        ref={trackRef}
        class={
          isMulti()
            ? "flex snap-x snap-mandatory [scrollbar-width:thin] [scrollbar-color:rgba(86,171,41,0.35)_transparent] gap-3 overflow-x-auto pb-2"
            : "flex"
        }
      >
        <For each={props.cards}>
          {(card, cardIdx) => (
            <AiCatalogCard
              card={card}
              cardIndex={cardIdx()}
              isMulti={isMulti()}
              apiBaseUrl={props.apiBaseUrl}
              locale={props.locale}
              isEn={props.isEn}
              isAdded={Boolean(props.addedIds()[`${card.kind}:${card.id}`])}
              onNavigate={(href) => props.onNavigate(href)}
              onAddToCart={(targetCard) => props.onAddToCart(targetCard)}
            />
          )}
        </For>
      </div>
    </div>
  );
}
