import {
  centsToEur,
  eurToCents,
  roundCurrency,
  type CheckoutQuoteResponse,
  type SabadellCheckoutConfig,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, onCleanup, type Accessor } from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../../CustomerHomePage";
import type { CartItem } from "../cartStore";
import {
  buildQuoteRequestFromCart,
  DEFAULT_CHECKOUT_CONFIG,
  type CheckoutQuoteRequest,
} from "./checkoutModel";

export interface CheckoutQuoteStateOptions {
  initialConfig: Accessor<SabadellCheckoutConfig | undefined>;
  initialQuote: Accessor<CheckoutQuoteResponse | undefined>;
  fetchConfig: Accessor<(() => Promise<SabadellCheckoutConfig>) | undefined>;
  fetchQuote: Accessor<
    | ((payload: {
        items: Array<{
          id: string;
          kind: "product" | "treatment" | "bonus" | "beautyParty";
          quantity: number;
        }>;
        gifts: Array<{ name: string; treatmentIds: string[]; credit: number; message?: string }>;
      }) => Promise<CheckoutQuoteResponse>)
    | undefined
  >;
  items: Accessor<readonly CartItem[]>;
  subtotal: Accessor<number>;
  bundleDiscount: Accessor<number>;
  total: Accessor<number>;
}

export interface CheckoutQuoteState {
  checkoutConfig: Accessor<SabadellCheckoutConfig>;
  quotePayload: Accessor<CheckoutQuoteRequest>;
  refetchQuote: () => void;
  hasProducts: Accessor<boolean>;
  shippingFeeEur: Accessor<number>;
  remainingForFreeShippingEur: Accessor<number>;
  displaySubtotalEur: Accessor<number>;
  displayDiscountEur: Accessor<number>;
  displayTotalEur: Accessor<number>;
  totalCents: Accessor<number>;
  requiresAuthBlock: Accessor<boolean>;
}

function setupConfigEffect(params: {
  initialConfig: Accessor<SabadellCheckoutConfig | undefined>;
  fetchConfig: CheckoutQuoteStateOptions["fetchConfig"];
  setFetchedConfig: (cfg: SabadellCheckoutConfig) => void;
}): void {
  const platform = useCustomerPlatform();

  createEffect(() => {
    if (isServer || params.initialConfig()) return;
    const fetcher = params.fetchConfig();
    const client = platform().apiClient;
    if (!fetcher && !client) return;
    let cancelled = false;
    void (fetcher ? fetcher() : client!.checkout.config.query())
      .then((cfg) => {
        if (!cancelled) params.setFetchedConfig(cfg);
      })
      .catch((err: unknown) => {
        console.warn("[checkout] Failed to fetch Sabadell checkout config; using fallback", err);
      });
    onCleanup(() => {
      cancelled = true;
    });
  });
}

function setupQuoteEffect(params: {
  initialQuote: Accessor<CheckoutQuoteResponse | undefined>;
  fetchQuote: CheckoutQuoteStateOptions["fetchQuote"];
  quotePayload: Accessor<CheckoutQuoteRequest>;
  quoteRefreshTick: Accessor<number>;
  setFetchedQuote: (quote: CheckoutQuoteResponse | null) => void;
}): void {
  const platform = useCustomerPlatform();

  createEffect(() => {
    params.quoteRefreshTick();
    if (isServer || params.initialQuote()) return;
    const payload = params.quotePayload();
    if (payload.items.length === 0 && payload.gifts.length === 0) {
      params.setFetchedQuote(null);
      return;
    }
    const fetcher = params.fetchQuote();
    const client = platform().apiClient;
    if (!fetcher && !client) return;

    // Clear stale server quote immediately so local cart totals update on the same frame without flashing.
    params.setFetchedQuote(null);
    let cancelled = false;
    void (fetcher ? fetcher(payload) : client!.checkout.quote.query(payload))
      .then((quote) => {
        if (!cancelled) params.setFetchedQuote(quote);
      })
      .catch((err: unknown) => {
        console.warn("[checkout] Failed to fetch authoritative server quote", err);
      });
    onCleanup(() => {
      cancelled = true;
    });
  });
}

function computeLocalProductsSubtotalEur(items: readonly CartItem[]): number {
  return (
    Math.round(
      items
        .filter((item) => item.kind === "product")
        .reduce((sum, item) => sum + item.price * item.quantity, 0) * 100,
    ) / 100
  );
}

