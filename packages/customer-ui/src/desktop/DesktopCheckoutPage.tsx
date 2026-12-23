import {
  stripTrailingSlashes,
  type CheckoutOrderConfirmation,
  type CheckoutQuoteResponse,
  type SabadellCheckoutConfig,
} from "@in-and-out/domain";
import { createSignal, Show } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useAuth } from "./authStore";
import { AuthModal } from "./AuthModal";
import { useCart } from "./cartStore";
import { CheckoutConfirmationSection } from "./checkout/CheckoutConfirmationSection";
import { CheckoutContactSection } from "./checkout/CheckoutContactSection";
import { CheckoutEmptyState } from "./checkout/CheckoutEmptyState";
import { CheckoutHeader } from "./checkout/CheckoutHeader";
import { CheckoutOrderSummary } from "./checkout/CheckoutOrderSummary";
import { CheckoutPaymentSection } from "./checkout/CheckoutPaymentSection";
import { CheckoutShippingSection } from "./checkout/CheckoutShippingSection";
import { CheckoutStatusBanners } from "./checkout/CheckoutStatusBanners";
import { CheckoutTermsModal } from "./checkout/CheckoutTermsModal";
import {
  createCheckoutFormState,
  type CheckoutFormState,
} from "./checkout/createCheckoutFormState";
import {
  createCheckoutQuoteState,
  type CheckoutQuoteState,
} from "./checkout/createCheckoutQuoteState";
import { createCheckoutUrlState } from "./checkout/createCheckoutUrlState";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { getCheckoutBasePath } from "./treatmentHelpers";

export interface DesktopCheckoutPageProps {
  initialConfig?: SabadellCheckoutConfig;
  initialQuote?: CheckoutQuoteResponse;
  initialConfirmation?: CheckoutOrderConfirmation;
  fetchConfig?: () => Promise<SabadellCheckoutConfig>;
  fetchQuote?: (payload: {
    items: Array<{
      id: string;
      kind: "product" | "treatment" | "bonus" | "beautyParty";
      quantity: number;
    }>;
    gifts: Array<{ name: string; treatmentIds: string[]; credit: number; message?: string }>;
  }) => Promise<CheckoutQuoteResponse>;
  confirmOrder?: (params: {
    orderId: string;
    token?: string;
  }) => Promise<CheckoutOrderConfirmation>;
}

function CheckoutFormAndSummary(props: {
  apiBaseUrl: string;
  rawApiBaseUrl: string | undefined;
  errorMessage: string | null;
  quoteState: CheckoutQuoteState;
  formState: CheckoutFormState;
  onOpenAuthModal: () => void;
  onOpenTermsModal: () => void;
}) {
  const auth = useAuth();
  const cart = useCart();

  return (
    <>
      <CheckoutStatusBanners
        errorMessage={props.errorMessage}
        requiresAuthBlock={props.quoteState.requiresAuthBlock()}
        authLoading={auth.loading()}
        authenticated={auth.authenticated()}
        onOpenAuthModal={() => props.onOpenAuthModal()}
      />

      <div class="grid gap-3 sm:gap-8 lg:grid-cols-12 lg:items-start">
        <div class="space-y-3 sm:space-y-6 lg:col-span-7">
          <CheckoutContactSection
            email={props.formState.email()}
            onEmailInput={props.formState.setEmail}
            authenticated={auth.authenticated()}
            userEmail={auth.user()?.email}
          />

          <Show when={props.quoteState.hasProducts()}>
            <CheckoutShippingSection
              remainingForFreeShippingEur={props.quoteState.remainingForFreeShippingEur()}
              isGiftShipping={props.formState.isGiftShipping()}
              onGiftShippingChange={props.formState.setIsGiftShipping}
              shipName={props.formState.shipName()}
              onShipNameInput={props.formState.setShipName}
              shipPhone={props.formState.shipPhone()}
              onShipPhoneInput={props.formState.setShipPhone}
              shipAddress={props.formState.shipAddress()}
              onShipAddressInput={props.formState.setShipAddress}
              shipCity={props.formState.shipCity()}
              onShipCityInput={props.formState.setShipCity}
              shipCap={props.formState.shipCap()}
              onShipCapInput={props.formState.setShipCap}
            />
          </Show>

          <CheckoutPaymentSection
            checkoutConfig={props.quoteState.checkoutConfig()}
            apiBaseUrl={props.apiBaseUrl}
            serializedCheckoutPayload={props.formState.serializedCheckoutPayload()}
            cardHolder={props.formState.cardHolder()}
            onCardHolderInput={props.formState.setCardHolder}
            expMonth={props.formState.expMonth()}
            onExpMonthInput={props.formState.setExpMonth}
            expYear={props.formState.expYear()}
            onExpYearInput={props.formState.setExpYear}
            acceptTerms={props.formState.acceptTerms()}
            onAcceptTermsChange={props.formState.setAcceptTerms}
            onOpenTermsModal={() => props.onOpenTermsModal()}
            canPay={props.formState.canPay()}
            submitting={props.formState.submitting()}
            displayTotalEur={props.quoteState.displayTotalEur()}
            onRefreshNonce={props.formState.refreshCheckoutNonce}
            validateBeforeSubmit={props.formState.validateBeforeSubmit}
            onValidationError={props.formState.setValidationError}
            onSubmittingChange={props.formState.setSubmitting}
          />
        </div>

        <CheckoutOrderSummary
          items={cart.items()}
          apiBaseUrl={props.rawApiBaseUrl}
          displaySubtotalEur={props.quoteState.displaySubtotalEur()}
          displayDiscountEur={props.quoteState.displayDiscountEur()}
          appliedBonuses={cart.appliedBonuses()}
          hasProducts={props.quoteState.hasProducts()}
          shippingFeeEur={props.quoteState.shippingFeeEur()}
          displayTotalEur={props.quoteState.displayTotalEur()}
          onUpdateQuantity={cart.updateQuantity}
          onRemoveItem={cart.removeItem}
        />
      </div>
    </>
  );
}

