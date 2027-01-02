import { createApiClient, type ApiClient } from "@in-and-out/api-client";
import { CustomerPlatformProvider } from "@in-and-out/customer-ui/CustomerHomePage";
import { DesktopHomePage } from "@in-and-out/customer-ui/desktop/DesktopHomePage";
import { DesktopShell } from "@in-and-out/customer-ui/desktop/DesktopShell";
import { readPreferredLocale, type Locale } from "@in-and-out/customer-ui/desktop/i18n";
import type { SeoCollector } from "@in-and-out/customer-ui/desktop/seo";
import {
  detectLocaleFromPath,
  getLocaleBasePath,
} from "@in-and-out/customer-ui/desktop/treatmentHelpers";
import { Navigate, Route, Router, useLocation } from "@solidjs/router";
import { createEffect, lazy, onCleanup, Show, Suspense } from "solid-js";
import { isServer } from "solid-js/web";
import { useAiModeState } from "./ai/useAiModeState";
import {
  ensureGoogleAnalyticsLoaded,
  resolveGaMeasurementId,
  trackGoogleAnalyticsPageView,
} from "./analytics/googleAnalytics";
import { syncSeasonalOverlay, teardownSeasonalOverlay } from "./seasonal/scheduleSeasonalOverlay";

const AiModeOverlay = lazy(() =>
  import("./ai/AiModeOverlay").then((m) => ({
    default: m.AiModeOverlay,
  })),
);

const DesktopAccountPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopAccountPage").then((m) => ({
    default: m.DesktopAccountPage,
  })),
);
const DesktopAuthPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopAuthPage").then((m) => ({
    default: m.DesktopAuthPage,
  })),
);
const DesktopBeautyPartiesPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopBeautyPartiesPage").then((m) => ({
    default: m.DesktopBeautyPartiesPage,
  })),
);
const DesktopBeautyPartyDetailPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopBeautyPartyDetailPage").then((m) => ({
    default: m.DesktopBeautyPartyDetailPage,
  })),
);
const DesktopBonusesPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopBonusesPage").then((m) => ({
    default: m.DesktopBonusesPage,
  })),
);
const DesktopBonusDetailPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopBonusDetailPage").then((m) => ({
    default: m.DesktopBonusDetailPage,
  })),
);
const DesktopBookingPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopBookingPage").then((m) => ({
    default: m.DesktopBookingPage,
  })),
);
const DesktopCareersPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopCareersPage").then((m) => ({
    default: m.DesktopCareersPage,
  })),
);
const DesktopCenterDetailPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopCenterDetailPage").then((m) => ({
    default: m.DesktopCenterDetailPage,
  })),
);
const DesktopCheckoutPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopCheckoutPage").then((m) => ({
    default: m.DesktopCheckoutPage,
  })),
);
const DesktopCommentsPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopCommentsPage").then((m) => ({
    default: m.DesktopCommentsPage,
  })),
);
const DesktopGiftCardPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopGiftCardPage").then((m) => ({
    default: m.DesktopGiftCardPage,
  })),
);
const DesktopGiftPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopGiftPage").then((m) => ({
    default: m.DesktopGiftPage,
  })),
);
const DesktopNewsDetailPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopNewsDetailPage").then((m) => ({
    default: m.DesktopNewsDetailPage,
  })),
);
const DesktopNewsPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopNewsPage").then((m) => ({
    default: m.DesktopNewsPage,
  })),
);
const DesktopNewsletterPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopNewsletterPage").then((m) => ({
    default: m.DesktopNewsletterPage,
  })),
);
const DesktopPhotosPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopPhotosPage").then((m) => ({
    default: m.DesktopPhotosPage,
  })),
);
const DesktopPriceListPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopPriceListPage").then((m) => ({
    default: m.DesktopPriceListPage,
  })),
);
const DesktopPrivacyPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopPrivacyPage").then((m) => ({
    default: m.DesktopPrivacyPage,
  })),
);
const DesktopProductCategoryPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopProductCategoryPage").then((m) => ({
    default: m.DesktopProductCategoryPage,
  })),
);
const DesktopProductDetailPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopProductDetailPage").then((m) => ({
    default: m.DesktopProductDetailPage,
  })),
);
const DesktopProductsPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopProductsPage").then((m) => ({
    default: m.DesktopProductsPage,
  })),
);
const DesktopTermsPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopTermsPage").then((m) => ({
    default: m.DesktopTermsPage,
  })),
);
const DesktopTreatmentCategoryPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopTreatmentCategoryPage").then((m) => ({
    default: m.DesktopTreatmentCategoryPage,
  })),
);
const DesktopTreatmentDetailPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopTreatmentDetailPage").then((m) => ({
    default: m.DesktopTreatmentDetailPage,
  })),
);
const DesktopTreatmentsPage = lazy(() =>
  import("@in-and-out/customer-ui/desktop/DesktopTreatmentsPage").then((m) => ({
    default: m.DesktopTreatmentsPage,
  })),
);

