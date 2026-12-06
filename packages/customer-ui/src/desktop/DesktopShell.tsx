import type { PublicCenter, PublicTreatment } from "@in-and-out/domain";
import type { ParentProps } from "solid-js";
import { CartDrawer } from "./CartDrawer";
import { CartProvider } from "./cartStore";
import { CentersProvider } from "./centersStore";
import { DesktopFooter } from "./DesktopFooter";
import { DesktopHeader } from "./DesktopHeader";
import { LocaleProvider, type Locale } from "./i18n";
import { MobileBottomBar } from "./MobileBottomBar";
import { SeoProvider, type SeoCollector } from "./seo";
import { TreatmentsProvider } from "./treatmentsStore";

export interface DesktopShellProps extends ParentProps {
  initialLocale?: Locale;
  initialCenters?: PublicCenter[];
  fetchCenters?: () => Promise<PublicCenter[]>;
  initialSelectedCenterId?: string | null;
  initialTreatments?: PublicTreatment[];
  fetchTreatments?: () => Promise<PublicTreatment[]>;
  initialMostRequested?: PublicTreatment[];
  fetchMostRequested?: () => Promise<PublicTreatment[]>;
  seoCollector?: SeoCollector;
  onBookClick?: () => void;
  onAccountClick?: () => void;
  onCheckoutClick?: () => void;
}

/** Root desktop web layout combining locale context, SEO metadata context, cart state, centers store, treatments store, sticky header, main viewport, footer, mobile bottom bar, and slide-over bag. */
export function DesktopShell(props: DesktopShellProps) {
  return (
    <SeoProvider collector={props.seoCollector}>
      <LocaleProvider initialLocale={props.initialLocale}>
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
          <CartProvider>
            <div
              id="top"
              class="flex min-h-dvh flex-col bg-[#eeeeee] pb-[calc(4.25rem+env(safe-area-inset-bottom))] text-[#111111] lg:pb-0"
            >
              <DesktopHeader
                onBookClick={props.onBookClick}
                onAccountClick={props.onAccountClick}
              />
              <main class="flex-1">{props.children}</main>
              <DesktopFooter />
              <MobileBottomBar
                onBookClick={props.onBookClick}
                onAccountClick={props.onAccountClick}
              />
              <CartDrawer onCheckoutClick={props.onCheckoutClick} />
            </div>
          </CartProvider>
        </TreatmentsProvider>
      </CentersProvider>
    </LocaleProvider>
    </SeoProvider>
  );
}