function createShippingTotals(params: {
  serverQuote: Accessor<CheckoutQuoteResponse | null>;
  checkoutConfig: Accessor<SabadellCheckoutConfig>;
  items: Accessor<readonly CartItem[]>;
}) {
  const hasProducts = createMemo(
    () =>
      params.serverQuote()?.hasProducts ?? params.items().some((item) => item.kind === "product"),
  );

  const productsSubtotalEur = createMemo(() => {
    const q = params.serverQuote();
    return q
      ? centsToEur(q.productsSubtotalCents)
      : computeLocalProductsSubtotalEur(params.items());
  });

  const freeShippingThresholdEur = () => {
    const q = params.serverQuote();
    return q
      ? centsToEur(q.freeShippingThresholdCents)
      : params.checkoutConfig().freeShippingThresholdEur;
  };

  const shippingFeeEur = createMemo(() => {
    const q = params.serverQuote();
    if (q) return centsToEur(q.shippingCents);
    if (!hasProducts()) return 0;
    return productsSubtotalEur() >= freeShippingThresholdEur()
      ? 0
      : params.checkoutConfig().shippingFeeEur;
  });

  const remainingForFreeShippingEur = createMemo(() => {
    if (!hasProducts()) return 0;
    return Math.max(0, roundCurrency(freeShippingThresholdEur() - productsSubtotalEur()));
  });

  return { hasProducts, shippingFeeEur, remainingForFreeShippingEur };
}

function createPricingTotals(params: {
  serverQuote: Accessor<CheckoutQuoteResponse | null>;
  checkoutConfig: Accessor<SabadellCheckoutConfig>;
  items: Accessor<readonly CartItem[]>;
  subtotal: Accessor<number>;
  bundleDiscount: Accessor<number>;
  total: Accessor<number>;
}) {
  const { hasProducts, shippingFeeEur, remainingForFreeShippingEur } = createShippingTotals(params);

  const displaySubtotalEur = createMemo(() => {
    const q = params.serverQuote();
    return q ? centsToEur(q.subtotalCents) : params.subtotal();
  });

  const displayDiscountEur = createMemo(() => {
    const q = params.serverQuote();
    return q ? centsToEur(q.bundleDiscountCents) : params.bundleDiscount();
  });

  const displayTotalEur = createMemo(() => {
    const q = params.serverQuote();
    if (q) return centsToEur(q.totalCents);
    return roundCurrency(params.total() + shippingFeeEur());
  });

  const totalCents = createMemo(() => eurToCents(displayTotalEur()));
  const requiresAuthBlock = createMemo(() => Boolean(params.serverQuote()?.requiresAuth));

  return {
    hasProducts,
    shippingFeeEur,
    remainingForFreeShippingEur,
    displaySubtotalEur,
    displayDiscountEur,
    displayTotalEur,
    totalCents,
    requiresAuthBlock,
  };
}

export function createCheckoutQuoteState(options: CheckoutQuoteStateOptions): CheckoutQuoteState {
  const [fetchedConfig, setFetchedConfig] = createSignal<SabadellCheckoutConfig | null>(null);
  const [quoteRefreshTick, setQuoteRefreshTick] = createSignal(0);
  const [fetchedQuote, setFetchedQuote] = createSignal<CheckoutQuoteResponse | null>(null);

  setupConfigEffect({
    initialConfig: options.initialConfig,
    fetchConfig: options.fetchConfig,
    setFetchedConfig,
  });

  const checkoutConfig = () =>
    options.initialConfig() ?? fetchedConfig() ?? DEFAULT_CHECKOUT_CONFIG;
  const quotePayload = createMemo(() => buildQuoteRequestFromCart(options.items()));

  setupQuoteEffect({
    initialQuote: options.initialQuote,
    fetchQuote: options.fetchQuote,
    quotePayload,
    quoteRefreshTick,
    setFetchedQuote,
  });

  const serverQuote = () => options.initialQuote() ?? fetchedQuote() ?? null;
  const pricing = createPricingTotals({
    serverQuote,
    checkoutConfig,
    items: options.items,
    subtotal: options.subtotal,
    bundleDiscount: options.bundleDiscount,
    total: options.total,
  });

  return {
    checkoutConfig,
    quotePayload,
    refetchQuote: () => setQuoteRefreshTick((tick) => tick + 1),
    ...pricing,
  };
}
