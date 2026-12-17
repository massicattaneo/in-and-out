import {
  isBasicEmail,
  stripTrailingSlashes,
  type CheckoutOrderConfirmation,
  type CheckoutQuoteResponse,
  type CheckoutSubmitInput,
  type SabadellCheckoutConfig,
} from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { RouterContext } from "@solidjs/router";
import {
  batch,
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
  useContext,
} from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useAuth } from "./authStore";
import { AuthModal } from "./AuthModal";
import { useBeautyParties } from "./beautyPartiesStore";
import { useBonuses } from "./bonusesStore";
import { parseAddCartParam, resolveAddCartItems } from "./cartHelpers";
import { useCart, type CartItem } from "./cartStore";
import { COPY, useLocale } from "./i18n";
import { TermsAndConditionsContent } from "./DesktopTermsPage";
import { getProductsBasePath } from "./productHelpers";
import { useProducts } from "./productsStore";
import { SeoHead } from "./seo";
import { useTreatments } from "./treatmentsStore";
import {
  buildGiftPdfPreviewUrl,
  buildOrderPdfUrl,
  formatEuroPrice,
  getAccountBasePath,
  getCheckoutBasePath,
  getGiftBasePath,
  getGiftCardHref,
  getLocalizedBonusTitle,
  getTreatmentsBasePath,
} from "./treatmentHelpers";
import { useLocaleSwitch } from "./useLocaleSwitch";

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

const DEFAULT_CONFIG: SabadellCheckoutConfig = {
  enabled: false,
  jetId: null,
  iframeUrl: "https://api.paycomet.com/gateway/paycomet.jetiframe.js",
  freeShippingThresholdEur: 60,
  shippingFeeEur: 6,
  testMode: true,
};

function isValidEmail(email: string): boolean {
  return isBasicEmail(email);
}