export function DesktopCheckoutPage(props: DesktopCheckoutPageProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const platform = useCustomerPlatform();
  const cart = useCart();

  const [termsModalOpen, setTermsModalOpen] = createSignal(false);
  const [authModalOpen, setAuthModalOpen] = createSignal(false);

  const apiBaseUrl = () => stripTrailingSlashes(platform().apiBaseUrl ?? "");

  const urlState = createCheckoutUrlState({
    apiBaseUrl,
    initialConfirmation: () => props.initialConfirmation,
    confirmOrder: () => props.confirmOrder,
    addItem: cart.addItem,
    clearCart: cart.clearCart,
  });

  const quoteState = createCheckoutQuoteState({
    initialConfig: () => props.initialConfig,
    initialQuote: () => props.initialQuote,
    fetchConfig: () => props.fetchConfig,
    fetchQuote: () => props.fetchQuote,
    items: cart.items,
    subtotal: cart.subtotal,
    bundleDiscount: cart.bundleDiscount,
    total: cart.total,
  });

  const formState = createCheckoutFormState({
    items: cart.items,
    checkoutConfig: quoteState.checkoutConfig,
    quotePayload: quoteState.quotePayload,
    hasProducts: quoteState.hasProducts,
    requiresAuthBlock: quoteState.requiresAuthBlock,
    totalCents: quoteState.totalCents,
    locale,
  });

  return (
    <div class="mx-auto max-w-6xl px-2 py-8 sm:px-6 sm:py-12">
      <SeoHead
        title={t(COPY.checkout.seoTitle)}
        description={t(COPY.checkout.seoDesc)}
        canonicalPath={getCheckoutBasePath(locale())}
        alternates={{ es: "/es/cesta", en: "/en/checkout" }}
      />

      <CheckoutHeader />

      <Show when={urlState.isReturningSuccess() || urlState.confirmation()}>
        <CheckoutConfirmationSection
          confirmLoading={urlState.confirmLoading()}
          confirmation={urlState.confirmation()}
          confirmError={urlState.confirmError()}
          returnOrderId={urlState.returnParams().orderId}
          returnToken={urlState.returnParams().token}
          apiBaseUrl={platform().apiBaseUrl}
          authenticated={auth.authenticated()}
          onRetry={(orderId, token) => void urlState.verifyReturnedOrder(orderId, token)}
        />
      </Show>

      <Show when={!urlState.isReturningSuccess() && !urlState.confirmation()}>
        <Show
          when={cart.items().length > 0}
          fallback={<CheckoutEmptyState pendingAddCart={urlState.pendingAddCart()} />}
        >
          <CheckoutFormAndSummary
            apiBaseUrl={apiBaseUrl()}
            rawApiBaseUrl={platform().apiBaseUrl}
            errorMessage={formState.validationError() ?? urlState.urlErrorBanner()}
            quoteState={quoteState}
            formState={formState}
            onOpenAuthModal={() => setAuthModalOpen(true)}
            onOpenTermsModal={() => setTermsModalOpen(true)}
          />
        </Show>
      </Show>

      <Show when={termsModalOpen()}>
        <CheckoutTermsModal
          onClose={() => setTermsModalOpen(false)}
          onAccept={() => {
            formState.setAcceptTerms(true);
            setTermsModalOpen(false);
          }}
        />
      </Show>

      <AuthModal
        open={authModalOpen()}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={() => {
          setAuthModalOpen(false);
          quoteState.refetchQuote();
        }}
        redirectTarget={getCheckoutBasePath(locale())}
        eyebrow={t(COPY.checkout.loginSuggestEyebrow)}
        title={t(COPY.checkout.loginSuggestTitle)}
        subtitle={t(COPY.checkout.loginModalSubtitle)}
      />
    </div>
  );
}
