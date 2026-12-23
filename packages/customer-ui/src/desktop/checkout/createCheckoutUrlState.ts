import type { CheckoutOrderConfirmation } from "@in-and-out/domain";
import { RouterContext } from "@solidjs/router";
import {
  batch,
  createEffect,
  createMemo,
  createSignal,
  useContext,
  type Accessor,
  type Context,
} from "solid-js";
import { isServer } from "solid-js/web";
import { useAuth } from "../authStore";
import { useBeautyParties } from "../beautyPartiesStore";
import { useBonuses } from "../bonusesStore";
import { parseAddCartParam, resolveAddCartItems } from "../cartHelpers";
import type { CartItem } from "../cartStore";
import { COPY, useLocale } from "../i18n";
import { useProducts } from "../productsStore";
import { useTreatments } from "../treatmentsStore";
import {
  parseReturnParamsFromSearch,
  resolveKnownErrorKey,
  type CheckoutReturnParams,
} from "./checkoutModel";

export type CheckoutOrderConfirmer = (params: {
  orderId: string;
  token?: string;
}) => Promise<CheckoutOrderConfirmation>;

export interface CheckoutUrlStateOptions {
  apiBaseUrl: Accessor<string>;
  initialConfirmation: Accessor<CheckoutOrderConfirmation | undefined>;
  confirmOrder: Accessor<CheckoutOrderConfirmer | undefined>;
  addItem: (item: Omit<CartItem, "quantity">, openOnAdd?: boolean) => void;
  clearCart: () => void;
}

export interface CheckoutUrlState {
  returnParams: Accessor<CheckoutReturnParams>;
  pendingAddCart: Accessor<boolean>;
  confirmation: Accessor<CheckoutOrderConfirmation | null>;
  confirmLoading: Accessor<boolean>;
  confirmError: Accessor<string | null>;
  verifyReturnedOrder: (orderId: string, token?: string | null) => Promise<void>;
  urlErrorBanner: Accessor<string | null>;
  isReturningSuccess: Accessor<boolean>;
}

type RouterContextValue = typeof RouterContext extends Context<infer T> ? T : never;

function readRawSearch(router: RouterContextValue): string {
  if (router) return router.location.search;
  if (typeof window !== "undefined") return window.location.search;
  return "";
}

function stripAddCartQueryParam(router: RouterContextValue): void {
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
  if (typeof window === "undefined") return;
  const nextUrl = new URL(window.location.href);
  if (!nextUrl.searchParams.has("addCart")) return;
  nextUrl.searchParams.delete("addCart");
  window.history.replaceState(
    window.history.state,
    "",
    `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`,
  );
}

function isAnyStoreLoading(stores: {
  authLoading: Accessor<boolean>;
  treatmentsLoading: Accessor<boolean>;
  productsLoading: Accessor<boolean>;
  bonusesLoading: Accessor<boolean>;
  beautyPartiesLoading: Accessor<boolean>;
}): boolean {
  return (
    stores.authLoading() ||
    stores.treatmentsLoading() ||
    stores.productsLoading() ||
    stores.bonusesLoading() ||
    stores.beautyPartiesLoading()
  );
}

function setupAddCartHydration(params: {
  router: RouterContextValue;
  apiBaseUrl: Accessor<string>;
  addItem: (item: Omit<CartItem, "quantity">, openOnAdd?: boolean) => void;
  clearCart: () => void;
  setPendingAddCart: (pending: boolean) => void;
}): void {
  const auth = useAuth();
  const treatmentsStore = useTreatments();
  const productsStore = useProducts();
  const bonusesStore = useBonuses();
  const beautyPartiesStore = useBeautyParties();
  let lastAppliedAddCartKey = "";

  createEffect(() => {
    if (isServer) return;
    const search = new URLSearchParams(readRawSearch(params.router));
    const hasReturnStatus = Boolean(search.get("status") ?? search.get("success"));
    const rawAddCart = search.get("addCart");
    if (!rawAddCart || hasReturnStatus) {
      lastAppliedAddCartKey = "";
      params.setPendingAddCart(false);
      return;
    }

    const storesLoading = isAnyStoreLoading({
      authLoading: auth.loading,
      treatmentsLoading: treatmentsStore.loading,
      productsLoading: productsStore.loading,
      bonusesLoading: bonusesStore.loading,
      beautyPartiesLoading: beautyPartiesStore.loading,
    });
    if (storesLoading) {
      params.setPendingAddCart(parseAddCartParam(rawAddCart).length > 0);
      return;
    }

    params.setPendingAddCart(false);
    if (rawAddCart === lastAppliedAddCartKey) return;
    lastAppliedAddCartKey = rawAddCart;

    const resolvedItems = resolveAddCartItems(rawAddCart, {
      treatments: treatmentsStore.treatments(),
      products: productsStore.products(),
      bonuses: bonusesStore.bonuses(),
      beautyParties: beautyPartiesStore.beautyParties(),
      apiBaseUrl: params.apiBaseUrl(),
      authenticated: auth.authenticated(),
    });
    if (resolvedItems.length > 0) {
      batch(() => {
        params.clearCart();
        for (const item of resolvedItems) params.addItem(item, false);
      });
    }
    stripAddCartQueryParam(params.router);
  });
}