function isValidSpanishCap(cap: string): boolean {
  return /^(?:0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(cap.trim());
}

function buildQuoteRequestFromCart(cartItems: readonly CartItem[]) {
  const items: Array<{
    id: string;
    kind: "product" | "treatment" | "bonus" | "beautyParty";
    quantity: number;
  }> = [];
  const gifts: Array<{
    name: string;
    treatmentIds: Array<`TRT-${number}`>;
    credit: number;
    message?: string;
  }> = [];

  for (const item of cartItems) {
    if (item.kind === "gift") {
      if (!item.giftConfig) continue;
      const validTreatmentIds = item.giftConfig.treatmentIds.filter((id): id is `TRT-${number}` =>
        /^TRT-\d+$/.test(id),
      );
      for (let q = 0; q < item.quantity; q += 1) {
        gifts.push({
          name: item.giftConfig.name,
          treatmentIds: validTreatmentIds,
          credit: item.giftConfig.credit,
          ...(item.giftConfig.message ? { message: item.giftConfig.message } : {}),
        });
      }
    } else {
      items.push({
        id: item.id,
        kind: item.kind,
        quantity: item.quantity,
      });
    }
  }

  return { items, gifts };
}

let fallbackNonceCounter = 0;

function createCheckoutNonce(): string {
  if (typeof crypto !== "undefined") {
    if (typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    if (typeof crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    }
  }
  fallbackNonceCounter += 1;
  return `nonce-${Date.now()}-${fallbackNonceCounter}`;
}

function resolveKnownErrorKey(rawSlug: string | null): keyof typeof COPY.checkout.errors {
  switch (rawSlug) {
    case "payment_declined":
      return "payment_declined";
    case "card_rejected":
      return "card_rejected";
    case "card_token_missing":
      return "card_token_missing";
    case "price_changed":
      return "price_changed";
    case "auth_required":
      return "auth_required";
    case "invalid_shipping":
      return "invalid_shipping";
    case "duplicate_submission":
      return "duplicate_submission";
    case "gateway_unavailable":
      return "gateway_unavailable";
    case "confirm_failed":
      return "confirm_failed";
    default:
      return "generic";
  }
}

export function DesktopCheckoutPage(props: DesktopCheckoutPageProps) {
  const { locale, t } = useLocale();
  const switchLocale = useLocaleSwitch();
  const auth = useAuth();
  const platform = useCustomerPlatform();
  const router = useContext(RouterContext);
  const treatmentsStore = useTreatments();
  const productsStore = useProducts();
  const bonusesStore = useBonuses();
  const beautyPartiesStore = useBeautyParties();
  const {
    items,
    subtotal,
    bundleDiscount,
    appliedBonuses,
    total,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();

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
  const [termsModalOpen, setTermsModalOpen] = createSignal(false);
  const [authModalOpen, setAuthModalOpen] = createSignal(false);
  const [submitting, setSubmitting] = createSignal(false);
  const [validationError, setValidationError] = createSignal<string | null>(null);
  const [checkoutNonce, setCheckoutNonce] = createSignal(createCheckoutNonce());

  const [confirmation, setConfirmation] = createSignal<CheckoutOrderConfirmation | null>(
    props.initialConfirmation ?? null,
  );
  const [confirmLoading, setConfirmLoading] = createSignal(false);
  const [confirmError, setConfirmError] = createSignal<string | null>(null);
  const [returnParams, setReturnParams] = createSignal<{
    status: string | null;
    orderId: string | null;
    token: string | null;
    error: string | null;
  }>({ status: null, orderId: null, token: null, error: null });
  const [pendingAddCart, setPendingAddCart] = createSignal(false);

  let formRef: HTMLFormElement | undefined;
  let errorMsgRef: HTMLDivElement | undefined;
  let lastConfirmedKey = "";
  let lastAppliedAddCartKey = "";

  const apiBaseUrl = () => stripTrailingSlashes(platform().apiBaseUrl ?? "");

  const stripAddCartQueryParam = () => {
    if (isServer) return;
    if (router) {
      const nextSearch = new URLSearchParams(router.location.search);
      if (!nextSearch.has("addCart")) return;
      nextSearch.delete("addCart");
      const nextSearchStr = nextSearch.toString();
      const nextPath = `${router.location.pathname}${nextSearchStr ? `?${nextSearchStr}` : ""}${router.location.hash}`;
      router.navigatorFactory()(nextPath, { replace: true });
      return;
    }
    if (typeof window !== "undefined") {
      const nextUrl = new URL(window.location.href);
      if (!nextUrl.searchParams.has("addCart")) return;
      nextUrl.searchParams.delete("addCart");
      window.history.replaceState(
        window.history.state,
        "",
        `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`,
      );
    }
  };

  // Sync URL query params for 3DS return (?status=ok&orderId=...&token=... or ?status=ko&error=...)
  createEffect(() => {
    if (isServer) return;
    const rawSearch =
      router?.location.search ?? (typeof window !== "undefined" ? window.location.search : "");
    const search = new URLSearchParams(rawSearch);
    const status = search.get("status") ?? (search.get("success") ? "ok" : null);
    const orderId = search.get("orderId") ?? search.get("r");
    const token = search.get("token");
    const error = search.get("error");
    setReturnParams({ status, orderId, token, error });
  });

  // Hydrate cart from ?addCart=ID1|ID2 once auth and catalog stores finish loading
  createEffect(() => {
    if (isServer) return;
    const rawSearch =
      router?.location.search ?? (typeof window !== "undefined" ? window.location.search : "");
    const search = new URLSearchParams(rawSearch);
    const hasReturnStatus = Boolean(search.get("status") ?? search.get("success"));
    const rawAddCart = search.get("addCart");
    if (!rawAddCart || hasReturnStatus) {
      lastAppliedAddCartKey = "";
      setPendingAddCart(false);
      return;
    }

    const storesLoading =
      auth.loading() ||
      treatmentsStore.loading() ||
      productsStore.loading() ||
      bonusesStore.loading() ||
      beautyPartiesStore.loading();
    if (storesLoading) {
      setPendingAddCart(parseAddCartParam(rawAddCart).length > 0);
      return;
    }

    setPendingAddCart(false);
    if (rawAddCart === lastAppliedAddCartKey) return;
    lastAppliedAddCartKey = rawAddCart;

    const resolvedItems = resolveAddCartItems(rawAddCart, {
      treatments: treatmentsStore.treatments(),
      products: productsStore.products(),
      bonuses: bonusesStore.bonuses(),
      beautyParties: beautyPartiesStore.beautyParties(),
      apiBaseUrl: apiBaseUrl(),
      authenticated: auth.authenticated(),
    });

    if (resolvedItems.length > 0) {
      batch(() => {
        clearCart();
        for (const item of resolvedItems) {
          addItem(item, false);
        }
      });
    }

    stripAddCartQueryParam();
  });

  // Pre-fill contact and shipping fields when customer signs in
  createEffect(() => {
    const user = auth.user();
    if (!user) return;
    if (!email().trim() && user.email) {
      setEmail(user.email);
    }
    const fullName = [user.name, user.surname].filter(Boolean).join(" ").trim();
    if (!shipName().trim() && fullName) {
      setShipName(fullName);
    }
    if (!cardHolder().trim() && fullName) {
      setCardHolder(fullName);
    }
    if (!shipPhone().trim() && user.phone) {
      setShipPhone(user.phone);
    }
  });

  const [fetchedConfig, setFetchedConfig] = createSignal<SabadellCheckoutConfig | null>(null);

  createEffect(() => {
    if (isServer || props.initialConfig) return;
    const fetcher = props.fetchConfig;
    const client = platform().apiClient;
    if (!fetcher && !client) return;
    let cancelled = false;
    void (fetcher ? fetcher() : client!.checkout.config.query())
      .then((cfg) => {
        if (!cancelled) setFetchedConfig(cfg);
      })
      .catch(() => {
        // Keep DEFAULT_CONFIG fallback on network failure.
      });
    onCleanup(() => {
      cancelled = true;
    });
  });

  const checkoutConfig = () => props.initialConfig ?? fetchedConfig() ?? DEFAULT_CONFIG;

  const quotePayload = createMemo(() => buildQuoteRequestFromCart(items()));
  const [quoteRefreshTick, setQuoteRefreshTick] = createSignal(0);
  const [fetchedQuote, setFetchedQuote] = createSignal<CheckoutQuoteResponse | null>(null);

  const refetchQuote = () => {
    setQuoteRefreshTick((tick) => tick + 1);
  };

  createEffect(() => {
    quoteRefreshTick();
    if (isServer || props.initialQuote) return;
    const payload = quotePayload();
    if (payload.items.length === 0 && payload.gifts.length === 0) {
      setFetchedQuote(null);
      return;
    }
    const fetcher = props.fetchQuote;
    const client = platform().apiClient;
    if (!fetcher && !client) return;

    // Clear stale server quote immediately so local cart totals update on the same frame without flashing.
    setFetchedQuote(null);
    let cancelled = false;
    void (fetcher ? fetcher(payload) : client!.checkout.quote.query(payload))
      .then((quote) => {
        if (!cancelled) setFetchedQuote(quote);
      })
      .catch(() => {
        // Keep local cart totals if quote request fails.
      });
    onCleanup(() => {
      cancelled = true;
    });
  });

  const serverQuote = () => props.initialQuote ?? fetchedQuote() ?? null;

  const hasProducts = createMemo(
    () => serverQuote()?.hasProducts ?? items().some((item) => item.kind === "product"),
  );

  const productsSubtotalEur = createMemo(() => {
    const q = serverQuote();
    if (q) return q.productsSubtotalCents / 100;
    return (
      Math.round(
        items()
          .filter((item) => item.kind === "product")
          .reduce((sum, item) => sum + item.price * item.quantity, 0) * 100,
      ) / 100
    );
  });

  const freeShippingThresholdEur = () => {
    const q = serverQuote();
    if (q) return q.freeShippingThresholdCents / 100;
    return checkoutConfig().freeShippingThresholdEur;
  };

  const shippingFeeEur = createMemo(() => {
    const q = serverQuote();
    if (q) return q.shippingCents / 100;
    if (!hasProducts()) return 0;
    return productsSubtotalEur() >= freeShippingThresholdEur()
      ? 0
      : checkoutConfig().shippingFeeEur;
  });

  const remainingForFreeShippingEur = createMemo(() => {
    if (!hasProducts()) return 0;
    return Math.max(
      0,
      Math.round((freeShippingThresholdEur() - productsSubtotalEur()) * 100) / 100,
    );
  });

  const displaySubtotalEur = createMemo(() => {
    const q = serverQuote();
    if (q) return q.subtotalCents / 100;
    return subtotal();
  });

  const displayDiscountEur = createMemo(() => {
    const q = serverQuote();
    if (q) return q.bundleDiscountCents / 100;
    return bundleDiscount();
  });

  const displayTotalEur = createMemo(() => {
    const q = serverQuote();
    if (q) return q.totalCents / 100;
    return Math.round((total() + shippingFeeEur()) * 100) / 100;
  });

  const totalCents = createMemo(() => Math.round(displayTotalEur() * 100));

  const verifyReturnedOrder = async (orderId: string, token?: string | null) => {
    setConfirmLoading(true);
    setConfirmError(null);
    try {
      let result: CheckoutOrderConfirmation;
      if (props.confirmOrder) {
        result = await props.confirmOrder({
          orderId,
          ...(token ? { token } : {}),
        });
      } else {
        const res = await fetch(`${apiBaseUrl()}/api/sabadell/confirm`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId,
            ...(token ? { token } : {}),
          }),
        });
        if (!res.ok) {
          throw new Error("confirm_failed");
        }
        result = (await res.json()) as CheckoutOrderConfirmation;
      }
      setConfirmation(result);
      if (result.payed) {
        clearCart();
      }
    } catch {
      setConfirmError(t(COPY.checkout.errors.confirm_failed));
    } finally {
      setConfirmLoading(false);
    }
  };

  // Trigger order verification automatically on 3DS / frictionless return
  createEffect(() => {
    if (isServer || props.initialConfirmation) return;
    const params = returnParams();
    if (params.status === "ok" && params.orderId) {
      const key = `${params.orderId}:${params.token ?? ""}`;
      if (key !== lastConfirmedKey) {
        lastConfirmedKey = key;
        void verifyReturnedOrder(params.orderId, params.token);
      }
    }
  });

  // Load PAYCOMET JetIframe script dynamically once form is mounted
  createEffect(() => {
    if (isServer || typeof document === "undefined") return;
    const cfg = checkoutConfig();
    if (!cfg.enabled || !cfg.jetId || items().length === 0 || confirmation()) return;

    const scriptId = "paycomet-jetiframe-script";
    const existing = document.getElementById(scriptId);
    if (existing) existing.remove();

    const script = document.createElement("script");
    script.id = scriptId;
    script.src = `${cfg.iframeUrl}?lang=${locale()}`;
    script.async = true;
    document.body.appendChild(script);

    onCleanup(() => {
      script.remove();
    });
  });

  // Reset submitting spinner if PAYCOMET JetIframe reports a client-side card validation error
  onMount(() => {
    if (isServer) return;
    if (typeof MutationObserver !== "undefined" && errorMsgRef) {
      const observer = new MutationObserver(() => {
        if (errorMsgRef && errorMsgRef.textContent && errorMsgRef.textContent.trim().length > 0) {
          setSubmitting(false);
        }
      });
      observer.observe(errorMsgRef, { childList: true, subtree: true, characterData: true });
      onCleanup(() => observer.disconnect());
    }
    if (typeof document !== "undefined") {
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape" && termsModalOpen()) {
          setTermsModalOpen(false);
        }
      };
      document.addEventListener("keydown", onKeyDown);
      onCleanup(() => document.removeEventListener("keydown", onKeyDown));
    }
  });

  const isShippingValid = createMemo(() => {
    if (!hasProducts()) return true;
    const digits = shipPhone().replace(/\D/g, "");
    return (
      shipName().trim().length >= 2 &&
      shipAddress().trim().length >= 5 &&
      shipCity().trim().length >= 2 &&
      isValidSpanishCap(shipCap()) &&
      digits.length >= 7
    );
  });

  const requiresAuthBlock = createMemo(() => Boolean(serverQuote()?.requiresAuth));

  const canPay = createMemo(() => {
    return (
      items().length > 0 &&
      checkoutConfig().enabled &&
      Boolean(checkoutConfig().jetId) &&
      !requiresAuthBlock() &&
      isValidEmail(email()) &&
      isShippingValid() &&
      acceptTerms() &&
      totalCents() > 0 &&
      !submitting()
    );
  });

  const serializedCheckoutPayload = createMemo(() => {
    const req = quotePayload();
    const payload: CheckoutSubmitInput = {
      email: email().trim(),
      items: req.items,
      gifts: req.gifts,
      ...(hasProducts()
        ? {
            sendTo: {
              name: shipName().trim(),
              address: shipAddress().trim(),
              city: shipCity().trim(),
              cap: shipCap().trim(),
              tel: shipPhone().trim(),
              isGift: isGiftShipping() ? 1 : 0,
            },
          }
        : {}),
      acceptTerms: true,
      expectedTotalCents: totalCents(),
      locale: locale(),
      checkoutNonce: checkoutNonce(),
    };
    return JSON.stringify(payload);
  });

  // Intercept submit in capture phase before paycomet.jetiframe.js runs if validation fails
  onMount(() => {
    if (isServer || !formRef) return;
    const onCaptureSubmit = (event: Event) => {
      setValidationError(null);
      if (!isValidEmail(email())) {
        event.preventDefault();
        event.stopImmediatePropagation();
        setValidationError(t(COPY.checkout.emailInvalidHint));
        return;
      }
      if (hasProducts() && !isShippingValid()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        setValidationError(t(COPY.checkout.errors.invalid_shipping));
        return;
      }
      if (!acceptTerms()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        setValidationError(t(COPY.checkout.errors.generic));
        return;
      }
      setSubmitting(true);
    };
    formRef.addEventListener("submit", onCaptureSubmit, { capture: true });
    onCleanup(() => {
      formRef?.removeEventListener("submit", onCaptureSubmit, { capture: true });
    });
  });

  const urlErrorBanner = createMemo(() => {
    const params = returnParams();
    if (params.status !== "ko" && !params.error) return null;
    const key = resolveKnownErrorKey(params.error);
    return t(COPY.checkout.errors[key]);
  });

  const isReturningSuccess = () =>
    returnParams().status === "ok" && Boolean(returnParams().orderId);

  return (
    <div class="mx-auto max-w-6xl px-2 py-8 sm:px-6 sm:py-12">
      <SeoHead
        title={t(COPY.checkout.seoTitle)}
        description={t(COPY.checkout.seoDesc)}
        canonicalPath={getCheckoutBasePath(locale())}
        alternates={{ es: "/es/cesta", en: "/en/checkout" }}
      />

      {/* Top Header */}
      <div class="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span class="inline-flex items-center gap-2 rounded-full bg-[#d3edc4] px-3 py-1 text-[11px] font-semibold tracking-wider text-[#36671b] uppercase">
            <span class="h-1.5 w-1.5 rounded-full bg-[#56ab29]" aria-hidden="true" />
            {t(COPY.checkout.eyebrow)}
          </span>
          <h1 class="font-display mt-3 text-3xl font-bold tracking-tight text-[#111111] uppercase sm:text-4xl">
            {t(COPY.checkout.title)}
          </h1>
          <p class="mt-1.5 max-w-2xl text-sm text-[#555555]">{t(COPY.checkout.subtitle)}</p>
        </div>

        <div class="flex items-center gap-3">
          <button
            type="button"
            onClick={() => switchLocale(locale() === "en" ? "es" : "en")}
            class="cursor-pointer rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29]"
          >
            {locale() === "en" ? "ES" : "EN"}
          </button>
          <a
            href={getProductsBasePath(locale())}
            class="rounded-xl border border-black/10 bg-white px-4 py-2 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29]"
          >
            ← {t(COPY.checkout.backToShop)}
          </a>
        </div>
      </div>

      {/* Returned from Sabadell with OK status -> Verification / Confirmed View */}
      <Show when={isReturningSuccess() || confirmation()}>
        <section class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs sm:p-10">
          <Show
            when={!confirmLoading()}
            fallback={
              <div class="py-12 text-center">
                <div class="mx-auto h-10 w-10 animate-spin rounded-full border-3 border-[#d3edc4] border-t-[#56ab29]" />
                <h2 class="mt-5 text-lg font-bold text-[#111111]">
                  {t(COPY.checkout.verifyingPaymentTitle)}
                </h2>
                <p class="mt-1.5 text-sm text-[#7d7d7d]">{t(COPY.checkout.verifyingPaymentDesc)}</p>
              </div>
            }
          >
            <Show
              when={confirmation()}
              fallback={
                <div class="py-8 text-center">
                  <div class="mx-auto max-w-lg rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
                    {confirmError() ?? t(COPY.checkout.errors.confirm_failed)}
                  </div>
                  <Show when={returnParams().orderId}>
                    {(oid) => (
                      <Button
                        variant="brand"
                        class="mt-5"
                        onClick={() => void verifyReturnedOrder(oid(), returnParams().token)}
                      >
                        {t(COPY.checkout.retryConfirmButton)}
                      </Button>
                    )}
                  </Show>
                </div>
              }
            >
              {(order) => (
                <div class="space-y-3 sm:space-y-6">
                  <div class="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-6">
                    <div>
                      <span class="inline-flex items-center gap-1.5 rounded-full bg-[#d3edc4] px-3 py-1 text-xs font-semibold text-[#36671b]">
                        ✓ {t(COPY.checkout.successBadge)}
                      </span>
                      <h2 class="font-display mt-3 text-2xl font-bold text-[#111111] uppercase sm:text-3xl">
                        {t(COPY.checkout.successTitle)}
                      </h2>
                      <p class="mt-1.5 text-sm text-[#555555]">
                        {t(COPY.checkout.successDesc)} <strong>{order().email}</strong>.
                      </p>
                    </div>

                    <div class="rounded-2xl bg-[#f7f7f6] px-5 py-3.5 text-right">
                      <div class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                        {t(COPY.checkout.orderReferenceLabel)}
                      </div>
                      <div class="mt-0.5 text-base font-bold text-[#111111] tabular-nums">
                        #{order().orderId.slice(-8).toUpperCase()}
                      </div>
                      <div class="mt-1 text-xs font-semibold text-[#36671b] tabular-nums">
                        {t(COPY.checkout.totalPaidLabel)}:{" "}
                        {formatEuroPrice(order().amountCents / 100)}
                      </div>
                    </div>
                  </div>

                  <Show when={order().items.length > 0}>
                    <ul class="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-[#fafaf9] px-4">
                      <For each={order().items}>
                        {(item) => (
                          <li class="flex items-center justify-between py-3 text-sm">
                            <span class="font-medium text-[#111111]">
                              {item.quantity}× {item.title}
                            </span>
                          </li>
                        )}
                      </For>
                    </ul>
                  </Show>

                  <Show when={order().gifts.length > 0}>
                    <div class="space-y-3">
                      <h3 class="text-sm font-bold tracking-wide text-[#111111] uppercase">
                        {t(COPY.checkout.giftCardsReadyTitle)}
                      </h3>
                      <div class="grid gap-3 sm:grid-cols-2">
                        <For each={order().gifts}>
                          {(gift) => (
                            <div class="flex flex-col justify-between gap-3 rounded-2xl border border-[#56ab29]/30 bg-[#f5f9f2] p-4">
                              <div>
                                <div class="text-sm font-bold text-[#111111]">{gift.name}</div>
                                <div class="mt-0.5 text-xs text-[#36671b] tabular-nums">
                                  {formatEuroPrice(gift.amountEur)}
                                </div>
                              </div>
                              <div class="flex flex-wrap gap-2">
                                <a
                                  href={getGiftCardHref(gift.id, locale())}
                                  class="inline-flex items-center rounded-xl bg-[#111111] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-black"
                                >
                                  {t(COPY.checkout.openGiftCard)} →
                                </a>
                              </div>
                            </div>
                          )}
                        </For>
                      </div>
                    </div>
                  </Show>

                  <div class="flex flex-wrap gap-3 pt-2">
                    <Show when={order().payed}>
                      <a
                        href={buildOrderPdfUrl(platform().apiBaseUrl, order().orderId, {
                          locale: locale(),
                          download: true,
                          token: order().receiptToken ?? returnParams().token ?? undefined,
                        })}
                        target="_blank"
                        rel="noopener"
                        download={`pedido-${order().orderId.slice(-8).toLowerCase()}.pdf`}
                        class="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#56ab29]"
                      >
                        <span>{t(COPY.checkout.downloadOrderReceipt)}</span>
                        <span aria-hidden="true">↓</span>
                      </a>
                    </Show>
                    <Show when={auth.authenticated()}>
                      <a
                        href={getAccountBasePath(locale())}
                        class="inline-flex items-center rounded-xl bg-[#56ab29] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#36671b]"
                      >
                        {t(COPY.checkout.goToAccount)}
                      </a>
                    </Show>
                    <a
                      href={getTreatmentsBasePath(locale())}
                      class="inline-flex items-center rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-[#111111] transition-colors hover:border-[#56ab29]"
                    >
                      {t(COPY.checkout.exploreTreatments)}
                    </a>
                  </div>
                </div>
              )}
            </Show>
          </Show>
        </section>
      </Show>

      {/* Main Checkout View */}
      <Show when={!isReturningSuccess() && !confirmation()}>
        <Show
          when={items().length > 0}
          fallback={
            <Show
              when={!pendingAddCart()}
              fallback={
                <section
                  aria-busy="true"
                  class="rounded-3xl border border-black/8 bg-white px-6 py-14 text-center shadow-xs"
                >
                  <div class="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-[#d3edc4] border-t-[#56ab29]" />
                  <p class="mt-4 text-sm text-[#7d7d7d]">{t(COPY.checkout.loadingCart)}</p>
                </section>
              }
            >
              <section class="rounded-3xl border border-black/8 bg-white px-6 py-14 text-center shadow-xs">
                <div class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#eeeeee] text-[#56ab29]">
                  <svg
                    class="h-8 w-8"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.7"
                    aria-hidden="true"
                  >
                    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                    <path d="M3 6h18" />
                    <path d="M16 10a4 4 0 0 1-8 0" />
                  </svg>
                </div>
                <h2 class="mt-4 text-xl font-bold text-[#111111]">{t(COPY.checkout.emptyTitle)}</h2>
                <p class="mx-auto mt-2 max-w-md text-sm text-[#7d7d7d]">
                  {t(COPY.checkout.emptyDesc)}
                </p>
                <div class="mt-6 flex flex-wrap justify-center gap-3">
                  <a
                    href={getTreatmentsBasePath(locale())}
                    class="inline-flex items-center rounded-xl bg-[#111111] px-5 py-2.5 text-sm font-semibold text-white hover:bg-black"
                  >
                    {t(COPY.checkout.exploreTreatments)}
                  </a>
                  <a
                    href={getProductsBasePath(locale())}
                    class="inline-flex items-center rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-[#111111] hover:border-[#56ab29]"
                  >
                    {t(COPY.cart.exploreShop)}
                  </a>
                  <a
                    href={getGiftBasePath(locale())}
                    class="inline-flex items-center rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-[#111111] hover:border-[#56ab29]"
                  >
                    {t(COPY.checkout.exploreGifts)}
                  </a>
                </div>
              </section>
            </Show>
          }
        >
          {/* Gateway / Redirect Error Alert */}
          <Show when={urlErrorBanner() || validationError()}>
            <div
              role="alert"
              class="mb-6 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm font-medium text-rose-900"
            >
              {validationError() ?? urlErrorBanner()}
            </div>
          </Show>

          {/* Auth-Required Gate for Restricted Brands (e.g. Biologique Recherche) */}
          <Show when={requiresAuthBlock()}>
            <div class="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4">
              <div>
                <h2 class="text-sm font-bold text-amber-950">
                  {t(COPY.checkout.authRequiredTitle)}
                </h2>
                <p class="mt-0.5 text-xs text-amber-900">{t(COPY.checkout.authRequiredDesc)}</p>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                class="inline-flex shrink-0 cursor-pointer items-center rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-black"
              >
                {t(COPY.checkout.authRequiredCta)} →
              </button>
            </div>
          </Show>

          {/* Optional Login Suggestion Banner for Guests */}
          <Show when={!auth.loading() && !auth.authenticated() && !requiresAuthBlock()}>
            <div class="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#56ab29]/30 bg-[#f5f9f2] px-5 py-4">
              <div class="flex items-start gap-3">
                <span class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#d3edc4] text-[#36671b]">
                  <svg
                    class="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    aria-hidden="true"
                  >
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                </span>
                <div>
                  <h2 class="text-sm font-bold text-[#111111]">
                    {t(COPY.checkout.loginSuggestTitle)}
                  </h2>
                  <p class="mt-0.5 text-xs text-[#4b5a42]">{t(COPY.checkout.loginSuggestDesc)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                class="inline-flex shrink-0 cursor-pointer items-center rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
              >
                {t(COPY.checkout.loginSuggestCta)} →
              </button>
            </div>
          </Show>

          <div class="grid gap-3 sm:gap-8 lg:grid-cols-12 lg:items-start">
            {/* Left Column: Customer Details, Shipping, & Sabadell Payment */}
            <div class="space-y-3 sm:space-y-6 lg:col-span-7">
              {/* 1. Contact */}
              <section class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs">
                <h2 class="text-lg font-bold text-[#111111]">
                  {t(COPY.checkout.contactStepTitle)}
                </h2>
                <p class="mt-1 text-xs text-[#7d7d7d]">{t(COPY.checkout.contactStepDesc)}</p>

                <div class="mt-4">
                  <label
                    for="checkout-email"
                    class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                  >
                    {t(COPY.checkout.emailLabel)}
                  </label>
                  <input
                    id="checkout-email"
                    type="email"
                    required
                    autocomplete="email"
                    value={email()}
                    readOnly={Boolean(auth.authenticated() && auth.user()?.email)}
                    onInput={(e) => setEmail(e.currentTarget.value)}
                    placeholder={t(COPY.checkout.emailPlaceholder)}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] read-only:bg-stone-100 focus:border-[#56ab29] focus:outline-none"
                  />
                  <Show when={auth.authenticated() && auth.user()?.email}>
                    <p class="mt-1.5 text-xs font-medium text-[#36671b]">
                      {t(COPY.checkout.signedInAs)} {auth.user()?.email}
                    </p>
                  </Show>
                  <Show when={email().trim().length > 0 && !isValidEmail(email())}>
                    <p class="mt-1.5 text-xs text-rose-700">{t(COPY.checkout.emailInvalidHint)}</p>
                  </Show>
                </div>
              </section>

              {/* 2. Shipping (only when cart contains physical products) */}
              <Show when={hasProducts()}>
                <section class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs">
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 class="text-lg font-bold text-[#111111]">
                        {t(COPY.checkout.shippingStepTitle)}
                      </h2>
                      <p class="mt-1 text-xs text-[#7d7d7d]">{t(COPY.checkout.shippingStepDesc)}</p>
                    </div>
                  </div>

                  <div
                    class={`mt-4 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                      remainingForFreeShippingEur() === 0
                        ? "border-[#56ab29]/30 bg-[#f5f9f2] text-[#36671b]"
                        : "border-stone-200 bg-[#f7f7f6] text-[#555555]"
                    }`}
                  >
                    <Show
                      when={remainingForFreeShippingEur() === 0}
                      fallback={
                        <span>
                          {t(COPY.checkout.freeShippingRemainingPrefix)}{" "}
                          <strong>{formatEuroPrice(remainingForFreeShippingEur())}</strong>{" "}
                          {t(COPY.checkout.freeShippingRemainingSuffix)}
                        </span>
                      }
                    >
                      <span>✓ {t(COPY.checkout.freeShippingUnlocked)}</span>
                    </Show>
                  </div>

                  <div class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-[#fafaf9] px-4 py-2.5">
                    <span class="text-xs font-semibold text-[#111111]">
                      {t(COPY.checkout.isGiftLabel)}
                    </span>
                    <div class="inline-flex rounded-lg border border-stone-300 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() => setIsGiftShipping(false)}
                        class={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                          !isGiftShipping()
                            ? "bg-[#111111] text-white"
                            : "text-[#555555] hover:text-[#111111]"
                        }`}
                      >
                        {t(COPY.checkout.isGiftNo)}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsGiftShipping(true)}
                        class={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                          isGiftShipping()
                            ? "bg-[#56ab29] text-white"
                            : "text-[#555555] hover:text-[#111111]"
                        }`}
                      >
                        {t(COPY.checkout.isGiftYes)}
                      </button>
                    </div>
                  </div>

                  <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        for="ship-name"
                        class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                      >
                        {t(COPY.checkout.shipNameLabel)}
                      </label>
                      <input
                        id="ship-name"
                        type="text"
                        required
                        autocomplete="name"
                        value={shipName()}
                        onInput={(e) => setShipName(e.currentTarget.value)}
                        placeholder={t(COPY.checkout.shipNamePlaceholder)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        for="ship-phone"
                        class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                      >
                        {t(COPY.checkout.shipPhoneLabel)}
                      </label>
                      <input
                        id="ship-phone"
                        type="tel"
                        required
                        autocomplete="tel"
                        value={shipPhone()}
                        onInput={(e) => setShipPhone(e.currentTarget.value)}
                        placeholder={t(COPY.checkout.shipPhonePlaceholder)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                      />
                    </div>
                    <div class="sm:col-span-2">
                      <label
                        for="ship-address"
                        class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                      >
                        {t(COPY.checkout.shipAddressLabel)}
                      </label>
                      <input
                        id="ship-address"
                        type="text"
                        required
                        autocomplete="street-address"
                        value={shipAddress()}
                        onInput={(e) => setShipAddress(e.currentTarget.value)}
                        placeholder={t(COPY.checkout.shipAddressPlaceholder)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        for="ship-city"
                        class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                      >
                        {t(COPY.checkout.shipCityLabel)}
                      </label>
                      <input
                        id="ship-city"
                        type="text"
                        required
                        autocomplete="address-level2"
                        value={shipCity()}
                        onInput={(e) => setShipCity(e.currentTarget.value)}
                        placeholder={t(COPY.checkout.shipCityPlaceholder)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        for="ship-cap"
                        class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                      >
                        {t(COPY.checkout.shipCapLabel)}
                      </label>
                      <input
                        id="ship-cap"
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        required
                        autocomplete="postal-code"
                        value={shipCap()}
                        onInput={(e) => setShipCap(e.currentTarget.value)}
                        placeholder={t(COPY.checkout.shipCapPlaceholder)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                      />
                      <Show when={shipCap().trim().length > 0 && !isValidSpanishCap(shipCap())}>
                        <p class="mt-1 text-xs text-rose-700">
                          {t(COPY.checkout.shipCapInvalidHint)}
                        </p>
                      </Show>
                    </div>
                  </div>
                </section>
              </Show>

              {/* 3. Sabadell / PAYCOMET Card Payment */}
              <section class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 class="text-lg font-bold text-[#111111]">
                      {t(COPY.checkout.paymentStepTitle)}
                    </h2>
                    <p class="mt-1 text-xs text-[#7d7d7d]">{t(COPY.checkout.paymentStepDesc)}</p>
                  </div>
                  <div class="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase">
                    <span class="rounded-md border border-stone-200 bg-[#f7f7f6] px-2 py-1 text-[#0066a1]">
                      SABADELL
                    </span>
                    <span class="rounded-md border border-stone-200 bg-[#f7f7f6] px-2 py-1 text-[#111111]">
                      VISA
                    </span>
                    <span class="rounded-md border border-stone-200 bg-[#f7f7f6] px-2 py-1 text-[#111111]">
                      MC
                    </span>
                  </div>
                </div>

                <Show
                  when={checkoutConfig().enabled && checkoutConfig().jetId}
                  fallback={
                    <div class="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                      <div class="font-bold">{t(COPY.checkout.gatewayUnavailableTitle)}</div>
                      <p class="mt-1 text-xs">{t(COPY.checkout.gatewayUnavailableDesc)}</p>
                    </div>
                  }
                >
                  <form
                    ref={formRef}
                    id="paycometPaymentForm"
                    action={`${apiBaseUrl()}/api/sabadell/checkout`}
                    method="post"
                    class="mt-5 space-y-4"
                  >
                    <input
                      type="hidden"
                      name="checkoutPayload"
                      value={serializedCheckoutPayload()}
                    />
                    <input type="hidden" name="locale" value={locale()} />
                    <input
                      type="hidden"
                      data-paycomet="jetID"
                      value={checkoutConfig().jetId ?? ""}
                    />

                    <div>
                      <label
                        for="cc-name"
                        class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                      >
                        {t(COPY.checkout.cardHolderLabel)}
                      </label>
                      <input
                        id="cc-name"
                        type="text"
                        required
                        autocomplete="cc-name"
                        data-paycomet="cardHolderName"
                        name="cc-name"
                        value={cardHolder()}
                        onInput={(e) => setCardHolder(e.currentTarget.value)}
                        placeholder={t(COPY.checkout.cardHolderPlaceholder)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                      />
                    </div>

                    <div>
                      <span class="block text-xs font-semibold tracking-wide text-[#555555] uppercase">
                        {t(COPY.checkout.cardNumberLabel)}
                      </span>
                      <div class="mt-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 focus-within:border-[#56ab29]">
                        <div id="paycomet-pan" class="h-[38px] w-full" />
                        <input
                          autocomplete="cc-number"
                          attr:paycomet-name="pan"
                          attr:paycomet-style="width: 100%; height: 34px; font-size: 15px; border: 0; outline: none; background: transparent; color: #111111;"
                          attr:paycomet-placeholder={t(COPY.checkout.cardNumberPlaceholder)}
                        />
                      </div>
                    </div>

                    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <span class="block text-xs font-semibold tracking-wide text-[#555555] uppercase">
                          {t(COPY.checkout.cardExpiryLabel)}
                        </span>
                        <div class="mt-1.5 flex items-center gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={2}
                            required
                            name="cc-exp-month"
                            autocomplete="cc-exp-month"
                            data-paycomet="dateMonth"
                            value={expMonth()}
                            onInput={(e) =>
                              setExpMonth(e.currentTarget.value.replace(/\D/g, "").slice(0, 2))
                            }
                            placeholder="MM"
                            aria-label="Expiry month"
                            class="w-20 rounded-xl border border-stone-300 px-3 py-2.5 text-center text-sm text-[#111111] tabular-nums focus:border-[#56ab29] focus:outline-none"
                          />
                          <span class="text-stone-400">/</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={2}
                            required
                            name="cc-exp-year"
                            autocomplete="cc-exp-year"
                            data-paycomet="dateYear"
                            value={expYear()}
                            onInput={(e) =>
                              setExpYear(e.currentTarget.value.replace(/\D/g, "").slice(0, 2))
                            }
                            placeholder="AA"
                            aria-label="Expiry year"
                            class="w-20 rounded-xl border border-stone-300 px-3 py-2.5 text-center text-sm text-[#111111] tabular-nums focus:border-[#56ab29] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <span class="block text-xs font-semibold tracking-wide text-[#555555] uppercase">
                          {t(COPY.checkout.cardCvvLabel)}
                        </span>
                        <div class="mt-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 focus-within:border-[#56ab29]">
                          <div id="paycomet-cvc2" class="h-[34px] w-full" />
                          <input
                            required
                            type="text"
                            autocomplete="cc-csc"
                            attr:paycomet-name="cvc2"
                            attr:paycomet-style="width: 100%; height: 32px; font-size: 15px; border: 0; outline: none; background: transparent; color: #111111;"
                            attr:paycomet-placeholder="CVV2"
                          />
                        </div>
                      </div>
                    </div>

                    <div
                      ref={errorMsgRef}
                      id="paymentErrorMsg"
                      role="alert"
                      class="text-xs font-medium text-rose-700 empty:hidden"
                    />

                    <label class="flex cursor-pointer items-start gap-2.5 rounded-xl border border-stone-200 bg-[#fafaf9] p-3.5 text-xs text-[#555555]">
                      <input
                        type="checkbox"
                        checked={acceptTerms()}
                        onChange={(e) => setAcceptTerms(e.currentTarget.checked)}
                        class="mt-0.5 h-4 w-4 rounded border-stone-300 accent-[#56ab29]"
                      />
                      <span>
                        {t(COPY.checkout.termsLabelBefore)}{" "}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setTermsModalOpen(true);
                          }}
                          class="cursor-pointer font-semibold text-[#111111] underline decoration-[#56ab29] underline-offset-2 hover:text-[#36671b]"
                        >
                          {t(COPY.checkout.termsLinkLabel)}
                        </button>
                        .
                      </span>
                    </label>

                    <Button
                      variant="brand"
                      type="submit"
                      disabled={!canPay()}
                      onClick={() => setCheckoutNonce(createCheckoutNonce())}
                      class="w-full py-3.5 text-base font-bold"
                    >
                      <Show
                        when={!submitting()}
                        fallback={<span>{t(COPY.checkout.payingLabel)}</span>}
                      >
                        <span>
                          {t(COPY.checkout.payButtonPrefix)} {formatEuroPrice(displayTotalEur())}{" "}
                          {t(COPY.checkout.payButtonSuffix)}
                        </span>
                      </Show>
                    </Button>
                  </form>
                </Show>

                <ul class="mt-5 space-y-1.5 border-t border-stone-100 pt-4 text-xs text-[#7d7d7d]">
                  <li>✓ {t(COPY.checkout.trustSsl)}</li>
                  <li>✓ {t(COPY.checkout.trustInstantPdf)}</li>
                  <li>✓ {t(COPY.checkout.trustValidity)}</li>
                </ul>
              </section>
            </div>

            {/* Right Column: Sticky Order Summary */}
            <aside class="lg:sticky lg:top-24 lg:col-span-5">
              <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs">
                <div class="flex items-center justify-between border-b border-stone-200 pb-4">
                  <h2 class="font-display text-xl font-bold text-[#111111] uppercase">
                    {t(COPY.checkout.summaryTitle)}
                  </h2>
                  <span class="rounded-full bg-[#eeeeee] px-2.5 py-0.5 text-xs font-semibold text-[#111111] tabular-nums">
                    {items().reduce((sum, entry) => sum + entry.quantity, 0)}
                  </span>
                </div>

                <ul class="mt-4 space-y-3">
                  <For each={items()}>
                    {(item) => (
                      <li class="flex gap-3 rounded-2xl border border-stone-200/80 bg-[#fafaf9] p-3">
                        <Show when={item.image}>
                          {(src) => (
                            <img
                              src={src()}
                              alt={t(item.title)}
                              class="h-16 w-16 shrink-0 rounded-xl object-cover"
                            />
                          )}
                        </Show>
                        <div class="flex min-w-0 flex-1 flex-col justify-between">
                          <div>
                            <div class="flex items-start justify-between gap-2">
                              <span class="text-[10px] font-semibold tracking-wider text-[#36671b] uppercase">
                                {t(COPY.cart.types[item.kind])}
                              </span>
                              <button
                                type="button"
                                onClick={() => removeItem(item.id)}
                                class="cursor-pointer text-[11px] text-[#7d7d7d] hover:text-rose-700"
                              >
                                {t(COPY.cart.remove)}
                              </button>
                            </div>
                            <div class="mt-0.5 truncate text-sm font-semibold text-[#111111]">
                              {t(item.title)}
                            </div>
                            <Show when={item.giftConfig}>
                              {(cfg) => (
                                <a
                                  href={buildGiftPdfPreviewUrl(platform().apiBaseUrl, {
                                    name: cfg().name,
                                    treatmentIds: cfg().treatmentIds,
                                    credit: cfg().credit,
                                    locale: locale(),
                                    message: cfg().message,
                                  })}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  class="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#36671b] underline"
                                >
                                  {t(COPY.giftPage.cartPreviewPdf)} ↗
                                </a>
                              )}
                            </Show>
                          </div>

                          <div class="mt-2 flex items-center justify-between">
                            <div class="inline-flex items-center rounded-lg border border-stone-300 bg-white">
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() => updateQuantity(item.id, -1)}
                                class="cursor-pointer px-2 py-0.5 text-xs font-semibold hover:bg-stone-100"
                              >
                                −
                              </button>
                              <span class="px-2 text-xs font-semibold tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label="Increase quantity"
                                onClick={() => updateQuantity(item.id, 1)}
                                class="cursor-pointer px-2 py-0.5 text-xs font-semibold hover:bg-stone-100"
                              >
                                +
                              </button>
                            </div>

                            <span class="text-sm font-bold text-[#111111] tabular-nums">
                              {formatEuroPrice(Math.round(item.price * item.quantity * 100) / 100)}
                            </span>
                          </div>
                        </div>
                      </li>
                    )}
                  </For>
                </ul>

                <div class="mt-5 space-y-2 border-t border-stone-200 pt-4 text-sm">
                  <div class="flex items-center justify-between text-[#555555]">
                    <span>{t(COPY.cart.subtotal)}</span>
                    <span class="font-medium tabular-nums">
                      {formatEuroPrice(displaySubtotalEur())}
                    </span>
                  </div>

                  <Show when={displayDiscountEur() > 0}>
                    <div class="rounded-xl border border-[#56ab29]/30 bg-[#f5f9f2] px-3 py-2 text-xs text-[#36671b]">
                      <div class="flex items-center justify-between font-semibold">
                        <span>{t(COPY.cart.packDiscount)}</span>
                        <span class="tabular-nums">−{formatEuroPrice(displayDiscountEur())}</span>
                      </div>
                      <Show when={appliedBonuses().length > 0}>
                        <div class="mt-1 flex flex-wrap gap-1">
                          <For each={appliedBonuses()}>
                            {(bonus) => (
                              <span class="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold">
                                {bonus.quantity > 1 ? `${bonus.quantity}× ` : ""}
                                {getLocalizedBonusTitle(bonus, locale())}
                              </span>
                            )}
                          </For>
                        </div>
                      </Show>
                    </div>
                  </Show>

                  <Show when={hasProducts()}>
                    <div class="flex items-center justify-between text-[#555555]">
                      <span>{t(COPY.checkout.shippingLineLabel)}</span>
                      <span class="font-medium tabular-nums">
                        {shippingFeeEur() === 0
                          ? t(COPY.checkout.shippingFreeLabel)
                          : formatEuroPrice(shippingFeeEur())}
                      </span>
                    </div>
                  </Show>

                  <div class="flex items-center justify-between border-t border-stone-200 pt-3">
                    <span class="text-base font-bold text-[#111111]">
                      {t(COPY.cart.totalToPay)}
                    </span>
                    <span class="font-display text-2xl font-bold text-[#111111] tabular-nums">
                      {formatEuroPrice(displayTotalEur())}
                    </span>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </Show>
      </Show>

      {/* Terms & Conditions Modal */}
      <Show when={termsModalOpen()}>
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-terms-modal-title"
        >
          <button
            type="button"
            aria-label={t(COPY.checkout.termsModalClose)}
            onClick={() => setTermsModalOpen(false)}
            class="animate-backdrop-in fixed inset-0 cursor-pointer bg-black/60 backdrop-blur-xs"
          />

          <div class="relative z-10 flex max-h-[85dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl">
            <div class="flex items-start justify-between gap-4 border-b border-stone-200 px-6 py-5">
              <div>
                <span class="inline-flex items-center gap-1.5 rounded-full bg-[#d3edc4] px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#36671b] uppercase">
                  {t(COPY.terms.eyebrow)}
                </span>
                <h2
                  id="checkout-terms-modal-title"
                  class="font-display mt-1.5 text-xl font-bold tracking-tight text-[#111111] uppercase sm:text-2xl"
                >
                  {t(COPY.terms.title)}
                </h2>
              </div>
              <button
                type="button"
                aria-label={t(COPY.checkout.termsModalClose)}
                onClick={() => setTermsModalOpen(false)}
                class="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#7d7d7d] transition-colors hover:bg-[#eeeeee] hover:text-[#111111]"
              >
                <svg
                  class="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div class="flex-1 overflow-y-auto px-6 py-5">
              <TermsAndConditionsContent compact />
            </div>

            <div class="flex flex-wrap items-center justify-end gap-3 border-t border-stone-200 bg-[#fafaf9] px-6 py-4">
              <Button variant="ghost" onClick={() => setTermsModalOpen(false)}>
                {t(COPY.checkout.termsModalClose)}
              </Button>
              <Button
                variant="brand"
                onClick={() => {
                  setAcceptTerms(true);
                  setTermsModalOpen(false);
                }}
              >
                {t(COPY.checkout.termsModalAccept)}
              </Button>
            </div>
          </div>
        </div>
      </Show>

      {/* In-Page Auth Modal */}
      <AuthModal
        open={authModalOpen()}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={() => {
          setAuthModalOpen(false);
          void refetchQuote();
        }}
        redirectTarget={getCheckoutBasePath(locale())}
        eyebrow={t(COPY.checkout.loginSuggestEyebrow)}
        title={t(COPY.checkout.loginSuggestTitle)}
        subtitle={t(COPY.checkout.loginModalSubtitle)}
      />
    </div>
  );
}
