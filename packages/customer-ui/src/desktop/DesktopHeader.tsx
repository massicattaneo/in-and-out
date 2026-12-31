import { InOutLogo } from "@in-and-out/ui";
import { createSignal, onCleanup, onMount } from "solid-js";
import { isServer } from "solid-js/web";
import { DesktopHeaderNav } from "./header/DesktopHeaderNav";
import { HeaderActionsCluster } from "./header/HeaderActionsCluster";
import { HeaderSearchPanel } from "./header/HeaderSearchPanel";
import { COPY, useLocale } from "./i18n";
import { getLocaleBasePath } from "./treatmentHelpers";

export interface DesktopHeaderProps {
  onBookClick?: () => void;
  onAccountClick?: () => void;
  aiModeAvailable?: boolean;
  aiModeOpen?: boolean;
  onAiModeToggle?: () => void;
}

/** Sticky desktop header with centered single-line navigation and full-width expanding search bar. */
export function DesktopHeader(props: DesktopHeaderProps) {
  const { locale, t } = useLocale();
  const [centersOpen, setCentersOpen] = createSignal(false);
  const [searchOpen, setSearchOpen] = createSignal(false);
  const [searchQuery, setSearchQuery] = createSignal("");

  let headerRef: HTMLElement | undefined;
  let centersRef: HTMLDivElement | undefined;
  let searchInputRef: HTMLInputElement | undefined;

  const closeOverlays = () => {
    setCentersOpen(false);
    setSearchOpen(false);
  };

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
        closeOverlays();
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

  const toggleCenters = () => {
    setSearchOpen(false);
    setCentersOpen((prev) => !prev);
  };

  return (
    <header
      ref={headerRef}
      class="sticky top-0 z-40 border-b border-white/10 bg-[#111111]/95 text-[#eeeeee] backdrop-blur-md"
    >
      <div class="mx-auto flex h-18 max-w-[1440px] items-center justify-between gap-1.5 px-2 sm:gap-3 sm:px-6 xl:grid xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] xl:px-8">
        <div class="flex shrink-0 items-center gap-3 justify-self-start">
          <a
            href={getLocaleBasePath(locale())}
            class="inline-flex shrink-0 items-center transition-opacity hover:opacity-90"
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

        <DesktopHeaderNav
          centersOpen={centersOpen()}
          onToggleCenters={toggleCenters}
          onCloseCenters={() => setCentersOpen(false)}
          centersRef={(el) => {
            centersRef = el;
          }}
        />

        <HeaderActionsCluster
          aiModeAvailable={props.aiModeAvailable}
          aiModeOpen={props.aiModeOpen}
          onAiModeToggle={props.onAiModeToggle}
          onAccountClick={props.onAccountClick}
          onBookClick={props.onBookClick}
          searchOpen={searchOpen()}
          onToggleSearch={toggleSearch}
          onCloseOverlays={closeOverlays}
        />
      </div>

      <HeaderSearchPanel
        open={searchOpen()}
        query={searchQuery()}
        onQueryChange={setSearchQuery}
        onClose={() => setSearchOpen(false)}
        inputRef={(el) => {
          searchInputRef = el;
        }}
      />
    </header>
  );
}