export interface AppProps {
  apiBaseUrl?: string;
  apiClient?: ApiClient;
  url?: string;
  preferredLocale?: Locale;
  seoCollector?: SeoCollector;
}

function extractCenterFromUrl(url?: string): string | null {
  if (!url) return null;
  const parsed = new URL(url, "http://localhost");
  const center = parsed.searchParams.get("centro");
  return center?.trim() ? center.trim() : null;
}

function GoogleAnalyticsRouteEffect() {
  if (!isServer) {
    const location = useLocation();
    const measurementId = resolveGaMeasurementId();
    let initialized = false;
    let lastTrackedPath = "";

    createEffect(() => {
      const currentPath = `${location.pathname}${location.search}`;
      if (!initialized) {
        initialized = true;
        lastTrackedPath = currentPath;
        ensureGoogleAnalyticsLoaded(measurementId);
        return;
      }
      if (currentPath === lastTrackedPath) return;
      lastTrackedPath = currentPath;
      // Delay slightly so Solid route SEO `<title>` updates before recording the SPA page_view.
      queueMicrotask(() => {
        trackGoogleAnalyticsPageView({ measurementId, path: currentPath });
      });
    });
  }

  return null;
}

function SeasonalHomepageEffect(props: { apiClient: ApiClient }) {
  if (!isServer) {
    const location = useLocation();

    createEffect(() => {
      syncSeasonalOverlay({
        pathname: location.pathname,
        search: location.search,
        fetchActiveAnimation: () => props.apiClient.seasonal.animation.query(),
      });
    });

    onCleanup(() => {
      teardownSeasonalOverlay();
    });
  }

  return null;
}

