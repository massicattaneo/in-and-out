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
import { createEffect, createSignal, onMount, useContext, type ParentProps } from "solid-js";
import { isServer } from "solid-js/web";
import { AppointmentFeedbackModal } from "./AppointmentFeedbackModal";
import { AuthProvider } from "./authStore";
import { BeautyPartiesProvider } from "./beautyPartiesStore";
import { BonusesProvider } from "./bonusesStore";
import { CartDrawer } from "./CartDrawer";
import { CartProvider } from "./cartStore";
import { CentersProvider } from "./centersStore";
import { DesktopFooter } from "./DesktopFooter";
import { DesktopHeader } from "./DesktopHeader";
import { GalleryPhotosProvider } from "./galleryPhotosStore";
import { HomeHighlightsProvider, useHomeHighlights } from "./homeHighlightsStore";
import { LocaleProvider, useLocale, type Locale } from "./i18n";
import { MobileBottomBar } from "./MobileBottomBar";
import { ProductsProvider } from "./productsStore";
import { SeoProvider, type SeoCollector } from "./seo";
import { RouteTitleTransitionMain } from "./shell/RouteTitleTransitionMain";
import { UpcomingBookingBanner } from "./shell/UpcomingBookingBanner";
import { TreatmentsProvider } from "./treatmentsStore";
import { shouldAutoOpenWelcomePrivacyModal, WelcomePrivacyModal } from "./WelcomePrivacyModal";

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

/** Root desktop web layout combining locale context, SEO metadata context, cart state, centers store, treatments store, sticky header, main viewport, footer, mobile bottom bar, and slide-over bag. */
export function DesktopShell(props: DesktopShellProps) {
  const [welcomeOpen, setWelcomeOpen] = createSignal(false);

  onMount(() => {
    if (isServer || typeof window === "undefined") return;
    if (props.showWelcomeModal !== false && shouldAutoOpenWelcomePrivacyModal()) {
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
