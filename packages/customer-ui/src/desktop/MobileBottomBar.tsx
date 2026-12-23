import { createSignal, onCleanup, onMount, Show, Suspense } from "solid-js";
import { isServer } from "solid-js/web";
import { useAuth } from "./authStore";
import { useCenters } from "./centersStore";
import { COPY, useLocale } from "./i18n";
import { MobileMoreSheet } from "./mobileBottomBar/MobileMoreSheet";
import { getProductsBasePath } from "./productHelpers";
import {
  getAccountBasePath,
  getBookingHref,
  getLoginBasePath,
  getTreatmentsBasePath,
} from "./treatmentHelpers";

export interface MobileBottomBarProps {
  onBookClick?: () => void;
  onAccountClick?: () => void;
}

const NON_TEXT_INPUT_TYPES = new Set([
  "button",
  "submit",
  "reset",
  "checkbox",
  "radio",
  "file",
  "range",
  "color",
]);

function isTextInputElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = ((el as HTMLInputElement).type || "text").toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(type);
  }
  return (el as HTMLElement).isContentEditable === true;
}

interface MobileBottomNavProps {
  moreOpen: boolean;
  onToggleMore: () => void;
  onCloseMore: () => void;
  onBookClick?: () => void;
  onAccountClick?: () => void;
}

function MobileBottomNav(props: MobileBottomNavProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const { selectedCenterId } = useCenters();

  // Plain accessor (not createMemo) so SSR <Suspense> picks up resolved auth state.
  const accountHref = () =>
    auth.authenticated() ? getAccountBasePath(locale()) : getLoginBasePath(locale());

  return (
    <nav
      aria-label="Mobile navigation"
      class="border-t border-white/15 bg-[#111111]/95 px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] text-[#eeeeee] shadow-[0_-8px_24px_rgba(0,0,0,0.24)] backdrop-blur-md"
    >
      <div class="mx-auto grid max-w-lg grid-cols-5 items-center gap-1">
        <a
          href={getTreatmentsBasePath(locale())}
          onClick={() => props.onCloseMore()}
          class="flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium whitespace-nowrap text-stone-300 transition-colors hover:bg-white/8 hover:text-white"
        >
          <svg
            class="h-4.5 w-4.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            aria-hidden="true"
          >
            <path d="M12 3c2.5 3.2 4 5.8 4 8.5a4 4 0 1 1-8 0c0-2.7 1.5-5.3 4-8.5Z" />
          </svg>
          <span>{t(COPY.nav.treatmentsShort)}</span>
        </a>

        <a
          href={getProductsBasePath(locale())}
          onClick={() => props.onCloseMore()}
          class="flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium whitespace-nowrap text-stone-300 transition-colors hover:bg-white/8 hover:text-white"
        >
          <svg
            class="h-4.5 w-4.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            aria-hidden="true"
          >
            <path d="M3 9h18l-1.5 10a2 2 0 0 1-2 1.7H6.5a2 2 0 0 1-2-1.7L3 9Z" />
            <path d="M8 9V6a4 4 0 0 1 8 0v3" />
          </svg>
          <span>{t(COPY.nav.shop)}</span>
        </a>

        <a
          href={getBookingHref(locale(), { centerId: selectedCenterId() })}
          onClick={(event) => {
            props.onCloseMore();
            if (props.onBookClick) {
              event.preventDefault();
              props.onBookClick();
            }
          }}
          class="flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#56ab29] px-2 py-2 text-[11px] font-bold whitespace-nowrap text-white shadow-md transition-colors hover:bg-[#36671b]"
        >
          <svg
            class="h-4.5 w-4.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18" />
          </svg>
          <span>{t(COPY.nav.bookShort)}</span>
        </a>

        <Suspense>
          <a
            href={accountHref()}
            onClick={(event) => {
              props.onCloseMore();
              if (props.onAccountClick) {
                event.preventDefault();
                props.onAccountClick();
              }
            }}
            class="relative flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium whitespace-nowrap text-stone-300 transition-colors hover:bg-white/8 hover:text-white"
          >
            <svg
              class={`h-4.5 w-4.5 ${auth.authenticated() ? "text-[#d3ff00]" : ""}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            <span>{t(COPY.nav.accountShort)}</span>
          </a>
        </Suspense>

        <button
          type="button"
          aria-expanded={props.moreOpen}
          onClick={() => props.onToggleMore()}
          class={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
            props.moreOpen
              ? "bg-white/12 text-[#d3ff00]"
              : "text-stone-300 hover:bg-white/8 hover:text-white"
          }`}
        >
          <svg
            class="h-4.5 w-4.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            aria-hidden="true"
          >
            <circle cx="5" cy="12" r="1.5" fill="currentColor" />
            <circle cx="12" cy="12" r="1.5" fill="currentColor" />
            <circle cx="19" cy="12" r="1.5" fill="currentColor" />
          </svg>
          <span>{t(COPY.nav.more)}</span>
        </button>
      </div>
    </nav>
  );
}

/** Fixed bottom navigation bar on mobile/tablet viewports (< lg) exposing all items omitted from the compact header. */
export function MobileBottomBar(props: MobileBottomBarProps) {
  const [moreOpen, setMoreOpen] = createSignal(false);
  const [keyboardOpen, setKeyboardOpen] = createSignal(false);

  let containerRef: HTMLDivElement | undefined;

  onMount(() => {
    if (isServer) return;
    let blurTimer: number | undefined;

    const syncKeyboardState = () => {
      const vv = window.visualViewport;
      const viewportShrunk = Boolean(
        vv && window.innerHeight > 0 && vv.height < window.innerHeight * 0.78,
      );
      const open = isTextInputElement(document.activeElement) || viewportShrunk;
      setKeyboardOpen(open);
      document.documentElement.toggleAttribute("data-keyboard-open", open);
      if (open) setMoreOpen(false);
    };

    const handleFocusIn = () => {
      if (blurTimer !== undefined) {
        window.clearTimeout(blurTimer);
        blurTimer = undefined;
      }
      syncKeyboardState();
    };

    const handleFocusOut = () => {
      if (blurTimer !== undefined) window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(syncKeyboardState, 80);
    };

    const handleOutside = (event: MouseEvent) => {
      if (containerRef && !containerRef.contains(event.target as Node)) {
        setMoreOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMoreOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", handleFocusOut);
    window.visualViewport?.addEventListener("resize", syncKeyboardState);
    onCleanup(() => {
      if (blurTimer !== undefined) window.clearTimeout(blurTimer);
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("focusout", handleFocusOut);
      window.visualViewport?.removeEventListener("resize", syncKeyboardState);
      document.documentElement.removeAttribute("data-keyboard-open");
    });
  });

  return (
    <div
      ref={containerRef}
      class={`fixed inset-x-0 bottom-0 z-40 transform-gpu lg:hidden ${
        keyboardOpen() ? "hidden" : ""
      }`}
    >
      {/* Upward sheet for Promos, Regala, Beauty Parties, and 3 Centers */}
      <Show when={moreOpen()}>
        <MobileMoreSheet onClose={() => setMoreOpen(false)} />
      </Show>

      <MobileBottomNav
        moreOpen={moreOpen()}
        onToggleMore={() => setMoreOpen((prev) => !prev)}
        onCloseMore={() => setMoreOpen(false)}
        onBookClick={props.onBookClick}
        onAccountClick={props.onAccountClick}
      />
    </div>
  );
}
