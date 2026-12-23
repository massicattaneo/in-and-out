import { createMemo, For, Show } from "solid-js";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { useAuth } from "../authStore";
import { useBeautyParties } from "../beautyPartiesStore";
import { useBonuses } from "../bonusesStore";
import { useCart } from "../cartStore";
import { useHomeHighlights } from "../homeHighlightsStore";
import { COPY, useLocale } from "../i18n";
import { useProducts } from "../productsStore";
import { formatEuroPrice, getPhotosBasePath, getPriceListBasePath } from "../treatmentHelpers";
import { useTreatments } from "../treatmentsStore";
import {
  buildHeaderSearchHits,
  findFallbackCartItem,
  HEADER_SEARCH_QUICK_TAGS,
  type HeaderSearchHit,
} from "./headerSearch";

export interface HeaderSearchPanelProps {
  open: boolean;
  query: string;
  onQueryChange: (next: string) => void;
  onClose: () => void;
  inputRef: (el: HTMLInputElement) => void;
}

function HeaderSearchHitBody(props: { hit: HeaderSearchHit }) {
  return (
    <>
      <img
        src={props.hit.image}
        alt={props.hit.title}
        class="h-12 w-12 shrink-0 rounded-xl object-cover"
      />
      <div class="min-w-0 flex-1">
        <div class="truncate text-sm font-medium text-white">{props.hit.title}</div>
        <div class="text-xs text-stone-400">{props.hit.meta}</div>
      </div>
      <Show when={props.hit.price !== undefined}>
        <span class="shrink-0 text-sm font-semibold text-[#d3ff00] tabular-nums">
          {formatEuroPrice(props.hit.price!)}
        </span>
      </Show>
    </>
  );
}

function HeaderSearchSuggestions(props: {
  open: boolean;
  onSelectTag: (label: string) => void;
  onNavigateShortcut: () => void;
}) {
  const { locale, t } = useLocale();
  const shortcutClass =
    "group relative inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#d3ff00]/45 bg-[#d3ff00]/12 px-3 py-1 text-xs font-bold tracking-wide text-[#d3ff00] uppercase transition-all duration-200 hover:border-[#d3ff00] hover:bg-[#d3ff00]/22 hover:shadow-[0_0_16px_rgba(211,255,0,0.22)]";

  return (
    <div class="mt-3 space-y-2.5">
      <div class="flex flex-wrap items-center gap-2">
        <span class="mr-1 text-xs font-medium text-stone-400">
          {t(COPY.nav.searchSuggestions)}:
        </span>
        <For each={HEADER_SEARCH_QUICK_TAGS}>
          {(tag) => (
            <button
              type="button"
              tabIndex={props.open ? 0 : -1}
              onClick={() => props.onSelectTag(t(tag))}
              class="cursor-pointer rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-stone-200 transition-colors hover:border-[#56ab29] hover:bg-[#56ab29]/20 hover:text-white"
            >
              {t(tag)}
            </button>
          )}
        </For>
      </div>

      <div class="flex flex-wrap items-center gap-2 border-t border-white/8 pt-2.5">
        <a
          href={getPhotosBasePath(locale())}
          tabIndex={props.open ? 0 : -1}
          onClick={() => props.onNavigateShortcut()}
          class={shortcutClass}
        >
          <span class="relative flex h-1.5 w-1.5">
            <span class="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-[#d3ff00]" />
            <span class="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#d3ff00]" />
          </span>
          <span>{t(COPY.nav.gallery)}</span>
        </a>

        <a
          href={getPriceListBasePath(locale())}
          tabIndex={props.open ? 0 : -1}
          onClick={() => props.onNavigateShortcut()}
          class={shortcutClass}
        >
          <span class="relative flex h-1.5 w-1.5">
            <span class="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-[#d3ff00]" />
            <span class="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#d3ff00]" />
          </span>
          <span>{t(COPY.nav.priceList)}</span>
        </a>
      </div>
    </div>
  );
}