async function requestOrderConfirmation(params: {
  apiBaseUrl: string;
  orderId: string;
  token?: string | null;
  confirmOrder: CheckoutOrderConfirmer | undefined;
}): Promise<CheckoutOrderConfirmation> {
  if (params.confirmOrder) {
    return params.confirmOrder({
      orderId: params.orderId,
      ...(params.token ? { token: params.token } : {}),
    });
  }
  const res = await fetch(`${params.apiBaseUrl}/api/sabadell/confirm`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      orderId: params.orderId,
      ...(params.token ? { token: params.token } : {}),
    }),
  });
  if (!res.ok) {
    throw new Error("confirm_failed");
  }
  return (await res.json()) as CheckoutOrderConfirmation;
}

function createOrderConfirmationState(params: {
  apiBaseUrl: Accessor<string>;
  initialConfirmation: Accessor<CheckoutOrderConfirmation | undefined>;
  confirmOrder: Accessor<CheckoutOrderConfirmer | undefined>;
  returnParams: Accessor<CheckoutReturnParams>;
  clearCart: () => void;
}) {
  const { t } = useLocale();
  const [fetchedConfirmation, setFetchedConfirmation] =
    createSignal<CheckoutOrderConfirmation | null>(null);
  const [confirmLoading, setConfirmLoading] = createSignal(false);
  const [confirmError, setConfirmError] = createSignal<string | null>(null);
  let lastConfirmedKey = "";

  const confirmation = () => fetchedConfirmation() ?? params.initialConfirmation() ?? null;

  const verifyReturnedOrder = async (orderId: string, token?: string | null) => {
    setConfirmLoading(true);
    setConfirmError(null);
    try {
      const result = await requestOrderConfirmation({
        apiBaseUrl: params.apiBaseUrl(),
        orderId,
        token,
        confirmOrder: params.confirmOrder(),
      });
      setFetchedConfirmation(result);
      if (result.payed) params.clearCart();
    } catch {
      setConfirmError(t(COPY.checkout.errors.confirm_failed));
    } finally {
      setConfirmLoading(false);
    }
  };

  createEffect(() => {
    if (isServer || params.initialConfirmation()) return;
    const current = params.returnParams();
    if (current.status !== "ok" || !current.orderId) return;
    const key = `${current.orderId}:${current.token ?? ""}`;
    if (key === lastConfirmedKey) return;
    lastConfirmedKey = key;
    void verifyReturnedOrder(current.orderId, current.token);
  });

  return { confirmation, confirmLoading, confirmError, verifyReturnedOrder };
}

export function createCheckoutUrlState(options: CheckoutUrlStateOptions): CheckoutUrlState {
  const { t } = useLocale();
  const router = useContext(RouterContext);
  const [returnParams, setReturnParams] = createSignal<CheckoutReturnParams>({
    status: null,
    orderId: null,
    token: null,
    error: null,
  });
  const [pendingAddCart, setPendingAddCart] = createSignal(false);

  createEffect(() => {
    if (isServer) return;
    setReturnParams(parseReturnParamsFromSearch(readRawSearch(router)));
  });

  setupAddCartHydration({
    router,
    apiBaseUrl: options.apiBaseUrl,
    addItem: options.addItem,
    clearCart: options.clearCart,
    setPendingAddCart,
  });

  const orderConfirmation = createOrderConfirmationState({
    apiBaseUrl: options.apiBaseUrl,
    initialConfirmation: options.initialConfirmation,
    confirmOrder: options.confirmOrder,
    returnParams,
    clearCart: options.clearCart,
  });

  const urlErrorBanner = createMemo(() => {
    const params = returnParams();
    if (params.status !== "ko" && !params.error) return null;
    return t(COPY.checkout.errors[resolveKnownErrorKey(params.error)]);
  });

  const isReturningSuccess = () =>
    returnParams().status === "ok" && Boolean(returnParams().orderId);

  return {
    returnParams,
    pendingAddCart,
    ...orderConfirmation,
    urlErrorBanner,
    isReturningSuccess,
  };
}
