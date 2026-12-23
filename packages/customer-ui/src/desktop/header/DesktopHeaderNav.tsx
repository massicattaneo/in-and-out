import { RouterContext } from "@solidjs/router";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  useContext,
} from "solid-js";
import { isServer } from "solid-js/web";
import { COPY, useLocale, type Locale, type LocalizedText } from "../i18n";
import { getProductsBasePath } from "../productHelpers";
import {
  getBonusesBasePath,
  getGiftBasePath,
  getGiftCardBasePath,
  getTreatmentsBasePath,
} from "../treatmentHelpers";
import { HeaderCentersMenu } from "./HeaderCentersMenu";

type NavKey = "treatments" | "bonuses" | "shop" | "gift";

interface PrimaryNavItem {
  key: NavKey;
  label: LocalizedText;
  getHref: (locale: Locale) => string;
  matchBases: readonly string[];
}

const PRIMARY_NAV_ITEMS: readonly PrimaryNavItem[] = [
  {
    key: "treatments",
    label: COPY.nav.treatments,
    getHref: getTreatmentsBasePath,
    matchBases: [getTreatmentsBasePath("es"), getTreatmentsBasePath("en")],
  },
  {
    key: "bonuses",
    label: COPY.nav.bonuses,
    getHref: getBonusesBasePath,
    matchBases: [getBonusesBasePath("es"), getBonusesBasePath("en")],
  },
  {
    key: "shop",
    label: COPY.nav.shop,
    getHref: getProductsBasePath,
    matchBases: [getProductsBasePath("es"), getProductsBasePath("en")],
  },
  {
    key: "gift",
    label: COPY.nav.gift,
    getHref: getGiftBasePath,
    matchBases: [
      getGiftBasePath("es"),
      getGiftBasePath("en"),
      getGiftCardBasePath("es"),
      getGiftCardBasePath("en"),
    ],
  },
];

function matchesBasePath(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

function resolveActiveNavKey(pathname: string): NavKey | null {
  const match = PRIMARY_NAV_ITEMS.find((item) =>
    item.matchBases.some((base) => matchesBasePath(pathname, base)),
  );
  return match?.key ?? null;
}

export interface DesktopHeaderNavProps {
  centersOpen: boolean;
  onToggleCenters: () => void;
  onCloseCenters: () => void;
  centersRef: (el: HTMLDivElement) => void;
}

/** Centered single-line desktop navigation bar with animated active route pill and centers menu. */
export function DesktopHeaderNav(props: DesktopHeaderNavProps) {
  const { locale, t } = useLocale();
  const router = useContext(RouterContext);

  let navRef: HTMLElement | undefined;
  const navItemRefs: Partial<Record<NavKey, HTMLAnchorElement>> = {};
  const [navPill, setNavPill] = createSignal<{
    left: number;
    width: number;
    visible: boolean;
    animate: boolean;
  }>({ left: 0, width: 0, visible: false, animate: false });

  const activeNavKey = createMemo<NavKey | null>(() =>
    resolveActiveNavKey(router?.location.pathname ?? ""),
  );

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

  return (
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

      <For each={PRIMARY_NAV_ITEMS}>
        {(item) => (
          <a
            ref={(el) => {
              navItemRefs[item.key] = el;
            }}
            href={item.getHref(locale())}
            aria-current={activeNavKey() === item.key ? "page" : undefined}
            class={`relative z-10 rounded-lg px-2.5 py-2 text-[13px] font-medium whitespace-nowrap transition-colors ${
              activeNavKey() === item.key
                ? "text-[#d3ff00]"
                : "text-stone-200 hover:bg-white/10 hover:text-white"
            }`}
          >
            {t(item.label)}
          </a>
        )}
      </For>

      <HeaderCentersMenu
        open={props.centersOpen}
        onToggle={props.onToggleCenters}
        onClose={props.onCloseCenters}
        containerRef={props.centersRef}
      />
    </nav>
  );
}
