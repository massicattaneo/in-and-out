import { AiAppleIcon, InOutLogo } from "@in-and-out/ui";
import { RouterContext } from "@solidjs/router";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
  Suspense,
  useContext,
} from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useAuth } from "./authStore";
import { useBeautyParties } from "./beautyPartiesStore";
import {
  getBeautyPartyHref,
  getLocalizedBeautyPartyDescription,
  getLocalizedBeautyPartyTitle,
  resolveBeautyPartyImage,
} from "./beautyPartyHelpers";
import { useBonuses } from "./bonusesStore";
import { useCart } from "./cartStore";
import {
  getCenterDisplayName,
  getCenterSectionHref,
  getCenterTodayHours,
  isCenterOpenToday,
} from "./centerHelpers";
import { useCenters } from "./centersStore";
import {
  formatHighlightExcerpt,
  getLocalizedNewsDescription,
  getLocalizedNewsTitle,
  getLocalizedPromotionDescription,
  getLocalizedPromotionTitle,
  getNewsHref,
  resolveHighlightImage,
} from "./highlightHelpers";
import { useHomeHighlights } from "./homeHighlightsStore";
import { COPY, useLocale } from "./i18n";
import { PROMO_ITEMS, SHOP_PRODUCTS } from "./mockCatalog";
import {
  getLocalizedProductBrand,
  getLocalizedProductCategory,
  getLocalizedProductTitle,
  getProductHref,
  getProductsBasePath,
  isProductPriceVisible,
  resolveProductImage,
} from "./productHelpers";
import { useProducts } from "./productsStore";
import {
  formatEuroPrice,
  getAccountBasePath,
  getBonusesBasePath,
  getBonusHref,
  getBookingHref,
  getGiftBasePath,
  getGiftCardBasePath,
  getLocaleBasePath,
  getLocalizedBonusDescription,
  getLocalizedBonusTitle,
  getLocalizedBonusTreatmentTitle,
  getLocalizedTreatmentDescription,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
  getLoginBasePath,
  getPhotosBasePath,
  getPriceListBasePath,
  getTreatmentHref,
  getTreatmentsBasePath,
  resolveBonusImage,
  resolveTreatmentImage,
} from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";
import { useLocaleSwitch } from "./useLocaleSwitch";

export interface DesktopHeaderProps {
  onBookClick?: () => void;
  onAccountClick?: () => void;
  aiModeAvailable?: boolean;
  aiModeOpen?: boolean;
  onAiModeToggle?: () => void;
}

interface SearchHit {
  id: string;
  title: string;
  meta: string;
  price?: number;
  image: string;
  href?: string;
  action: "navigate" | "add";
}

const QUICK_TAGS = [
  { es: "Hilo", en: "Threading" },
  { es: "Indiba", en: "Indiba" },
  { es: "Faciales", en: "Facials" },
  { es: "Natura Bissé", en: "Natura Bissé" },
] as const;

