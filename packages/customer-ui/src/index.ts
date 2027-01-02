export {
  CustomerHomePage,
  CustomerPlatformProvider,
  useCustomerPlatform,
  type CustomerPlatformAdapter,
} from "./CustomerHomePage";
export {
  AuthProvider,
  useAuth,
  type AuthContextValue,
  type AuthProviderProps,
} from "./desktop/authStore";
export {
  BeautyPartiesProvider,
  useBeautyParties,
  type BeautyPartiesContextValue,
  type BeautyPartiesProviderProps,
} from "./desktop/beautyPartiesStore";
export { getBeautyPartiesBasePath, getBeautyPartyHref } from "./desktop/beautyPartyHelpers";
export { BeautyPartyCard, type BeautyPartyCardProps } from "./desktop/BeautyPartyCard";
export {
  DesktopBeautyPartiesPage,
  type DesktopBeautyPartiesPageProps,
} from "./desktop/DesktopBeautyPartiesPage";
export {
  DesktopBeautyPartyDetailPage,
  type DesktopBeautyPartyDetailPageProps,
} from "./desktop/DesktopBeautyPartyDetailPage";
export {
  BonusesProvider,
  useBonuses,
  type BonusesContextValue,
  type BonusesProviderProps,
} from "./desktop/bonusesStore";
export { CartDrawer, type CartDrawerProps } from "./desktop/CartDrawer";
export {
  CartProvider,
  EMPTY_GIFT_DRAFT,
  useCart,
  type CartItem,
  type CartItemKind,
  type GiftCartConfig,
  type GiftDraft,
} from "./desktop/cartStore";
export {
  CentersProvider,
  useCenters,
  type CentersContextValue,
  type CentersProviderProps,
} from "./desktop/centersStore";
export {
  DesktopAccountPage,
  type AccountTabId,
  type DesktopAccountPageProps,
} from "./desktop/DesktopAccountPage";
export { AuthCard, type AuthCardProps, type AuthTabMode } from "./desktop/AuthCard";
export { AuthModal, type AuthModalProps, type AuthModalSummary } from "./desktop/AuthModal";
export { DesktopAuthPage, type DesktopAuthPageProps } from "./desktop/DesktopAuthPage";
export {
  DesktopBookingPage,
  toMadridDateStr,
  type DesktopBookingPageProps,
} from "./desktop/DesktopBookingPage";
export { DesktopBonusesPage, type DesktopBonusesPageProps } from "./desktop/DesktopBonusesPage";
export { DesktopCareersPage, type DesktopCareersPageProps } from "./desktop/DesktopCareersPage";
export { DesktopCommentsPage, type DesktopCommentsPageProps } from "./desktop/DesktopCommentsPage";
export {
  AppointmentFeedbackModal,
  FEEDBACK_DISMISSED_STORAGE_KEY,
  type AppointmentFeedbackModalProps,
} from "./desktop/AppointmentFeedbackModal";
export { ReviewComposerModal, type ReviewComposerModalProps } from "./desktop/ReviewComposerModal";
export { DesktopPrivacyPage } from "./desktop/DesktopPrivacyPage";
export { DesktopTermsPage } from "./desktop/DesktopTermsPage";
export { DesktopNewsletterPage } from "./desktop/DesktopNewsletterPage";
export {
  DesktopCentersSection,
  type DesktopCentersSectionProps,
} from "./desktop/DesktopCentersSection";
export { DesktopGiftCardPage, type DesktopGiftCardPageProps } from "./desktop/DesktopGiftCardPage";
export { DesktopGiftPage, type DesktopGiftPageProps } from "./desktop/DesktopGiftPage";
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
export { DesktopProductsPage, type DesktopProductsPageProps } from "./desktop/DesktopProductsPage";
export {
  DesktopProductCategoryPage,
  type DesktopProductCategoryPageProps,
} from "./desktop/DesktopProductCategoryPage";
export {
  DesktopProductDetailPage,
  type DesktopProductDetailPageProps,
} from "./desktop/DesktopProductDetailPage";
export { ProductCard, type ProductCardProps } from "./desktop/ProductCard";
export {
  ProductsProvider,
  useProducts,
  type ProductsContextValue,
  type ProductsProviderProps,
} from "./desktop/productsStore";
export { getProductsBasePath } from "./desktop/productHelpers";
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
  buildGiftPdfPreviewUrl,
  buildOrderPdfUrl,
  buildQrCodeUrl,
  detectLocaleFromPath,
  getAccountBasePath,
  getBonusesBasePath,
  getBookingBasePath,
  getBookingHref,
  getCareersBasePath,
  getCommentsBasePath,
  getGiftBasePath,
  getGiftCardBasePath,
  getGiftCardHref,
  getLocaleBasePath,
  getLoginBasePath,
  getNewsletterBasePath,
  getNewsBasePath,
  getPrivacyBasePath,
  getTermsBasePath,
  getTreatmentsBasePath,
  REVIEW_SUBMITTED_EVENT,
  sanitizeInternalRedirect,
  type GiftPdfPreviewParams,
} from "./desktop/treatmentHelpers";
export { TreatmentCard, type TreatmentCardProps } from "./desktop/TreatmentCard";
export { DesktopFooter } from "./desktop/DesktopFooter";
export { DesktopHeader, type DesktopHeaderProps } from "./desktop/DesktopHeader";
export {
  DesktopHighlightsSection,
  type DesktopHighlightsSectionProps,
} from "./desktop/DesktopHighlightsSection";
export { DesktopNewsPage, type DesktopNewsPageProps } from "./desktop/DesktopNewsPage";
export {
  DesktopNewsDetailPage,
  type DesktopNewsDetailPageProps,
} from "./desktop/DesktopNewsDetailPage";
export { DesktopHomePage, type DesktopHomePageProps } from "./desktop/DesktopHomePage";
export { DesktopShell, type DesktopShellProps } from "./desktop/DesktopShell";
export {
  HomeHighlightsProvider,
  useHomeHighlights,
  type HomeHighlightsContextValue,
  type HomeHighlightsProviderProps,
} from "./desktop/homeHighlightsStore";
export {
  COPY,
  LocaleProvider,
  PREFERRED_LOCALE_COOKIE_NAME,
  PREFERRED_LOCALE_STORAGE_KEY,
  parsePreferredLocaleCookie,
  persistPreferredLocale,
  readPreferredLocale,
  useLocale,
  type Locale,
  type LocalizedText,
} from "./desktop/i18n";
export { MobileBottomBar, type MobileBottomBarProps } from "./desktop/MobileBottomBar";
export {
  TreatmentsProvider,
  useTreatments,
  type TreatmentsContextValue,
  type TreatmentsProviderProps,
} from "./desktop/treatmentsStore";
export {
  WELCOME_PRIVACY_STORAGE_KEY,
  WelcomePrivacyModal,
  hasAcceptedWelcomePrivacy,
  isSearchCrawlerUserAgent,
  persistWelcomePrivacyAcceptance,
  shouldAutoOpenWelcomePrivacyModal,
  type WelcomePrivacyModalProps,
} from "./desktop/WelcomePrivacyModal";
