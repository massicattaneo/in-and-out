import type { SabadellCheckoutConfig } from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, type Accessor, type Setter } from "solid-js";
import { useAuth } from "../authStore";
import type { CartItem } from "../cartStore";
import { COPY, useLocale, type Locale } from "../i18n";
import {
  buildSerializedCheckoutPayload,
  createCheckoutNonce,
  isShippingFieldsValid,
  isValidEmail,
  type CheckoutQuoteRequest,
} from "./checkoutModel";

export interface CheckoutFormStateOptions {
  items: Accessor<readonly CartItem[]>;
  checkoutConfig: Accessor<SabadellCheckoutConfig>;
  quotePayload: Accessor<CheckoutQuoteRequest>;
  hasProducts: Accessor<boolean>;
  requiresAuthBlock: Accessor<boolean>;
  totalCents: Accessor<number>;
  locale: Accessor<Locale>;
}

export interface CheckoutFormState {
  email: Accessor<string>;
  setEmail: Setter<string>;
  shipName: Accessor<string>;
  setShipName: Setter<string>;
  shipPhone: Accessor<string>;
  setShipPhone: Setter<string>;
  shipAddress: Accessor<string>;
  setShipAddress: Setter<string>;
  shipCity: Accessor<string>;
  setShipCity: Setter<string>;
  shipCap: Accessor<string>;
  setShipCap: Setter<string>;
  isGiftShipping: Accessor<boolean>;
  setIsGiftShipping: Setter<boolean>;
  cardHolder: Accessor<string>;
  setCardHolder: Setter<string>;
  expMonth: Accessor<string>;
  setExpMonth: Setter<string>;
  expYear: Accessor<string>;
  setExpYear: Setter<string>;
  acceptTerms: Accessor<boolean>;
  setAcceptTerms: Setter<boolean>;
  submitting: Accessor<boolean>;
  setSubmitting: Setter<boolean>;
  validationError: Accessor<string | null>;
  setValidationError: Setter<string | null>;
  canPay: Accessor<boolean>;
  serializedCheckoutPayload: Accessor<string>;
  refreshCheckoutNonce: () => void;
  validateBeforeSubmit: () => string | null;
}

function prefillFieldIfBlank(
  current: Accessor<string>,
  setter: Setter<string>,
  candidate: string | null | undefined,
): void {
  if (!current().trim() && candidate) {
    setter(candidate);
  }
}

function setupAuthPrefillEffect(params: {
  email: Accessor<string>;
  setEmail: Setter<string>;
  shipName: Accessor<string>;
  setShipName: Setter<string>;
  cardHolder: Accessor<string>;
  setCardHolder: Setter<string>;
  shipPhone: Accessor<string>;
  setShipPhone: Setter<string>;
}): void {
  const auth = useAuth();

  createEffect(() => {
    const user = auth.user();
    if (!user) return;
    const fullName = [user.name, user.surname].filter(Boolean).join(" ").trim();
    prefillFieldIfBlank(params.email, params.setEmail, user.email);
    prefillFieldIfBlank(params.shipName, params.setShipName, fullName);
    prefillFieldIfBlank(params.cardHolder, params.setCardHolder, fullName);
    prefillFieldIfBlank(params.shipPhone, params.setShipPhone, user.phone);
  });
}

function createCheckoutFormSignals() {
  const [email, setEmail] = createSignal("");
  const [shipName, setShipName] = createSignal("");
  const [shipPhone, setShipPhone] = createSignal("");
  const [shipAddress, setShipAddress] = createSignal("");
  const [shipCity, setShipCity] = createSignal("");
  const [shipCap, setShipCap] = createSignal("");
  const [isGiftShipping, setIsGiftShipping] = createSignal(false);
  const [cardHolder, setCardHolder] = createSignal("");
  const [expMonth, setExpMonth] = createSignal("");
  const [expYear, setExpYear] = createSignal("");
  const [acceptTerms, setAcceptTerms] = createSignal(false);
  const [submitting, setSubmitting] = createSignal(false);
  const [validationError, setValidationError] = createSignal<string | null>(null);
  const [checkoutNonce, setCheckoutNonce] = createSignal(createCheckoutNonce());

  return {
    email,
    setEmail,
    shipName,
    setShipName,
    shipPhone,
    setShipPhone,
    shipAddress,
    setShipAddress,
    shipCity,
    setShipCity,
    shipCap,
    setShipCap,
    isGiftShipping,
    setIsGiftShipping,
    cardHolder,
    setCardHolder,
    expMonth,
    setExpMonth,
    expYear,
    setExpYear,
    acceptTerms,
    setAcceptTerms,
    submitting,
    setSubmitting,
    validationError,
    setValidationError,
    checkoutNonce,
    setCheckoutNonce,
  };
}

function createCheckoutFormDerived(
  options: CheckoutFormStateOptions,
  signals: ReturnType<typeof createCheckoutFormSignals>,
) {
  const { t } = useLocale();
  const shippingFields = () => ({
    name: signals.shipName(),
    phone: signals.shipPhone(),
    address: signals.shipAddress(),
    city: signals.shipCity(),
    cap: signals.shipCap(),
    isGift: signals.isGiftShipping(),
  });

  const isShippingValid = createMemo(
    () => !options.hasProducts() || isShippingFieldsValid(shippingFields()),
  );

  const canPay = createMemo(
    () =>
      options.items().length > 0 &&
      options.checkoutConfig().enabled &&
      Boolean(options.checkoutConfig().jetId) &&
      !options.requiresAuthBlock() &&
      isValidEmail(signals.email()) &&
      isShippingValid() &&
      signals.acceptTerms() &&
      options.totalCents() > 0 &&
      !signals.submitting(),
  );

  const serializedCheckoutPayload = createMemo(() =>
    buildSerializedCheckoutPayload({
      email: signals.email(),
      quoteRequest: options.quotePayload(),
      hasProducts: options.hasProducts(),
      shipping: shippingFields(),
      totalCents: options.totalCents(),
      locale: options.locale(),
      checkoutNonce: signals.checkoutNonce(),
    }),
  );

  const validateBeforeSubmit = (): string | null => {
    if (!isValidEmail(signals.email())) return t(COPY.checkout.emailInvalidHint);
    if (options.hasProducts() && !isShippingValid())
      return t(COPY.checkout.errors.invalid_shipping);
    if (!signals.acceptTerms()) return t(COPY.checkout.errors.generic);
    return null;
  };

  return { canPay, serializedCheckoutPayload, validateBeforeSubmit };
}

export function createCheckoutFormState(options: CheckoutFormStateOptions): CheckoutFormState {
  const signals = createCheckoutFormSignals();

  setupAuthPrefillEffect({
    email: signals.email,
    setEmail: signals.setEmail,
    shipName: signals.shipName,
    setShipName: signals.setShipName,
    cardHolder: signals.cardHolder,
    setCardHolder: signals.setCardHolder,
    shipPhone: signals.shipPhone,
    setShipPhone: signals.setShipPhone,
  });

  const derived = createCheckoutFormDerived(options, signals);

  return {
    ...signals,
    ...derived,
    refreshCheckoutNonce: () => signals.setCheckoutNonce(createCheckoutNonce()),
  };
}
