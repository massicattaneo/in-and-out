export {
  CustomerHomePage,
  CustomerPlatformProvider,
  useCustomerPlatform,
  type CustomerPlatformAdapter,
} from "./CustomerHomePage";
export { CartDrawer, type CartDrawerProps } from "./desktop/CartDrawer";
export { CartProvider, useCart, type CartItem, type CartItemKind } from "./desktop/cartStore";
export {
  CentersProvider,
  useCenters,
  type CentersContextValue,
  type CentersProviderProps,
} from "./desktop/centersStore";
export {
  DesktopCentersSection,
  type DesktopCentersSectionProps,
} from "./desktop/DesktopCentersSection";
export {
  DesktopTreatmentsSection,
  type DesktopTreatmentsSectionProps,
} from "./desktop/DesktopTreatmentsSection";
export {
  DesktopTreatmentsPage,
  type DesktopTreatmentsPageProps,
} from "./desktop/DesktopTreatmentsPage";
export {
  DesktopTreatmentCategoryPage,
  type DesktopTreatmentCategoryPageProps,
} from "./desktop/DesktopTreatmentCategoryPage";
export {
  DesktopTreatmentDetailPage,
  type DesktopTreatmentDetailPageProps,
} from "./desktop/DesktopTreatmentDetailPage";
export {
  renderSeoHeadTags,
  SeoHead,
  SeoProvider,
  type SeoAlternates,
  type SeoCollector,
  type SeoMetadata,
  type SeoProviderProps,
} from "./desktop/seo";
export {
  detectLocaleFromPath,
  getLocaleBasePath,
  getTreatmentsBasePath,
} from "./desktop/treatmentHelpers";
export { TreatmentCard, type TreatmentCardProps } from "./desktop/TreatmentCard";
export { DesktopFooter } from "./desktop/DesktopFooter";
export { DesktopHeader, type DesktopHeaderProps } from "./desktop/DesktopHeader";
export { DesktopHomePage, type DesktopHomePageProps } from "./desktop/DesktopHomePage";
export { DesktopShell, type DesktopShellProps } from "./desktop/DesktopShell";
export { COPY, LocaleProvider, useLocale, type Locale, type LocalizedText } from "./desktop/i18n";
export { MobileBottomBar, type MobileBottomBarProps } from "./desktop/MobileBottomBar";
export {
  TreatmentsProvider,
  useTreatments,
  type TreatmentsContextValue,
  type TreatmentsProviderProps,
} from "./desktop/treatmentsStore";
