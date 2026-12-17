import type {
  AuthMeResponse,
  CustomerBookingSummary,
  HomeHighlights,
  PublicBeautyParty,
  PublicBonus,
  PublicCenter,
  PublicGalleryPhoto,
  PublicProduct,
  PublicTreatment,
} from "@in-and-out/domain";
import { RouterContext } from "@solidjs/router";
import {
  createEffect,
  createSignal,
  onCleanup,
  onMount,
  Show,
  useContext,
  type ParentProps,
} from "solid-js";
import { isServer } from "solid-js/web";
import { AppointmentFeedbackModal } from "./AppointmentFeedbackModal";
import { AuthProvider, useAuth } from "./authStore";
import { BeautyPartiesProvider } from "./beautyPartiesStore";
import { BonusesProvider } from "./bonusesStore";
import { CartDrawer } from "./CartDrawer";
import { CartProvider } from "./cartStore";
import { CentersProvider } from "./centersStore";
import { DesktopFooter } from "./DesktopFooter";
import { DesktopHeader } from "./DesktopHeader";
import { GalleryPhotosProvider } from "./galleryPhotosStore";
import { HomeHighlightsProvider, useHomeHighlights } from "./homeHighlightsStore";
import { COPY, LocaleProvider, useLocale, type Locale } from "./i18n";
import { MobileBottomBar } from "./MobileBottomBar";
import { ProductsProvider } from "./productsStore";
import { createRouteTitleTransitionController } from "./routeTitleTransition";
import { SeoProvider, type SeoCollector } from "./seo";
import { getAccountBasePath } from "./treatmentHelpers";
import { TreatmentsProvider } from "./treatmentsStore";
import { hasAcceptedWelcomePrivacy, WelcomePrivacyModal } from "./WelcomePrivacyModal";

export interface DesktopShellProps extends ParentProps {
  initialLocale?: Locale;
  initialAuth?: AuthMeResponse;
  fetchAuth?: () => Promise<AuthMeResponse>;
  initialNextBooking?: CustomerBookingSummary | null;
  fetchNextBooking?: () => Promise<CustomerBookingSummary | null>;
  initialCenters?: PublicCenter[];
  fetchCenters?: () => Promise<PublicCenter[]>;
  initialSelectedCenterId?: string | null;
  initialTreatments?: PublicTreatment[];
  fetchTreatments?: () => Promise<PublicTreatment[]>;
  initialMostRequested?: PublicTreatment[];
  fetchMostRequested?: () => Promise<PublicTreatment[]>;
  initialProducts?: PublicProduct[];
  fetchProducts?: () => Promise<PublicProduct[]>;
  initialBestSellers?: PublicProduct[];
  fetchBestSellers?: () => Promise<PublicProduct[]>;
  initialBonuses?: PublicBonus[];
  fetchBonuses?: () => Promise<PublicBonus[]>;
  initialBeautyParties?: PublicBeautyParty[];
  fetchBeautyParties?: () => Promise<PublicBeautyParty[]>;
  initialGalleryPhotos?: PublicGalleryPhoto[];
  fetchGalleryPhotos?: () => Promise<PublicGalleryPhoto[]>;
  initialHighlights?: HomeHighlights;
  fetchHighlights?: () => Promise<HomeHighlights>;
  seoCollector?: SeoCollector;
  onBookClick?: () => void;
  onAccountClick?: () => void;
  onCheckoutClick?: () => void;
  showWelcomeModal?: boolean;
  showFeedbackModal?: boolean;
  aiModeAvailable?: boolean;
  aiModeOpen?: boolean;
  onAiModeToggle?: () => void;
}

function RouterLocaleSync() {
  const router = useContext(RouterContext);
  const { locale, setLocale } = useLocale();

  createEffect(() => {
    if (!router) return;
    const pathname = router.location.pathname;
    if (pathname === "/en" || pathname.startsWith("/en/")) {
      if (locale() !== "en") setLocale("en");
    } else if (pathname === "/es" || pathname.startsWith("/es/")) {
      if (locale() !== "es") setLocale("es");
    }
  });

  return null;
}

