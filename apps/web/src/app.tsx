import { createApiClient, type ApiClient } from "@in-and-out/api-client";
import {
  CustomerPlatformProvider,
  DesktopHomePage,
  DesktopShell,
  DesktopTreatmentCategoryPage,
  DesktopTreatmentDetailPage,
  DesktopTreatmentsPage,
  type SeoCollector,
} from "@in-and-out/customer-ui";
import { Route, Router } from "@solidjs/router";

export interface AppProps {
  apiBaseUrl?: string;
  apiClient?: ApiClient;
  url?: string;
  seoCollector?: SeoCollector;
}

function extractCenterFromUrl(url?: string): string | null {
  if (!url) return null;
  const parsed = new URL(url, "http://localhost");
  const center = parsed.searchParams.get("centro");
  return center?.trim() ? center.trim() : null;
}

export function App(props: AppProps = {}) {
  const apiClient =
    props.apiClient ??
    createApiClient({
      baseUrl: props.apiBaseUrl ?? import.meta.env.VITE_API_URL ?? "http://localhost:4000",
    });

  return (
    <CustomerPlatformProvider adapter={{ platform: "web", apiClient }}>
      <Router
        url={props.url}
        root={(routeProps) => (
          <DesktopShell
            initialSelectedCenterId={extractCenterFromUrl(props.url)}
            seoCollector={props.seoCollector}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/" component={DesktopHomePage} />
        <Route path="/tratamientos" component={DesktopTreatmentsPage} />
        <Route path="/tratamientos/:categorySlug" component={DesktopTreatmentCategoryPage} />
        <Route
          path="/tratamientos/:categorySlug/:treatmentSlug"
          component={DesktopTreatmentDetailPage}
        />
        <Route path="*" component={DesktopHomePage} />
      </Router>
    </CustomerPlatformProvider>
  );
}