export function App(props: AppProps = {}) {
  const resolvedApiBaseUrl =
    props.apiBaseUrl ?? import.meta.env.VITE_API_URL ?? "http://localhost:4000";

  const apiClient =
    props.apiClient ??
    createApiClient({
      baseUrl: resolvedApiBaseUrl,
    });

  const resolvedUrl =
    props.url ??
    (!isServer && typeof window !== "undefined"
      ? `${window.location.pathname}${window.location.search}`
      : "/es");

  const fallbackLocalePath = () =>
    getLocaleBasePath(props.preferredLocale ?? readPreferredLocale() ?? "es");

  const {
    aiAvailable,
    aiOpen,
    setAiOpen,
    aiMounted,
    setAiMounted,
    aiMessages,
    setAiMessages,
    quotaLimitUntil,
    quotaModalOpen,
    toggleAiMode,
    handleQuotaExceeded,
    handleAiDisabled,
    dismissQuotaModal,
  } = useAiModeState(resolvedApiBaseUrl);

  return (
    <CustomerPlatformProvider
      adapter={{ platform: "web", apiBaseUrl: resolvedApiBaseUrl, apiClient }}
    >
      <Router
        url={props.url}
        root={(routeProps) => (
          <DesktopShell
            initialLocale={detectLocaleFromPath(resolvedUrl)}
            initialSelectedCenterId={extractCenterFromUrl(resolvedUrl)}
            seoCollector={props.seoCollector}
            aiModeAvailable={aiAvailable()}
            aiModeOpen={aiOpen()}
            onAiModeToggle={toggleAiMode}
          >
            <GoogleAnalyticsRouteEffect />
            <SeasonalHomepageEffect apiClient={apiClient} />
            <Suspense>{routeProps.children}</Suspense>
            <Show when={!isServer && aiMounted()}>
              <Suspense>
                <AiModeOverlay
                  open={aiOpen()}
                  apiBaseUrl={resolvedApiBaseUrl}
                  messages={aiMessages}
                  setMessages={setAiMessages}
                  onClose={() => setAiOpen(false)}
                  onExited={() => setAiMounted(false)}
                  onQuotaExceeded={handleQuotaExceeded}
                  onAiDisabled={handleAiDisabled}
                  quotaModalOpen={quotaModalOpen()}
                  quotaLimitUntil={quotaLimitUntil()}
                  onDismissQuotaModal={dismissQuotaModal}
                />
              </Suspense>
            </Show>
          </DesktopShell>
        )}
      >
        <Route path="/" component={() => <Navigate href={fallbackLocalePath()} />} />
        <Route path="/es" component={DesktopHomePage} />
        <Route path="/es/bonos" component={DesktopBonusesPage} />
        <Route path="/es/bonos/:bonusSlug" component={DesktopBonusDetailPage} />
        <Route path="/es/acceso" component={DesktopAuthPage} />
        <Route path="/es/reservar" component={DesktopBookingPage} />
        <Route path="/es/mi-cuenta" component={DesktopAccountPage} />
        <Route path="/es/cesta" component={DesktopCheckoutPage} />
        <Route path="/es/centros/:centerSlug" component={DesktopCenterDetailPage} />
        <Route path="/es/regala-belleza" component={DesktopGiftPage} />
        <Route path="/es/mi-tarjeta-regalo/:id" component={DesktopGiftCardPage} />
        <Route path="/es/tratamientos" component={DesktopTreatmentsPage} />
        <Route path="/es/tratamientos/:categorySlug" component={DesktopTreatmentCategoryPage} />
        <Route
          path="/es/tratamientos/:categorySlug/:treatmentSlug"
          component={DesktopTreatmentDetailPage}
        />
        <Route path="/es/productos" component={DesktopProductsPage} />
        <Route path="/es/productos/:categorySlug" component={DesktopProductCategoryPage} />
        <Route
          path="/es/productos/:categorySlug/:productSlug"
          component={DesktopProductDetailPage}
        />
        <Route path="/es/beauty-parties" component={DesktopBeautyPartiesPage} />
        <Route path="/es/beauty-parties/:partySlug" component={DesktopBeautyPartyDetailPage} />
        <Route path="/es/novedades" component={DesktopNewsPage} />
        <Route path="/es/novedades/:newsSlug" component={DesktopNewsDetailPage} />
        <Route path="/es/comentarios" component={DesktopCommentsPage} />
        <Route path="/es/fotos" component={DesktopPhotosPage} />
        <Route path="/es/tarifa-de-precios" component={DesktopPriceListPage} />
        <Route path="/es/trabaja-con-nosotros" component={DesktopCareersPage} />
        <Route path="/es/newsletter" component={DesktopNewsletterPage} />
        <Route path="/es/privacidad" component={DesktopPrivacyPage} />
        <Route path="/es/terminos-y-condiciones" component={DesktopTermsPage} />
        <Route path="/en" component={DesktopHomePage} />
        <Route path="/en/packs" component={DesktopBonusesPage} />
        <Route path="/en/packs/:bonusSlug" component={DesktopBonusDetailPage} />
        <Route path="/en/login" component={DesktopAuthPage} />
        <Route path="/en/book" component={DesktopBookingPage} />
        <Route path="/en/account" component={DesktopAccountPage} />
        <Route path="/en/checkout" component={DesktopCheckoutPage} />
        <Route path="/en/studios/:centerSlug" component={DesktopCenterDetailPage} />
        <Route path="/en/gift-beauty" component={DesktopGiftPage} />
        <Route path="/en/my-gift-card/:id" component={DesktopGiftCardPage} />
        <Route path="/en/treatments" component={DesktopTreatmentsPage} />
        <Route path="/en/treatments/:categorySlug" component={DesktopTreatmentCategoryPage} />
        <Route
          path="/en/treatments/:categorySlug/:treatmentSlug"
          component={DesktopTreatmentDetailPage}
        />
        <Route path="/en/products" component={DesktopProductsPage} />
        <Route path="/en/products/:categorySlug" component={DesktopProductCategoryPage} />
        <Route
          path="/en/products/:categorySlug/:productSlug"
          component={DesktopProductDetailPage}
        />
        <Route path="/en/beauty-parties" component={DesktopBeautyPartiesPage} />
        <Route path="/en/beauty-parties/:partySlug" component={DesktopBeautyPartyDetailPage} />
        <Route path="/en/news" component={DesktopNewsPage} />
        <Route path="/en/news/:newsSlug" component={DesktopNewsDetailPage} />
        <Route path="/en/comments" component={DesktopCommentsPage} />
        <Route path="/en/photos" component={DesktopPhotosPage} />
        <Route path="/en/price-list" component={DesktopPriceListPage} />
        <Route path="/en/work-with-us" component={DesktopCareersPage} />
        <Route path="/en/newsletter" component={DesktopNewsletterPage} />
        <Route path="/en/privacy" component={DesktopPrivacyPage} />
        <Route path="/en/terms" component={DesktopTermsPage} />
        <Route path="*" component={() => <Navigate href={fallbackLocalePath()} />} />
      </Router>
    </CustomerPlatformProvider>
  );
}