function RouteTitleTransitionMain(props: ParentProps) {
  const router = useContext(RouterContext);
  let mainRef: HTMLElement | undefined;

  if (router && !isServer) {
    const controller = createRouteTitleTransitionController();
    let prevPathname: string | undefined;

    const unsubscribe = router.beforeLeave.subscribe({
      location: router.location,
      navigate: router.navigatorFactory(),
      listener: (e) => {
        if (e.defaultPrevented) return;
        if (typeof e.to === "string") {
          try {
            const targetUrl = new URL(e.to, window.location.origin);
            if (targetUrl.pathname === e.from.pathname) return;
          } catch {
            return;
          }
        }
        controller.captureOutgoing(mainRef);
      },
    });

    createEffect(() => {
      const pathname = router.location.pathname;
      const routing = router.isRouting();
      if (prevPathname === undefined) {
        prevPathname = pathname;
        return;
      }
      if (pathname !== prevPathname && !routing) {
        prevPathname = pathname;
        controller.playIncoming(mainRef);
      }
    });

    onMount(() => {
      if (!mainRef) return;
      mainRef.addEventListener("click", controller.captureClickedCardImage, true);
      onCleanup(() => {
        mainRef?.removeEventListener("click", controller.captureClickedCardImage, true);
      });
    });

    onCleanup(() => {
      unsubscribe();
      controller.dispose();
    });
  }

  return (
    <main
      ref={(el) => {
        mainRef = el;
      }}
      class="flex-1"
    >
      {props.children}
    </main>
  );
}

function NewsScrollRouteGuard() {
  const router = useContext(RouterContext);
  const highlightsStore = useHomeHighlights();
  let prevPath = "";

  createEffect(() => {
    if (!router) return;
    const path = router.location.pathname;
    const isNewsArchive = path === "/es/novedades" || path === "/en/news";
    const isNewsDetail = path.startsWith("/es/novedades/") || path.startsWith("/en/news/");
    if (prevPath && !isNewsArchive && !isNewsDetail) {
      highlightsStore.clearNewsScrollRestore();
    }
    prevPath = path;
  });

  return null;
}

