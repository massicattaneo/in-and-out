import { createSignal, For, onCleanup, onMount, Show, Suspense } from "solid-js";
import { isServer } from "solid-js/web";
import { useAuth } from "./authStore";
import {
  getCenterDisplayName,
  getCenterSectionHref,
  getCenterTodayHours,
  isCenterOpenToday,
} from "./centerHelpers";
import { useCenters } from "./centersStore";
import { COPY, useLocale } from "./i18n";
import { getBeautyPartiesBasePath } from "./beautyPartyHelpers";
import { getProductsBasePath } from "./productHelpers";
import {
  getAccountBasePath,
  getBonusesBasePath,
  getBookingHref,
  getCommentsBasePath,
  getGiftBasePath,
  getLocaleBasePath,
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

/** Fixed bottom navigation bar on mobile/tablet viewports (< lg) exposing all items omitted from the compact header. */
export function MobileBottomBar(props: MobileBottomBarProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const { centers, selectedCenterId, selectCenter } = useCenters();
  const [moreOpen, setMoreOpen] = createSignal(false);
  const [keyboardOpen, setKeyboardOpen] = createSignal(false);

  // Plain accessor (not createMemo) so SSR <Suspense> picks up resolved auth state.
  const accountHref = () =>
    auth.authenticated() ? getAccountBasePath(locale()) : getLoginBasePath(locale());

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
        <div class="animate-fade-up mx-3 mb-2 rounded-2xl border border-white/15 bg-[#111111]/96 p-3 text-[#eeeeee] shadow-2xl backdrop-blur-md">
          <div class="grid grid-cols-2 gap-2">
            <a
              href={`${getLocaleBasePath(locale())}#promotions`}
              onClick={() => setMoreOpen(false)}
              class="flex items-center justify-between rounded-xl bg-white/8 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
            >
              <span>{t(COPY.nav.promos)}</span>
              <span class="rounded-full bg-[#d3ff00] px-1.5 py-0.5 text-[10px] font-bold text-[#111111]">
                %
              </span>
            </a>
            <a
              href={getGiftBasePath(locale())}
              onClick={() => setMoreOpen(false)}
              class="flex items-center justify-between rounded-xl bg-white/8 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
            >
              <span>{t(COPY.nav.gift)}</span>
              <span class="text-[#feaeff]">→</span>
            </a>
            <a
              href={getBonusesBasePath(locale())}
              onClick={() => setMoreOpen(false)}
              class="flex items-center justify-between rounded-xl bg-white/8 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
            >
              <span>{t(COPY.nav.bonuses)}</span>
              <span class="text-[#d3ff00]">→</span>
            </a>
            <a
              href={getBeautyPartiesBasePath(locale())}
              onClick={() => setMoreOpen(false)}
              class="flex items-center justify-between rounded-xl bg-white/8 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
            >
              <span>Beauty Parties</span>
              <span class="text-stone-400">→</span>
            </a>
            <a
              href={getCommentsBasePath(locale())}
              onClick={() => setMoreOpen(false)}
              class="flex items-center justify-between rounded-xl bg-white/8 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
            >
              <span>{t(COPY.nav.comments)}</span>
              <span class="text-[#d3ff00]">★</span>
            </a>
            <a
              href={`${getLocaleBasePath(locale())}#centers`}
              onClick={() => setMoreOpen(false)}
              class="flex items-center justify-between rounded-xl bg-white/8 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
            >
              <span class="flex items-center gap-1.5">
                <span class="h-1.5 w-1.5 rounded-full bg-[#56ab29]" />
                <span>{t(COPY.nav.centers)}</span>
              </span>
              <Suspense>
                <span class="text-stone-400">{centers().length}</span>
              </Suspense>
            </a>
          </div>

          <Suspense>
            <Show when={centers().length > 0}>
              <div class="mt-2.5 space-y-1 border-t border-white/10 pt-2.5">
                <For each={centers()}>
                  {(center) => (
                    <a
                      href={getCenterSectionHref(center.id, locale())}
                      onClick={() => {
                        selectCenter(center.id, { syncUrl: true });
                        setMoreOpen(false);
                      }}
                      class="flex items-center justify-between rounded-lg px-2 py-1.5 text-[11px] text-stone-300 hover:bg-white/8"
                    >
                      <span class="font-medium text-white">{getCenterDisplayName(center)}</span>
                      <span
                        class={`tabular-nums ${
                          isCenterOpenToday(center) === false ? "text-stone-400" : "text-[#d3edc4]"
                        }`}
                      >
                        {getCenterTodayHours(center, locale()) ?? center.phone}
                      </span>
                    </a>
                  )}
                </For>
              </div>
            </Show>
          </Suspense>
        </div>
      </Show>

      <nav
        aria-label="Mobile navigation"
        class="border-t border-white/15 bg-[#111111]/95 px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] text-[#eeeeee] shadow-[0_-8px_24px_rgba(0,0,0,0.24)] backdrop-blur-md"
      >
        <div class="mx-auto grid max-w-lg grid-cols-5 items-center gap-1">
          <a
            href={getTreatmentsBasePath(locale())}
            onClick={() => setMoreOpen(false)}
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
            onClick={() => setMoreOpen(false)}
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
              setMoreOpen(false);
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
                setMoreOpen(false);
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
            aria-expanded={moreOpen()}
            onClick={() => setMoreOpen((prev) => !prev)}
            class={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
              moreOpen()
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
    </div>
  );
}