function HeaderSearchResults(props: {
  hits: HeaderSearchHit[];
  query: string;
  onSelectHit: (hit: HeaderSearchHit) => void;
  onNavigateHit: () => void;
}) {
  const { t } = useLocale();
  const cardClass =
    "flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-2.5 text-left transition-colors hover:border-[#56ab29]/60 hover:bg-white/10";

  return (
    <div class="mt-4">
      <Show
        when={props.hits.length > 0}
        fallback={
          <p class="py-3 text-sm text-stone-400">
            {t(COPY.nav.searchEmpty)} “{props.query}”
          </p>
        }
      >
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <For each={props.hits}>
            {(hit) => (
              <Show
                when={hit.href}
                fallback={
                  <button
                    type="button"
                    onClick={() => props.onSelectHit(hit)}
                    class={`${cardClass} cursor-pointer`}
                  >
                    <HeaderSearchHitBody hit={hit} />
                  </button>
                }
              >
                {(href) => (
                  <a href={href()} onClick={() => props.onNavigateHit()} class={cardClass}>
                    <HeaderSearchHitBody hit={hit} />
                  </a>
                )}
              </Show>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}

/** Full-width expanding catalog search drawer integrated inside the desktop header. */
export function HeaderSearchPanel(props: HeaderSearchPanelProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const { addItem } = useCart();
  const { treatments } = useTreatments();
  const { products } = useProducts();
  const { bonuses } = useBonuses();
  const { beautyParties } = useBeautyParties();
  const { highlights } = useHomeHighlights();
  const platform = useCustomerPlatform();

  let localInputRef: HTMLInputElement | undefined;

  const searchHits = createMemo<HeaderSearchHit[]>(() =>
    buildHeaderSearchHits({
      query: props.query,
      locale: locale(),
      t,
      treatments: treatments(),
      highlights: highlights(),
      products: products(),
      bonuses: bonuses(),
      beautyParties: beautyParties(),
      authenticated: auth.authenticated(),
      apiBaseUrl: platform().apiBaseUrl,
    }),
  );

  const resetAndClose = () => {
    props.onClose();
    props.onQueryChange("");
  };

  const handleSelectHit = (hit: HeaderSearchHit) => {
    resetAndClose();
    const fallbackItem = findFallbackCartItem(hit.id);
    if (fallbackItem) {
      addItem(fallbackItem);
    }
  };

  return (
    <div
      class={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
        props.open
          ? "grid-rows-[1fr] border-t border-white/10 opacity-100"
          : "pointer-events-none grid-rows-[0fr] opacity-0"
      }`}
      aria-hidden={!props.open}
    >
      <div class="overflow-hidden">
        <div class="mx-auto max-w-[1440px] px-2 py-4 sm:px-6 sm:py-5 xl:px-8">
          <div class="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/8 px-4 py-3 transition-colors focus-within:border-[#56ab29] focus-within:bg-white/12">
            <svg
              class="h-5 w-5 shrink-0 text-[#56ab29]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              ref={(el) => {
                localInputRef = el;
                props.inputRef(el);
              }}
              type="search"
              tabIndex={props.open ? 0 : -1}
              value={props.query}
              onInput={(e) => props.onQueryChange(e.currentTarget.value)}
              placeholder={t(COPY.nav.searchPlaceholder)}
              aria-label={t(COPY.nav.searchPlaceholder)}
              class="w-full bg-transparent text-sm text-white placeholder:text-stone-400 focus:outline-none md:text-base"
            />
            <Show when={props.query.trim().length > 0}>
              <button
                type="button"
                onClick={() => {
                  props.onQueryChange("");
                  localInputRef?.focus();
                }}
                class="shrink-0 cursor-pointer rounded-lg px-2 py-1 text-xs text-stone-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                ×
              </button>
            </Show>
            <button
              type="button"
              onClick={() => props.onClose()}
              aria-label={t(COPY.nav.searchClose)}
              class="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-stone-300 transition-colors hover:bg-white/15 hover:text-white"
            >
              <span>ESC</span>
            </button>
          </div>

          <Show
            when={props.query.trim().length > 0}
            fallback={
              <HeaderSearchSuggestions
                open={props.open}
                onSelectTag={(label) => {
                  props.onQueryChange(label);
                  localInputRef?.focus();
                }}
                onNavigateShortcut={resetAndClose}
              />
            }
          >
            <HeaderSearchResults
              hits={searchHits()}
              query={props.query}
              onSelectHit={handleSelectHit}
              onNavigateHit={resetAndClose}
            />
          </Show>
        </div>
      </div>
    </div>
  );
}