function formatReminderTime(
  startMs: number,
  locale: Locale,
  todayLabel: string,
  tomorrowLabel: string,
): string {
  try {
    const timeZone = "Europe/Madrid";
    const intlLocale = locale === "en" ? "en-GB" : "es-ES";
    const dayFmt = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const nowMs = Date.now();
    const bookingDay = dayFmt.format(new Date(startMs));
    const todayDay = dayFmt.format(new Date(nowMs));
    const tomorrowDay = dayFmt.format(new Date(nowMs + 24 * 60 * 60 * 1000));
    const timeLabel = new Intl.DateTimeFormat(intlLocale, {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(startMs));

    let dayLabel: string;
    if (bookingDay === todayDay) {
      dayLabel = todayLabel;
    } else if (bookingDay === tomorrowDay) {
      dayLabel = tomorrowLabel;
    } else {
      dayLabel = new Intl.DateTimeFormat(intlLocale, {
        timeZone,
        weekday: "short",
        day: "numeric",
        month: "short",
      }).format(new Date(startMs));
    }

    return `${dayLabel} · ${timeLabel}`;
  } catch {
    return "";
  }
}

function UpcomingBookingBanner() {
  const { locale, t } = useLocale();
  const auth = useAuth();

  return (
    <Show when={auth.nextBooking()}>
      {(booking) => (
        <div
          role="status"
          aria-live="polite"
          class="border-b border-[#56ab29]/20 bg-[#e6f4dd] text-[#234510]"
        >
          <div class="mx-auto flex max-w-[1440px] items-center justify-center gap-2 px-2 py-1 text-xs leading-tight sm:px-6">
            <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-[#56ab29]" aria-hidden="true" />
            <p class="truncate">
              <span class="font-semibold">{t(COPY.account.upcomingReminderPrefix)}</span>{" "}
              <span>
                {formatReminderTime(
                  booking().start,
                  locale(),
                  t(COPY.account.upcomingReminderToday),
                  t(COPY.account.upcomingReminderTomorrow),
                )}
              </span>
              <Show when={booking().summary}>
                {(summary) => (
                  <>
                    {" "}
                    · <span class="font-medium">{summary()}</span>
                  </>
                )}
              </Show>
              <Show when={booking().centerLabel}>
                {(center) => <span class="hidden sm:inline"> ({center()})</span>}
              </Show>
            </p>
            <a
              href={getAccountBasePath(locale())}
              class="shrink-0 font-semibold text-[#2d5816] underline decoration-[#56ab29]/50 underline-offset-2 transition-colors hover:text-[#111111]"
            >
              {t(COPY.account.upcomingReminderAction)} →
            </a>
          </div>
        </div>
      )}
    </Show>
  );
}

/** Root desktop web layout combining locale context, SEO metadata context, cart state, centers store, treatments store, sticky header, main viewport, footer, mobile bottom bar, and slide-over bag. */
export function DesktopShell(props: DesktopShellProps) {
  const [welcomeOpen, setWelcomeOpen] = createSignal(false);

  onMount(() => {
    if (isServer || typeof window === "undefined") return;
    if (props.showWelcomeModal !== false && !hasAcceptedWelcomePrivacy()) {
      setWelcomeOpen(true);
    }
  });

  return (
    <SeoProvider collector={props.seoCollector}>
      <LocaleProvider initialLocale={props.initialLocale}>
        <RouterLocaleSync />
        <AuthProvider
          initialAuth={props.initialAuth}
          fetchAuth={props.fetchAuth}
          initialNextBooking={props.initialNextBooking}
          fetchNextBooking={props.fetchNextBooking}
        >
          <CentersProvider
            initialCenters={props.initialCenters}
            fetchCenters={props.fetchCenters}
            initialSelectedCenterId={props.initialSelectedCenterId}
          >
            <TreatmentsProvider
              initialTreatments={props.initialTreatments}
              fetchTreatments={props.fetchTreatments}
              initialMostRequested={props.initialMostRequested}
              fetchMostRequested={props.fetchMostRequested}
            >
              <BonusesProvider
                initialBonuses={props.initialBonuses}
                fetchBonuses={props.fetchBonuses}
              >
                <BeautyPartiesProvider
                  initialBeautyParties={props.initialBeautyParties}
                  fetchBeautyParties={props.fetchBeautyParties}
                >
                  <GalleryPhotosProvider
                    initialGalleryPhotos={props.initialGalleryPhotos}
                    fetchGalleryPhotos={props.fetchGalleryPhotos}
                  >
                    <ProductsProvider
                      initialProducts={props.initialProducts}
                      fetchProducts={props.fetchProducts}
                      initialBestSellers={props.initialBestSellers}
                      fetchBestSellers={props.fetchBestSellers}
                    >
                      <HomeHighlightsProvider
                        initialHighlights={props.initialHighlights}
                        fetchHighlights={props.fetchHighlights}
                      >
                        <NewsScrollRouteGuard />
                        <CartProvider>
                          <div
                            id="top"
                            class="flex min-h-dvh min-w-[320px] flex-col overflow-x-clip bg-[#eeeeee] pb-[calc(4.25rem+env(safe-area-inset-bottom))] text-[#111111] lg:pb-0"
                          >
                            <DesktopHeader
                              onBookClick={props.onBookClick}
                              onAccountClick={props.onAccountClick}
                              aiModeAvailable={props.aiModeAvailable}
                              aiModeOpen={props.aiModeOpen}
                              onAiModeToggle={props.onAiModeToggle}
                            />
                            <UpcomingBookingBanner />
                            <RouteTitleTransitionMain>{props.children}</RouteTitleTransitionMain>
                            <DesktopFooter />
                            <MobileBottomBar
                              onBookClick={props.onBookClick}
                              onAccountClick={props.onAccountClick}
                            />
                            <CartDrawer
                              onCheckoutClick={props.onCheckoutClick}
                              onBeforeNavigate={() => {
                                if (props.aiModeOpen) {
                                  props.onAiModeToggle?.();
                                }
                              }}
                            />
                            <WelcomePrivacyModal
                              enabled={props.showWelcomeModal}
                              onAccept={() => setWelcomeOpen(false)}
                            />
                            <AppointmentFeedbackModal
                              enabled={props.showFeedbackModal}
                              blockedByWelcome={welcomeOpen()}
                            />
                          </div>
                        </CartProvider>
                      </HomeHighlightsProvider>
                    </ProductsProvider>
                  </GalleryPhotosProvider>
                </BeautyPartiesProvider>
              </BonusesProvider>
            </TreatmentsProvider>
          </CentersProvider>
        </AuthProvider>
      </LocaleProvider>
    </SeoProvider>
  );
}
