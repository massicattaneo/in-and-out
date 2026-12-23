import type { AuthSessionUser } from "@in-and-out/domain";
import { AiAppleIcon } from "@in-and-out/ui";
import { Show, Suspense } from "solid-js";
import { isServer } from "solid-js/web";
import { useAuth } from "../authStore";
import { useCart } from "../cartStore";
import { useCenters } from "../centersStore";
import { COPY, useLocale } from "../i18n";
import { getAccountBasePath, getBookingHref, getLoginBasePath } from "../treatmentHelpers";
import { useLocaleSwitch } from "../useLocaleSwitch";

export interface HeaderActionsClusterProps {
  aiModeAvailable?: boolean;
  aiModeOpen?: boolean;
  onAiModeToggle?: () => void;
  onAccountClick?: () => void;
  onBookClick?: () => void;
  searchOpen: boolean;
  onToggleSearch: () => void;
  onCloseOverlays: () => void;
}

function formatUserInitials(user: AuthSessionUser | null): string {
  if (!user) return "";
  const parts = [user.name, user.surname].filter((p): p is string => Boolean(p?.trim()));
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return (user.name.trim().slice(0, 2) || user.email.slice(0, 2)).toUpperCase();
}

function HeaderLocaleSwitcher() {
  const { locale } = useLocale();
  const switchLocale = useLocaleSwitch();

  return (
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
  );
}

function HeaderAccountLink(props: { onAccountClick?: () => void }) {
  const { locale, t } = useLocale();
  const auth = useAuth();

  // Plain accessors (not createMemo) so SSR <Suspense> picks up resolved auth state.
  const accountHref = () =>
    auth.authenticated() ? getAccountBasePath(locale()) : getLoginBasePath(locale());
  const userInitials = () => formatUserInitials(auth.user());
  const accountLabel = () =>
    auth.authenticated() ? (auth.user()?.name ?? t(COPY.nav.account)) : t(COPY.nav.account);

  return (
    <Suspense>
      <a
        href={accountHref()}
        onClick={(event) => {
          if (props.onAccountClick) {
            event.preventDefault();
            props.onAccountClick();
          }
        }}
        aria-label={accountLabel()}
        title={accountLabel()}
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
  );
}

/** Right-side desktop header utility cluster: AI mode, search toggle, locale, account, cart, and booking CTA. */
export function HeaderActionsCluster(props: HeaderActionsClusterProps) {
  const { locale, t } = useLocale();
  const { totalCount, openDrawer } = useCart();
  const { selectedCenterId } = useCenters();

  return (
    <div class="flex shrink-0 items-center gap-1 justify-self-end whitespace-nowrap sm:gap-1.5">
      <Show when={!isServer && props.aiModeAvailable}>
        <button
          type="button"
          onClick={() => {
            props.onCloseOverlays();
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
        onClick={() => props.onToggleSearch()}
        aria-label={t(COPY.nav.searchPlaceholder)}
        aria-expanded={props.searchOpen}
        title={t(COPY.nav.searchPlaceholder)}
        class={`inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors sm:h-9 sm:w-9 ${
          props.searchOpen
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

      <HeaderLocaleSwitcher />

      <HeaderAccountLink onAccountClick={props.onAccountClick} />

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
  );
}
