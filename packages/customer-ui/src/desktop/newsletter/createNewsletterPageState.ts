import type { ApiClient } from "@in-and-out/api-client";
import { useSearchParams } from "@solidjs/router";
import { createEffect, createSignal, onMount, type Accessor, type Setter } from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { useAuth, type AuthContextValue } from "../authStore";
import { useLocale, type Locale } from "../i18n";

export type GuestTab = "subscribe" | "unsubscribe";
export type TokenPhase =
  "none" | "confirming" | "confirmed" | "unsubscribing" | "unsubscribed" | "error";
export type GuestSubmitResult =
  "idle" | "pending_confirmation" | "subscribed" | "confirmation_sent" | "unsubscribed" | "error";

type NewsletterApi = NonNullable<ApiClient["newsletter"]>;
type TokenAction = "confirm" | "unsubscribe";

function readSearchParam(raw: string | string[] | undefined): string {
  if (Array.isArray(raw)) return (raw[0] ?? "").trim();
  return (raw ?? "").trim();
}

function resolveInitialGuestTab(
  searchParams: Partial<Record<string, string | string[]>>,
): GuestTab {
  return searchParams.tab === "unsubscribe" || searchParams.action === "unsubscribe"
    ? "unsubscribe"
    : "subscribe";
}

async function queryAccountSubscriptionStatus(params: {
  auth: AuthContextValue;
  apiClient: ApiClient | undefined;
}): Promise<boolean | null> {
  const user = params.auth.user();
  if (isServer || !params.auth.authenticated() || !user) {
    return null;
  }

  const fallbackSubscribed = user.notifications?.promotions === "email";
  const myStatus = params.apiClient?.newsletter?.myStatus;
  if (!myStatus?.query) {
    return fallbackSubscribed;
  }

  try {
    const status = await myStatus.query();
    return status.subscribed;
  } catch {
    return fallbackSubscribed;
  }
}

async function mutateAccountSubscription(params: {
  newsletterApi: NewsletterApi;
  email: string;
  locale: Locale;
  action: "subscribe" | "unsubscribe";
}): Promise<boolean | null> {
  if (params.action === "unsubscribe") {
    const res = await params.newsletterApi.requestUnsubscribe.mutate({
      email: params.email,
      locale: params.locale,
    });
    return res.status === "unsubscribed" ? false : null;
  }

  const res = await params.newsletterApi.subscribe.mutate({
    email: params.email,
    locale: params.locale,
    source: "newsletter-page",
  });
  return res.status === "subscribed" ? true : null;
}

function createAccountSubscriptionState(params: {
  auth: AuthContextValue;
  locale: Accessor<Locale>;
  getApiClient: () => ApiClient | undefined;
}) {
  const [accountSubscribed, setAccountSubscribed] = createSignal<boolean | null>(null);
  const [accountBusy, setAccountBusy] = createSignal(false);

  const refreshAccountStatus = async () => {
    const subscribed = await queryAccountSubscriptionStatus({
      auth: params.auth,
      apiClient: params.getApiClient(),
    });
    setAccountSubscribed(subscribed);
  };

  const handleToggleAccountSubscription = async () => {
    const user = params.auth.user();
    const newsletterApi = params.getApiClient()?.newsletter;
    if (!user || !newsletterApi || accountBusy()) return;

    const action = accountSubscribed() ? "unsubscribe" : "subscribe";
    setAccountBusy(true);
    try {
      const nextSubscribed = await mutateAccountSubscription({
        newsletterApi,
        email: user.email,
        locale: params.locale(),
        action,
      });
      if (nextSubscribed !== null) {
        setAccountSubscribed(nextSubscribed);
      }
      await params.auth.refetch();
    } catch {
      await refreshAccountStatus();
    } finally {
      setAccountBusy(false);
    }
  };

  return {
    accountSubscribed,
    setAccountSubscribed,
    accountBusy,
    refreshAccountStatus,
    handleToggleAccountSubscription,
  };
}

async function executeTokenMutation(params: {
  newsletterApi: NewsletterApi;
  action: TokenAction;
  token: string;
  setTokenPhase: Setter<TokenPhase>;
  setTokenEmail: Setter<string | null>;
  onAfterSuccess: () => Promise<void>;
}) {
  params.setTokenEmail(null);
  params.setTokenPhase(params.action === "confirm" ? "confirming" : "unsubscribing");
  try {
    const res =
      params.action === "confirm"
        ? await params.newsletterApi.confirm.mutate({ token: params.token })
        : await params.newsletterApi.unsubscribeWithToken.mutate({ token: params.token });
    params.setTokenEmail(res.email);
    params.setTokenPhase(params.action === "confirm" ? "confirmed" : "unsubscribed");
    await params.onAfterSuccess();
  } catch {
    params.setTokenPhase("error");
  }
}