/** Sticky desktop header with centered single-line navigation and full-width expanding search bar. */
export function DesktopHeader(props: DesktopHeaderProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const { totalCount, openDrawer, addItem } = useCart();

  // Plain accessors (not createMemo) so SSR <Suspense> picks up resolved auth state.
  const accountHref = () =>
    auth.authenticated() ? getAccountBasePath(locale()) : getLoginBasePath(locale());
  const userInitials = () => {
    const u = auth.user();
    if (!u) return "";
    const parts = [u.name, u.surname].filter((p): p is string => Boolean(p?.trim()));
    if (parts.length >= 2) {
      return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
    }
    return (u.name.trim().slice(0, 2) || u.email.slice(0, 2)).toUpperCase();
  };
  const { centers, selectedCenterId, selectCenter } = useCenters();
  const { treatments } = useTreatments();
  const { products } = useProducts();
  const { bonuses } = useBonuses();
  const { beautyParties } = useBeautyParties();
  const { highlights } = useHomeHighlights();
  const platform = useCustomerPlatform();
  const switchLocale = useLocaleSwitch();
  const router = useContext(RouterContext);

  const [centersOpen, setCentersOpen] = createSignal(false);
  const [searchOpen, setSearchOpen] = createSignal(false);
  const [searchQuery, setSearchQuery] = createSignal("");

  let headerRef: HTMLElement | undefined;
  let centersRef: HTMLDivElement | undefined;
  let searchInputRef: HTMLInputElement | undefined;
  let navRef: HTMLElement | undefined;

  type NavKey = "treatments" | "bonuses" | "shop" | "gift";
  const navItemRefs: Partial<Record<NavKey, HTMLAnchorElement>> = {};
  const [navPill, setNavPill] = createSignal<{
    left: number;
    width: number;
    visible: boolean;
    animate: boolean;
  }>({ left: 0, width: 0, visible: false, animate: false });

  const matchesBasePath = (pathname: string, base: string) =>
    pathname === base || pathname.startsWith(`${base}/`);

  const activeNavKey = createMemo<NavKey | null>(() => {
    const pathname = router?.location.pathname ?? "";
    if (
      matchesBasePath(pathname, getTreatmentsBasePath("es")) ||
      matchesBasePath(pathname, getTreatmentsBasePath("en"))
    ) {
      return "treatments";
    }
    if (
      matchesBasePath(pathname, getBonusesBasePath("es")) ||
      matchesBasePath(pathname, getBonusesBasePath("en"))
    ) {
      return "bonuses";
    }
    if (
      matchesBasePath(pathname, getProductsBasePath("es")) ||
      matchesBasePath(pathname, getProductsBasePath("en"))
    ) {
      return "shop";
    }
    if (
      matchesBasePath(pathname, getGiftBasePath("es")) ||
      matchesBasePath(pathname, getGiftBasePath("en")) ||
      matchesBasePath(pathname, getGiftCardBasePath("es")) ||
      matchesBasePath(pathname, getGiftCardBasePath("en"))
    ) {
      return "gift";
    }
    return null;
  });

  const measureNavPill = (allowAnimate: boolean) => {
    if (isServer) return;
    const key = activeNavKey();
    const el = key ? navItemRefs[key] : undefined;
    if (!key || !el || !navRef) {
      setNavPill((prev) =>
        prev.visible ? { ...prev, visible: false, animate: allowAnimate } : prev,
      );
      return;
    }
    const left = el.offsetLeft;
    const width = el.offsetWidth;
    setNavPill((prev) => ({
      left,
      width,
      visible: true,
      animate: allowAnimate && prev.visible,
    }));
  };

  createEffect(() => {
    const _key = activeNavKey();
    const _loc = locale();
    void _key;
    void _loc;
    if (isServer) return;
    requestAnimationFrame(() => measureNavPill(true));
  });

  onMount(() => {
    if (isServer) return;
    measureNavPill(false);
    const onResize = () => measureNavPill(false);
    window.addEventListener("resize", onResize);
    onCleanup(() => window.removeEventListener("resize", onResize));
  });

  onMount(() => {
    if (isServer) return;
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (centersRef && !centersRef.contains(target)) {
        setCentersOpen(false);
      }
      if (headerRef && !headerRef.contains(target)) {
        setSearchOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setCentersOpen(false);
        setSearchOpen(false);
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCentersOpen(false);
        setSearchOpen(true);
        queueMicrotask(() => searchInputRef?.focus());
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    onCleanup(() => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
    });
  });

  const toggleSearch = () => {
    setCentersOpen(false);
    setSearchOpen((prev) => {
      const next = !prev;
      if (next) {
        queueMicrotask(() => searchInputRef?.focus());
      }
      return next;
    });
  };

  const searchHits = createMemo<SearchHit[]>(() => {
    const query = searchQuery().trim().toLowerCase();
    if (!query) return [];

    const currentLocale = locale();
    const treatmentHits: SearchHit[] = treatments()
      .filter((tr) => {
        const title = getLocalizedTreatmentTitle(tr, currentLocale).toLowerCase();
        const type = getLocalizedTreatmentType(tr, currentLocale).toLowerCase();
        const desc = getLocalizedTreatmentDescription(tr, currentLocale).toLowerCase();
        return (
          title.includes(query) ||
          type.includes(query) ||
          desc.includes(query) ||
          tr.title.toLowerCase().includes(query) ||
          tr.type.toLowerCase().includes(query)
        );
      })
      .map((tr) => ({
        id: tr.id,
        title: getLocalizedTreatmentTitle(tr, currentLocale),
        meta: `${getLocalizedTreatmentType(tr, currentLocale)} · ${tr.averageDuration} ${t(COPY.categories.durationMin)}`,
        price: tr.promoPrice ?? tr.price,
        image: resolveTreatmentImage(tr),
        href: getTreatmentHref(tr, treatments(), currentLocale),
        action: "navigate",
      }));

    const liveHighlights = highlights();
    const hasLiveHighlights =
      liveHighlights.promotions.length > 0 || liveHighlights.news.length > 0;
    const promoHits: SearchHit[] = hasLiveHighlights
      ? [
          ...liveHighlights.promotions
            .filter((promo) => {
              const title = getLocalizedPromotionTitle(promo, currentLocale);
              const excerpt = formatHighlightExcerpt(
                getLocalizedPromotionDescription(promo, currentLocale),
                title,
              ).toLowerCase();
              const esExcerpt = formatHighlightExcerpt(
                promo.description,
                promo.title,
              ).toLowerCase();
              return (
                title.toLowerCase().includes(query) ||
                promo.title.toLowerCase().includes(query) ||
                excerpt.includes(query) ||
                esExcerpt.includes(query)
              );
            })
            .map((promo) => ({
              id: promo.id,
              title: getLocalizedPromotionTitle(promo, currentLocale),
              meta: promo.discountPercent
                ? `${t(COPY.promos.promoBadge)} · -${promo.discountPercent}%`
                : t(COPY.promos.promoMonthlyBadge),
              price: promo.price,
              image: resolveHighlightImage(promo.photo, "promotion", 0, platform().apiBaseUrl),
              href: `${getLocaleBasePath(currentLocale)}#promotions`,
              action: "navigate" as const,
            })),
          ...liveHighlights.news
            .filter((item) => {
              const title = getLocalizedNewsTitle(item, currentLocale);
              const excerpt = formatHighlightExcerpt(
                getLocalizedNewsDescription(item, currentLocale),
                title,
              ).toLowerCase();
              const esExcerpt = formatHighlightExcerpt(item.description, item.title).toLowerCase();
              return (
                title.toLowerCase().includes(query) ||
                item.title.toLowerCase().includes(query) ||
                excerpt.includes(query) ||
                esExcerpt.includes(query)
              );
            })
            .map((item, idx) => ({
              id: item.id,
              title: getLocalizedNewsTitle(item, currentLocale),
              meta: t(COPY.promos.newsBadge),
              image: resolveHighlightImage(item.photo, "news", idx, platform().apiBaseUrl),
              href: getNewsHref(item, currentLocale, liveHighlights.news),
              action: "navigate" as const,
            })),
        ]
      : PROMO_ITEMS.filter(
          (promo) =>
            t(promo.title).toLowerCase().includes(query) ||
            t(promo.subtitle).toLowerCase().includes(query),
        ).map((promo) => ({
          id: promo.id,
          title: t(promo.title),
          meta: t(promo.tag),
          price: promo.price,
          image: promo.image,
          action: "add" as const,
        }));

    const liveProducts = products();
    const productHits: SearchHit[] =
      liveProducts.length > 0
        ? liveProducts
            .filter((product) => {
              const title = getLocalizedProductTitle(product, currentLocale).toLowerCase();
              const brand = getLocalizedProductBrand(product, currentLocale).toLowerCase();
              const cat = getLocalizedProductCategory(product, currentLocale).toLowerCase();
              return (
                title.includes(query) ||
                brand.includes(query) ||
                cat.includes(query) ||
                product.title.toLowerCase().includes(query) ||
                product.brand.toLowerCase().includes(query)
              );
            })
            .map((product) => {
              const canSeePrice = isProductPriceVisible(product, auth.authenticated());
              return {
                id: product.id,
                title: getLocalizedProductTitle(product, currentLocale),
                meta: canSeePrice
                  ? getLocalizedProductBrand(product, currentLocale)
                  : `${getLocalizedProductBrand(product, currentLocale)} · ${t(COPY.productsPage.membersOnlyBadge)}`,
                price: canSeePrice ? (product.promoPrice ?? product.price) : undefined,
                image: resolveProductImage(product, platform().apiBaseUrl),
                href: getProductHref(product, liveProducts, currentLocale),
                action: "navigate",
              };
            })
        : SHOP_PRODUCTS.filter(
            (product) =>
              t(product.title).toLowerCase().includes(query) ||
              product.brand.toLowerCase().includes(query),
          ).map((product) => ({
            id: product.id,
            title: t(product.title),
            meta: product.brand,
            price: product.price,
            image: product.image,
            action: "add",
          }));

    const bonusHits: SearchHit[] = bonuses()
      .filter((bonus) => {
        const titleMatch =
          getLocalizedBonusTitle(bonus, currentLocale).toLowerCase().includes(query) ||
          bonus.title.toLowerCase().includes(query);
        const descMatch =
          getLocalizedBonusDescription(bonus, currentLocale).toLowerCase().includes(query) ||
          bonus.description.toLowerCase().includes(query);
        const trMatch = bonus.treatments.some((tr) =>
          getLocalizedBonusTreatmentTitle(tr, currentLocale).toLowerCase().includes(query),
        );
        return titleMatch || descMatch || trMatch;
      })
      .map((bonus) => ({
        id: bonus.id,
        title: getLocalizedBonusTitle(bonus, currentLocale),
        meta: `${t(COPY.nav.bonuses)} · ${bonus.totalSessions} ${
          bonus.totalSessions === 1
            ? t(COPY.bonusesPage.sessionSingle)
            : t(COPY.bonusesPage.sessionPlural)
        }`,
        price: bonus.price,
        image: resolveBonusImage(bonus),
        href: getBonusHref(bonus, bonuses(), currentLocale),
        action: "navigate",
      }));

    const partyHits: SearchHit[] = beautyParties()
      .filter((party) => {
        const titleMatch =
          getLocalizedBeautyPartyTitle(party, currentLocale).toLowerCase().includes(query) ||
          party.title.toLowerCase().includes(query);
        const descMatch =
          getLocalizedBeautyPartyDescription(party, currentLocale).toLowerCase().includes(query) ||
          party.description.toLowerCase().includes(query);
        return titleMatch || descMatch || "beauty party".includes(query);
      })
      .map((party) => ({
        id: party.id,
        title: getLocalizedBeautyPartyTitle(party, currentLocale),
        meta: `Beauty Party · ${t(COPY.partiesPage.perGuest)}`,
        price: party.price,
        image: resolveBeautyPartyImage(party, platform().apiBaseUrl),
        href: getBeautyPartyHref(party, beautyParties(), currentLocale),
        action: "navigate",
      }));

    return [...treatmentHits, ...bonusHits, ...partyHits, ...promoHits, ...productHits].slice(0, 6);
  });

  const handleSelectHit = (hit: SearchHit) => {
    setSearchOpen(false);
    setSearchQuery("");

    const promo = PROMO_ITEMS.find((p) => p.id === hit.id);
    if (promo) {
      addItem({
        id: promo.id,
        kind: "treatment",
        title: promo.title,
        subtitle: promo.tag,
        price: promo.price,
        image: promo.image,
      });
      return;
    }

    const product = SHOP_PRODUCTS.find((p) => p.id === hit.id);
    if (product) {
      addItem({
        id: product.id,
        kind: "product",
        title: product.title,
        subtitle: { es: product.brand, en: product.brand },
        price: product.price,
        image: product.image,
      });
    }
  };

  return (
    <header
      ref={headerRef}
      class="sticky top-0 z-40 border-b border-white/10 bg-[#111111]/95 text-[#eeeeee] backdrop-blur-md"
    >
      <div class="mx-auto flex h-18 max-w-[1440px] items-center justify-between gap-1.5 px-2 sm:gap-3 sm:px-6 xl:grid xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] xl:px-8">
        {/* Left: Brand logo + Promos highlight */}
        <div class="flex shrink-0 items-center gap-3 justify-self-start">
          <a
            href={getLocaleBasePath(locale())}
            class="shrink-0 transition-opacity hover:opacity-90"
            aria-label="In&Out Belleza Home"
          >
            <InOutLogo tone="light" size="sm" />
          </a>

          <a
            href={`${getLocaleBasePath(locale())}#promotions`}
            class="group relative hidden shrink-0 items-center gap-1.5 rounded-full border border-[#d3ff00]/45 bg-[#d3ff00]/12 px-3 py-1 text-xs font-bold tracking-wide text-[#d3ff00] uppercase transition-all duration-200 hover:border-[#d3ff00] hover:bg-[#d3ff00]/22 hover:shadow-[0_0_16px_rgba(211,255,0,0.22)] lg:inline-flex"
          >
            <span class="relative flex h-1.5 w-1.5">
              <span class="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-[#d3ff00]" />
              <span class="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#d3ff00]" />
            </span>
            <span>{t(COPY.nav.promos)}</span>
          </a>
        </div>

        {/* Center: Single-line navigation with animated active highlight */}
        <nav
          ref={navRef}
          class="relative hidden shrink-0 items-center gap-0.5 justify-self-center whitespace-nowrap lg:flex"
          aria-label="Primary"
        >
          <span
            aria-hidden="true"
            class="pointer-events-none absolute top-0 bottom-0 left-0 rounded-lg bg-white/12 ring-1 ring-[#d3ff00]/35"
            style={{
              transform: `translate3d(${navPill().left}px, 0, 0)`,
              width: `${navPill().width}px`,
              opacity: navPill().visible ? "1" : "0",
              transition: navPill().animate
                ? "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), width 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease"
                : "opacity 180ms ease",
            }}
          />

          <a
            ref={(el) => {
              navItemRefs.treatments = el;
            }}
            href={getTreatmentsBasePath(locale())}
            aria-current={activeNavKey() === "treatments" ? "page" : undefined}
            class={`relative z-10 rounded-lg px-2.5 py-2 text-[13px] font-medium whitespace-nowrap transition-colors ${
              activeNavKey() === "treatments"
                ? "text-[#d3ff00]"
                : "text-stone-200 hover:bg-white/10 hover:text-white"
            }`}
          >
            {t(COPY.nav.treatments)}
          </a>
          <a
            ref={(el) => {
              navItemRefs.bonuses = el;
            }}
            href={getBonusesBasePath(locale())}
            aria-current={activeNavKey() === "bonuses" ? "page" : undefined}
            class={`relative z-10 rounded-lg px-2.5 py-2 text-[13px] font-medium whitespace-nowrap transition-colors ${
              activeNavKey() === "bonuses"
                ? "text-[#d3ff00]"
                : "text-stone-200 hover:bg-white/10 hover:text-white"
            }`}
          >
            {t(COPY.nav.bonuses)}
          </a>
          <a
            ref={(el) => {
              navItemRefs.shop = el;
            }}
            href={getProductsBasePath(locale())}
            aria-current={activeNavKey() === "shop" ? "page" : undefined}
            class={`relative z-10 rounded-lg px-2.5 py-2 text-[13px] font-medium whitespace-nowrap transition-colors ${
              activeNavKey() === "shop"
                ? "text-[#d3ff00]"
                : "text-stone-200 hover:bg-white/10 hover:text-white"
            }`}
          >
            {t(COPY.nav.shop)}
          </a>
          <a
            ref={(el) => {
              navItemRefs.gift = el;
            }}
            href={getGiftBasePath(locale())}
            aria-current={activeNavKey() === "gift" ? "page" : undefined}
            class={`relative z-10 rounded-lg px-2.5 py-2 text-[13px] font-medium whitespace-nowrap transition-colors ${
              activeNavKey() === "gift"
                ? "text-[#d3ff00]"
                : "text-stone-200 hover:bg-white/10 hover:text-white"
            }`}
          >
            {t(COPY.nav.gift)}
          </a>

          <div class="relative shrink-0" ref={centersRef}>
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-2 text-[13px] font-medium whitespace-nowrap text-stone-200 transition-colors hover:bg-white/10 hover:text-white"
              aria-expanded={centersOpen()}
              onClick={() => {
                setSearchOpen(false);
                setCentersOpen((prev) => !prev);
              }}
            >
              <span>{t(COPY.nav.centers)}</span>
              <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-[#56ab29]" aria-hidden="true" />
              <svg
                class="h-3.5 w-3.5 shrink-0 opacity-70"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fill-rule="evenodd"
                  d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                  clip-rule="evenodd"
                />
              </svg>
            </button>

            <Show when={centersOpen()}>
              <div class="animate-fade-up absolute top-full left-1/2 mt-2 w-88 -translate-x-1/2 rounded-2xl border border-stone-200 bg-white p-3 text-[#111111] shadow-2xl">
                <Suspense>
                  <div class="mb-2 flex items-center justify-between px-2 pt-1">
                    <span class="text-xs font-semibold tracking-wider text-[#7d7d7d] uppercase">
                      Málaga · {centers().length} {t(COPY.nav.centers)}
                    </span>
                    <a
                      href={`${getLocaleBasePath(locale())}#centers`}
                      class="text-xs font-medium text-[#36671b] hover:underline"
                      onClick={() => setCentersOpen(false)}
                    >
                      {t(COPY.nav.hoursLabel)} →
                    </a>
                  </div>
                  <div class="space-y-1">
                    <For each={centers()}>
                      {(center) => (
                        <a
                          href={getCenterSectionHref(center.id, locale())}
                          onClick={() => {
                            selectCenter(center.id, { syncUrl: true });
                            setCentersOpen(false);
                          }}
                          class="flex items-start justify-between gap-3 rounded-xl p-2.5 transition-colors hover:bg-[#eeeeee]"
                        >
                          <div>
                            <div class="text-sm font-semibold text-[#111111]">
                              {getCenterDisplayName(center)}
                            </div>
                            <div class="text-xs text-[#7d7d7d]">{center.address}</div>
                          </div>
                          <span
                            class={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              isCenterOpenToday(center) === false
                                ? "bg-stone-200 text-stone-600"
                                : "bg-[#d3edc4] text-[#36671b]"
                            }`}
                          >
                            {getCenterTodayHours(center, locale()) ?? center.phone}
                          </span>
                        </a>
                      )}
                    </For>
                  </div>
                </Suspense>
              </div>
            </Show>
          </div>
        </nav>

        {/* Right: Actions cluster */}
        <div class="flex shrink-0 items-center gap-1 justify-self-end whitespace-nowrap sm:gap-1.5">
          <Show when={!isServer && props.aiModeAvailable}>
            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setCentersOpen(false);
                props.onAiModeToggle?.();
              }}
              aria-label="AI Mode"
              aria-pressed={Boolean(props.aiModeOpen)}
              title="AI Mode"
              class={`group inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-xs font-bold tracking-wide transition-all duration-200 sm:h-9 sm:w-auto sm:px-2.5 ${
                props.aiModeOpen
                  ? "border-[#d3ff00] bg-[#d3ff00] text-[#111111] shadow-[0_0_20px_rgba(211,255,0,0.35)]"
                  : "border-[#d3ff00]/45 bg-[#d3ff00]/12 text-[#d3ff00] hover:border-[#d3ff00] hover:bg-[#d3ff00]/22 hover:shadow-[0_0_16px_rgba(211,255,0,0.25)]"
              }`}
            >
              <AiAppleIcon class="h-4.5 w-4.5 sm:h-4 sm:w-4" />
              <span class="hidden sm:inline">AI Mode</span>
            </button>
          </Show>

          <button
            type="button"
            onClick={toggleSearch}
            aria-label={t(COPY.nav.searchPlaceholder)}
            aria-expanded={searchOpen()}
            title={t(COPY.nav.searchPlaceholder)}
            class={`inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors sm:h-9 sm:w-9 ${
              searchOpen()
                ? "border-[#56ab29] bg-[#56ab29] text-white"
                : "border-white/15 bg-white/5 text-stone-300 hover:border-white/30 hover:text-white"
            }`}
          >
            <svg
              class="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          </button>

          <div
            class="relative inline-grid h-8 shrink-0 grid-cols-2 items-center rounded-xl border border-white/15 bg-white/5 p-0.5 text-[11px] font-semibold sm:h-9 sm:text-xs"
            role="group"
            aria-label="Language switcher"
          >
            <span
              aria-hidden="true"
              class="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-lg bg-[#56ab29] transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: locale() === "en" ? "translate3d(100%, 0, 0)" : "translate3d(0, 0, 0)",
              }}
            />
            <button
              type="button"
              onClick={() => switchLocale("es")}
              aria-pressed={locale() === "es"}
              class={`relative z-10 cursor-pointer rounded-lg px-1.5 py-1 whitespace-nowrap transition-colors sm:px-2 ${
                locale() === "es" ? "text-white" : "text-stone-300 hover:text-white"
              }`}
            >
              ES
            </button>
            <button
              type="button"
              onClick={() => switchLocale("en")}
              aria-pressed={locale() === "en"}
              class={`relative z-10 cursor-pointer rounded-lg px-1.5 py-1 whitespace-nowrap transition-colors sm:px-2 ${
                locale() === "en" ? "text-white" : "text-stone-300 hover:text-white"
              }`}
            >
              EN
            </button>
          </div>

          <Suspense>
            <a
              href={accountHref()}
              onClick={(event) => {
                if (props.onAccountClick) {
                  event.preventDefault();
                  props.onAccountClick();
                }
              }}
              aria-label={
                auth.authenticated()
                  ? (auth.user()?.name ?? t(COPY.nav.account))
                  : t(COPY.nav.account)
              }
              title={
                auth.authenticated()
                  ? (auth.user()?.name ?? t(COPY.nav.account))
                  : t(COPY.nav.account)
              }
              class="relative hidden h-9 min-w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-2 text-xs font-semibold text-stone-200 transition-colors hover:border-white/35 hover:text-white lg:inline-flex"
            >
              <Show
                when={auth.authenticated()}
                fallback={
                  <svg
                    class="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    aria-hidden="true"
                  >
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                }
              >
                <span class="contents">
                  <span class="tracking-wide text-[#d3ff00]">{userInitials()}</span>
                  <span
                    class="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#56ab29] ring-2 ring-[#111111]"
                    aria-hidden="true"
                  />
                </span>
              </Show>
            </a>
          </Suspense>

          <button
            type="button"
            onClick={openDrawer}
            aria-label={t(COPY.nav.cart)}
            class="relative inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-white/10 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-white/20 sm:h-9 sm:w-auto sm:px-2.5"
          >
            <svg
              class="h-4 w-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              aria-hidden="true"
            >
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
              <path d="M3 6h18" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
            <span class="hidden sm:inline">{t(COPY.nav.cart)}</span>
            <Show when={totalCount() > 0}>
              <span class="absolute -top-1 -right-1 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#d3ff00] px-1 text-[10px] font-bold text-[#111111] tabular-nums ring-2 ring-[#111111] sm:static sm:h-5 sm:min-w-5 sm:px-1.5 sm:text-[11px] sm:ring-0">
                {totalCount()}
              </span>
            </Show>
          </button>

          <a
            href={getBookingHref(locale(), { centerId: selectedCenterId() })}
            onClick={(event) => {
              if (props.onBookClick) {
                event.preventDefault();
                props.onBookClick();
              }
            }}
            class="hidden h-9 shrink-0 cursor-pointer items-center rounded-xl bg-[#56ab29] px-3.5 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#36671b] lg:inline-flex"
          >
            {t(COPY.nav.booking)}
          </a>
        </div>
      </div>

      {/* Full-width expanding search bar integrated inside header */}
      <div
        class={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
          searchOpen()
            ? "grid-rows-[1fr] border-t border-white/10 opacity-100"
            : "pointer-events-none grid-rows-[0fr] opacity-0"
        }`}
        aria-hidden={!searchOpen()}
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
                ref={searchInputRef}
                type="search"
                tabIndex={searchOpen() ? 0 : -1}
                value={searchQuery()}
                onInput={(e) => setSearchQuery(e.currentTarget.value)}
                placeholder={t(COPY.nav.searchPlaceholder)}
                aria-label={t(COPY.nav.searchPlaceholder)}
                class="w-full bg-transparent text-sm text-white placeholder:text-stone-400 focus:outline-none md:text-base"
              />
              <Show when={searchQuery().trim().length > 0}>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    searchInputRef?.focus();
                  }}
                  class="shrink-0 cursor-pointer rounded-lg px-2 py-1 text-xs text-stone-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  ×
                </button>
              </Show>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label={t(COPY.nav.searchClose)}
                class="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-stone-300 transition-colors hover:bg-white/15 hover:text-white"
              >
                <span>ESC</span>
              </button>
            </div>

            <Show
              when={searchQuery().trim().length > 0}
              fallback={
                <div class="mt-3 space-y-2.5">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="mr-1 text-xs font-medium text-stone-400">
                      {t(COPY.nav.searchSuggestions)}:
                    </span>
                    <For each={QUICK_TAGS}>
                      {(tag) => (
                        <button
                          type="button"
                          tabIndex={searchOpen() ? 0 : -1}
                          onClick={() => {
                            setSearchQuery(t(tag));
                            searchInputRef?.focus();
                          }}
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
                      tabIndex={searchOpen() ? 0 : -1}
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery("");
                      }}
                      class="group relative inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#d3ff00]/45 bg-[#d3ff00]/12 px-3 py-1 text-xs font-bold tracking-wide text-[#d3ff00] uppercase transition-all duration-200 hover:border-[#d3ff00] hover:bg-[#d3ff00]/22 hover:shadow-[0_0_16px_rgba(211,255,0,0.22)]"
                    >
                      <span class="relative flex h-1.5 w-1.5">
                        <span class="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-[#d3ff00]" />
                        <span class="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#d3ff00]" />
                      </span>
                      <span>{t(COPY.nav.gallery)}</span>
                    </a>

                    <a
                      href={getPriceListBasePath(locale())}
                      tabIndex={searchOpen() ? 0 : -1}
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery("");
                      }}
                      class="group relative inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#d3ff00]/45 bg-[#d3ff00]/12 px-3 py-1 text-xs font-bold tracking-wide text-[#d3ff00] uppercase transition-all duration-200 hover:border-[#d3ff00] hover:bg-[#d3ff00]/22 hover:shadow-[0_0_16px_rgba(211,255,0,0.22)]"
                    >
                      <span class="relative flex h-1.5 w-1.5">
                        <span class="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-[#d3ff00]" />
                        <span class="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#d3ff00]" />
                      </span>
                      <span>{t(COPY.nav.priceList)}</span>
                    </a>
                  </div>
                </div>
              }
            >
              <div class="mt-4">
                <Show
                  when={searchHits().length > 0}
                  fallback={
                    <p class="py-3 text-sm text-stone-400">
                      {t(COPY.nav.searchEmpty)} “{searchQuery()}”
                    </p>
                  }
                >
                  <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <For each={searchHits()}>
                      {(hit) => (
                        <Show
                          when={hit.href}
                          fallback={
                            <button
                              type="button"
                              onClick={() => handleSelectHit(hit)}
                              class="flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-2.5 text-left transition-colors hover:border-[#56ab29]/60 hover:bg-white/10"
                            >
                              <img
                                src={hit.image}
                                alt={hit.title}
                                class="h-12 w-12 shrink-0 rounded-xl object-cover"
                              />
                              <div class="min-w-0 flex-1">
                                <div class="truncate text-sm font-medium text-white">
                                  {hit.title}
                                </div>
                                <div class="text-xs text-stone-400">{hit.meta}</div>
                              </div>
                              <Show when={hit.price !== undefined}>
                                <span class="shrink-0 text-sm font-semibold text-[#d3ff00] tabular-nums">
                                  {formatEuroPrice(hit.price!)}
                                </span>
                              </Show>
                            </button>
                          }
                        >
                          {(href) => (
                            <a
                              href={href()}
                              onClick={() => {
                                setSearchOpen(false);
                                setSearchQuery("");
                              }}
                              class="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-2.5 text-left transition-colors hover:border-[#56ab29]/60 hover:bg-white/10"
                            >
                              <img
                                src={hit.image}
                                alt={hit.title}
                                class="h-12 w-12 shrink-0 rounded-xl object-cover"
                              />
                              <div class="min-w-0 flex-1">
                                <div class="truncate text-sm font-medium text-white">
                                  {hit.title}
                                </div>
                                <div class="text-xs text-stone-400">{hit.meta}</div>
                              </div>
                              <Show when={hit.price !== undefined}>
                                <span class="shrink-0 text-sm font-semibold text-[#d3ff00] tabular-nums">
                                  {formatEuroPrice(hit.price!)}
                                </span>
                              </Show>
                            </a>
                          )}
                        </Show>
                      )}
                    </For>
                  </div>
                </Show>
              </div>
            </Show>
          </div>
        </div>
      </div>
    </header>
  );
}