function createTokenActionState(params: {
  getAction: () => string;
  getToken: () => string;
  clearSearchParams: () => void;
  getApiClient: () => ApiClient | undefined;
  onAfterTokenSuccess: () => Promise<void>;
}) {
  const [tokenPhase, setTokenPhase] = createSignal<TokenPhase>("none");
  const [tokenEmail, setTokenEmail] = createSignal<string | null>(null);
  let lastExecutedTokenKey = "";

  const runTokenActionIfNeeded = async () => {
    if (isServer) return;
    const action = params.getAction();
    const token = params.getToken();
    if ((action !== "confirm" && action !== "unsubscribe") || !token) return;

    const key = `${action}:${token}`;
    if (lastExecutedTokenKey === key) return;
    lastExecutedTokenKey = key;

    const newsletterApi = params.getApiClient()?.newsletter;
    if (!newsletterApi) {
      setTokenPhase("error");
      return;
    }

    await executeTokenMutation({
      newsletterApi,
      action,
      token,
      setTokenPhase,
      setTokenEmail,
      onAfterSuccess: params.onAfterTokenSuccess,
    });
  };

  const resetTokenMode = () => {
    params.clearSearchParams();
    setTokenPhase("none");
    setTokenEmail(null);
  };

  const clearTokenState = () => {
    setTokenPhase("none");
    lastExecutedTokenKey = "";
  };

  return { tokenPhase, tokenEmail, runTokenActionIfNeeded, resetTokenMode, clearTokenState };
}

async function dispatchGuestSubscription(params: {
  newsletterApi: NewsletterApi;
  tab: GuestTab;
  email: string;
  locale: Locale;
}): Promise<GuestSubmitResult> {
  if (params.tab === "subscribe") {
    const res = await params.newsletterApi.subscribe.mutate({
      email: params.email,
      locale: params.locale,
      source: "newsletter-page",
    });
    return res.status;
  }

  const res = await params.newsletterApi.requestUnsubscribe.mutate({
    email: params.email,
    locale: params.locale,
  });
  return res.status;
}

function createGuestFormState(params: {
  initialTab: GuestTab;
  locale: Accessor<Locale>;
  getApiClient: () => ApiClient | undefined;
  onAfterGuestSubmit: () => Promise<void>;
}) {
  const [tab, setTab] = createSignal<GuestTab>(params.initialTab);
  const [email, setEmail] = createSignal("");
  const [submitting, setSubmitting] = createSignal(false);
  const [guestResult, setGuestResult] = createSignal<GuestSubmitResult>("idle");

  const selectTab = (nextTab: GuestTab) => {
    setTab(nextTab);
    setGuestResult("idle");
  };

  const updateEmail = (nextEmail: string) => {
    setEmail(nextEmail);
    if (guestResult() === "error") setGuestResult("idle");
  };

  const handleGuestSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    const trimmed = email().trim();
    if (!trimmed || submitting()) return;

    const newsletterApi = params.getApiClient()?.newsletter;
    if (!newsletterApi) {
      setGuestResult("error");
      return;
    }

    setSubmitting(true);
    setGuestResult("idle");
    try {
      const status = await dispatchGuestSubscription({
        newsletterApi,
        tab: tab(),
        email: trimmed,
        locale: params.locale(),
      });
      setGuestResult(status);
      setEmail("");
      await params.onAfterGuestSubmit();
    } catch {
      setGuestResult("error");
    } finally {
      setSubmitting(false);
    }
  };

  return { tab, email, submitting, guestResult, selectTab, updateEmail, handleGuestSubmit };
}

/** Reactive state controller for the public newsletter subscription and token confirmation page. */
export function createNewsletterPageState() {
  const platform = useCustomerPlatform();
  const auth = useAuth();
  const { locale } = useLocale();
  const [searchParams, setSearchParams] = useSearchParams();
  const getApiClient = () => platform().apiClient;

  const account = createAccountSubscriptionState({ auth, locale, getApiClient });
  const syncAfterMutation = async () => {
    await Promise.all([account.refreshAccountStatus(), auth.refetch()]);
  };

  const token = createTokenActionState({
    getAction: () => readSearchParam(searchParams.action),
    getToken: () => readSearchParam(searchParams.token),
    clearSearchParams: () => setSearchParams({ action: undefined, token: undefined }),
    getApiClient,
    onAfterTokenSuccess: syncAfterMutation,
  });

  const guest = createGuestFormState({
    initialTab: resolveInitialGuestTab(searchParams),
    locale,
    getApiClient,
    onAfterGuestSubmit: syncAfterMutation,
  });

  onMount(() => {
    void token.runTokenActionIfNeeded();
    void account.refreshAccountStatus();
  });

  createEffect(() => {
    const action = readSearchParam(searchParams.action);
    const currentToken = readSearchParam(searchParams.token);
    if (currentToken && (action === "confirm" || action === "unsubscribe")) {
      void token.runTokenActionIfNeeded();
    } else {
      token.clearTokenState();
    }
  });

  createEffect(() => {
    if (auth.authenticated() && auth.user()?.email) {
      void account.refreshAccountStatus();
    } else {
      account.setAccountSubscribed(null);
    }
  });

  return {
    tab: guest.tab,
    email: guest.email,
    submitting: guest.submitting,
    guestResult: guest.guestResult,
    selectTab: guest.selectTab,
    updateEmail: guest.updateEmail,
    handleGuestSubmit: guest.handleGuestSubmit,
    tokenPhase: token.tokenPhase,
    tokenEmail: token.tokenEmail,
    resetTokenMode: token.resetTokenMode,
    accountSubscribed: account.accountSubscribed,
    accountBusy: account.accountBusy,
    handleToggleAccountSubscription: account.handleToggleAccountSubscription,
  };
}
