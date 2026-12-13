import { useSearchParams } from "@solidjs/router";
import { createEffect, createSignal, Match, onMount, Show, Switch } from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useAuth } from "./authStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import {
  getAccountBasePath,
  getLocaleBasePath,
  getNewsletterBasePath,
  getPrivacyBasePath,
} from "./treatmentHelpers";

type GuestTab = "subscribe" | "unsubscribe";
type TokenPhase = "none" | "confirming" | "confirmed" | "unsubscribing" | "unsubscribed" | "error";
type GuestSubmitResult =
  "idle" | "pending_confirmation" | "subscribed" | "confirmation_sent" | "unsubscribed" | "error";

/** Public bilingual newsletter page handling double opt-in confirmation, token unsubscribe, and subscriber preferences. */
export function DesktopNewsletterPage() {
  const platform = useCustomerPlatform();
  const auth = useAuth();
  const { locale, t } = useLocale();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab: GuestTab =
    searchParams.tab === "unsubscribe" || searchParams.action === "unsubscribe"
      ? "unsubscribe"
      : "subscribe";

  const [tab, setTab] = createSignal<GuestTab>(initialTab);
  const [email, setEmail] = createSignal("");
  const [submitting, setSubmitting] = createSignal(false);
  const [guestResult, setGuestResult] = createSignal<GuestSubmitResult>("idle");

  const [tokenPhase, setTokenPhase] = createSignal<TokenPhase>("none");
  const [tokenEmail, setTokenEmail] = createSignal<string | null>(null);

  const [accountSubscribed, setAccountSubscribed] = createSignal<boolean | null>(null);
  const [accountBusy, setAccountBusy] = createSignal(false);

  let lastProcessedTokenKey = "";

  const paramValue = (raw: string | string[] | undefined): string => {
    if (Array.isArray(raw)) return (raw[0] ?? "").trim();
    return (raw ?? "").trim();
  };

  const refreshAccountStatus = async () => {
    if (isServer || !auth.authenticated() || !auth.user()) {
      setAccountSubscribed(null);
      return;
    }

    const apiClient = platform().apiClient;
    if (!apiClient?.newsletter?.myStatus?.query) {
      setAccountSubscribed(auth.user()?.notifications?.promotions === "email");
      return;
    }

    try {
      const status = await apiClient.newsletter.myStatus.query();
      setAccountSubscribed(status.subscribed);
    } catch {
      setAccountSubscribed(auth.user()?.notifications?.promotions === "email");
    }
  };

  const runTokenActionIfNeeded = async () => {
    if (isServer) return;
    const action = paramValue(searchParams.action);
    const token = paramValue(searchParams.token);
    if ((action !== "confirm" && action !== "unsubscribe") || !token) {
      return;
    }

    const key = `${action}:${token}`;
    if (lastProcessedTokenKey === key) return;
    lastProcessedTokenKey = key;

    const apiClient = platform().apiClient;
    if (!apiClient?.newsletter) {
      setTokenPhase("error");
      return;
    }

    setTokenEmail(null);
    if (action === "confirm") {
      setTokenPhase("confirming");
      try {
        const res = await apiClient.newsletter.confirm.mutate({ token });
        setTokenEmail(res.email);
        setTokenPhase("confirmed");
        await Promise.all([refreshAccountStatus(), auth.refetch()]);
      } catch {
        setTokenPhase("error");
      }
      return;
    }

    setTokenPhase("unsubscribing");
    try {
      const res = await apiClient.newsletter.unsubscribeWithToken.mutate({ token });
      setTokenEmail(res.email);
      setTokenPhase("unsubscribed");
      await Promise.all([refreshAccountStatus(), auth.refetch()]);
    } catch {
      setTokenPhase("error");
    }
  };

  onMount(() => {
    void runTokenActionIfNeeded();
    void refreshAccountStatus();
  });

  createEffect(() => {
    const _action = paramValue(searchParams.action);
    const _token = paramValue(searchParams.token);
    if (_token && (_action === "confirm" || _action === "unsubscribe")) {
      void runTokenActionIfNeeded();
    } else {
      setTokenPhase("none");
      lastProcessedTokenKey = "";
    }
  });

  createEffect(() => {
    if (auth.authenticated() && auth.user()?.email) {
      void refreshAccountStatus();
    } else {
      setAccountSubscribed(null);
    }
  });

  const handleToggleAccountSubscription = async () => {
    const user = auth.user();
    const apiClient = platform().apiClient;
    if (!user || !apiClient?.newsletter || accountBusy()) return;

    const currentlySubscribed = accountSubscribed() ?? false;
    setAccountBusy(true);
    try {
      if (currentlySubscribed) {
        const res = await apiClient.newsletter.requestUnsubscribe.mutate({
          email: user.email,
          locale: locale(),
        });
        if (res.status === "unsubscribed") {
          setAccountSubscribed(false);
        }
      } else {
        const res = await apiClient.newsletter.subscribe.mutate({
          email: user.email,
          locale: locale(),
          source: "newsletter-page",
        });
        if (res.status === "subscribed") {
          setAccountSubscribed(true);
        }
      }
      await auth.refetch();
    } catch {
      await refreshAccountStatus();
    } finally {
      setAccountBusy(false);
    }
  };

  const handleGuestSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    const trimmed = email().trim();
    const apiClient = platform().apiClient;
    if (!trimmed || submitting()) return;

    if (!apiClient?.newsletter) {
      setGuestResult("error");
      return;
    }

    setSubmitting(true);
    setGuestResult("idle");
    try {
      if (tab() === "subscribe") {
        const res = await apiClient.newsletter.subscribe.mutate({
          email: trimmed,
          locale: locale(),
          source: "newsletter-page",
        });
        setGuestResult(res.status);
      } else {
        const res = await apiClient.newsletter.requestUnsubscribe.mutate({
          email: trimmed,
          locale: locale(),
        });
        setGuestResult(res.status);
      }
      setEmail("");
      await Promise.all([refreshAccountStatus(), auth.refetch()]);
    } catch {
      setGuestResult("error");
    } finally {
      setSubmitting(false);
    }
  };

  const resetTokenMode = () => {
    setSearchParams({ action: undefined, token: undefined });
    setTokenPhase("none");
    setTokenEmail(null);
  };

  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <SeoHead
        title={t(COPY.newsletterPage.seoTitle)}
        description={t(COPY.newsletterPage.seoDescription)}
        canonicalPath={getNewsletterBasePath(locale())}
        alternates={{ es: "/es/newsletter", en: "/en/newsletter" }}
      />

      {/* Dark Editorial Hero */}
      <section class="relative overflow-hidden bg-[#111111] py-12 text-white md:py-16">
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/22 blur-3xl"
          aria-hidden="true"
        />
        <div
          class="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-[#feaeff]/12 blur-3xl"
          aria-hidden="true"
        />

        <div class="relative mx-auto max-w-3xl px-2 sm:px-6 xl:px-8">
          <div class="mb-4">
            <a
              href={getLocaleBasePath(locale())}
              class="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-stone-300 uppercase transition-colors hover:text-[#56ab29]"
            >
              <span aria-hidden="true">←</span>
              <span>{t(COPY.newsletterPage.backHome)}</span>
            </a>
          </div>

          <span class="inline-flex items-center gap-2 rounded-full border border-[#56ab29]/40 bg-[#56ab29]/15 px-3 py-1 text-[11px] font-semibold tracking-widest text-[#d3edc4] uppercase">
            <span class="h-1.5 w-1.5 rounded-full bg-[#56ab29]" />
            {t(COPY.newsletterPage.eyebrow)}
          </span>
          <h1 class="font-display mt-4 text-3xl font-bold tracking-tight text-white uppercase md:text-5xl">
            {t(COPY.newsletterPage.title)}
          </h1>
          <p class="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300 md:text-base">
            {t(COPY.newsletterPage.subtitle)}
          </p>
        </div>
      </section>

      {/* Main Management / Action Area */}
      <section class="mx-auto max-w-3xl space-y-3 sm:space-y-6 px-2 sm:px-6 py-12 xl:px-8">
        <Show
          when={tokenPhase() === "none"}
          fallback={
            <div class="rounded-3xl border border-stone-200 bg-white p-8 shadow-sm">
              <Switch>
                <Match when={tokenPhase() === "confirming" || tokenPhase() === "unsubscribing"}>
                  <p class="text-xs font-semibold tracking-widest text-[#56ab29] uppercase">
                    In&amp;Out Belleza
                  </p>
                  <h2 class="font-display mt-2 text-2xl font-bold text-[#111111]">
                    {tokenPhase() === "confirming"
                      ? t(COPY.newsletterPage.confirmingTitle)
                      : t(COPY.newsletterPage.unsubscribingTitle)}
                  </h2>
                  <p class="mt-3 text-sm text-[#555555]">
                    {tokenPhase() === "confirming"
                      ? t(COPY.newsletterPage.confirmingDesc)
                      : t(COPY.newsletterPage.unsubscribingDesc)}
                  </p>
                </Match>

                <Match when={tokenPhase() === "confirmed"}>
                  <span class="inline-block rounded-full bg-[#56ab29]/15 px-3 py-1 text-xs font-semibold text-[#36671b]">
                    {tokenEmail()}
                  </span>
                  <h2 class="font-display mt-3 text-2xl font-bold text-[#111111]">
                    {t(COPY.newsletterPage.confirmedTitle)}
                  </h2>
                  <p class="mt-3 text-sm leading-relaxed text-[#444444]">
                    {t(COPY.newsletterPage.confirmedDesc)}
                  </p>
                  <button
                    type="button"
                    onClick={resetTokenMode}
                    class="mt-6 cursor-pointer rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
                  >
                    {t(COPY.newsletterPage.manageManuallyCta)}
                  </button>
                </Match>

                <Match when={tokenPhase() === "unsubscribed"}>
                  <span class="inline-block rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700">
                    {tokenEmail()}
                  </span>
                  <h2 class="font-display mt-3 text-2xl font-bold text-[#111111]">
                    {t(COPY.newsletterPage.unsubscribedTokenTitle)}
                  </h2>
                  <p class="mt-3 text-sm leading-relaxed text-[#444444]">
                    {t(COPY.newsletterPage.unsubscribedTokenDesc)}
                  </p>
                  <button
                    type="button"
                    onClick={resetTokenMode}
                    class="mt-6 cursor-pointer rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
                  >
                    {t(COPY.newsletterPage.manageManuallyCta)}
                  </button>
                </Match>

                <Match when={tokenPhase() === "error"}>
                  <h2 class="font-display text-2xl font-bold text-rose-700">
                    {t(COPY.newsletterPage.tokenErrorTitle)}
                  </h2>
                  <p class="mt-3 text-sm leading-relaxed text-[#444444]">
                    {t(COPY.newsletterPage.tokenErrorDesc)}
                  </p>
                  <button
                    type="button"
                    onClick={resetTokenMode}
                    class="mt-6 cursor-pointer rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
                  >
                    {t(COPY.newsletterPage.manageManuallyCta)}
                  </button>
                </Match>
              </Switch>
            </div>
          }
        >
          {/* Signed-in customer quick control */}
          <Show when={auth.authenticated() && auth.user()}>
            {(user) => (
              <div class="rounded-3xl border border-stone-200 bg-white p-7 shadow-sm">
                <div class="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span class="inline-flex items-center gap-2 rounded-full bg-[#56ab29]/12 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#36671b] uppercase">
                      {t(COPY.newsletterPage.accountBadge)} · {user().email}
                    </span>
                    <h2 class="font-display mt-3 text-xl font-bold text-[#111111]">
                      {accountSubscribed()
                        ? t(COPY.newsletterPage.accountSubscribedTitle)
                        : t(COPY.newsletterPage.accountUnsubscribedTitle)}
                    </h2>
                    <p class="mt-1.5 text-xs text-[#555555]">
                      {t(COPY.newsletterPage.accountProfileHint)}{" "}
                      <a
                        href={getAccountBasePath(locale())}
                        class="font-semibold text-[#36671b] underline hover:text-[#56ab29]"
                      >
                        {t(COPY.newsletterPage.openAccountLink)}
                      </a>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={accountBusy() || accountSubscribed() === null}
                    onClick={handleToggleAccountSubscription}
                    class={
                      accountSubscribed()
                        ? "shrink-0 cursor-pointer rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                        : "shrink-0 cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#36671b] disabled:cursor-not-allowed disabled:opacity-60"
                    }
                  >
                    {accountBusy()
                      ? t(COPY.newsletterPage.savingLabel)
                      : accountSubscribed()
                        ? t(COPY.newsletterPage.unsubscribeNowCta)
                        : t(COPY.newsletterPage.subscribeNowCta)}
                  </button>
                </div>
              </div>
            )}
          </Show>

          {/* Subscribe / Unsubscribe tabbed form */}
          <div class="rounded-3xl border border-stone-200 bg-white p-7 shadow-sm md:p-8">
            <div class="inline-flex rounded-2xl bg-stone-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setTab("subscribe");
                  setGuestResult("idle");
                }}
                class={
                  tab() === "subscribe"
                    ? "cursor-pointer rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#111111] shadow-xs"
                    : "cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-stone-600 hover:text-[#111111]"
                }
              >
                {t(COPY.newsletterPage.subscribeTab)}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("unsubscribe");
                  setGuestResult("idle");
                }}
                class={
                  tab() === "unsubscribe"
                    ? "cursor-pointer rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#111111] shadow-xs"
                    : "cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-stone-600 hover:text-[#111111]"
                }
              >
                {t(COPY.newsletterPage.unsubscribeTab)}
              </button>
            </div>

            <form onSubmit={handleGuestSubmit} class="mt-6 space-y-4">
              <div>
                <label
                  for="newsletter-page-email"
                  class="block text-xs font-semibold tracking-wider text-stone-600 uppercase"
                >
                  {t(COPY.newsletterPage.emailLabel)}
                </label>
                <input
                  id="newsletter-page-email"
                  type="email"
                  required
                  value={email()}
                  onInput={(e) => {
                    setEmail(e.currentTarget.value);
                    if (guestResult() === "error") setGuestResult("idle");
                  }}
                  placeholder={t(COPY.newsletterPage.emailPlaceholder)}
                  class="mt-2 w-full rounded-xl border border-stone-300 bg-stone-50 px-4 py-3 text-sm text-[#111111] placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting()}
                class={
                  tab() === "subscribe"
                    ? "w-full cursor-pointer rounded-xl bg-[#56ab29] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#36671b] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                    : "w-full cursor-pointer rounded-xl bg-[#111111] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                }
              >
                {submitting()
                  ? t(COPY.footer.newsletterSubmitting)
                  : tab() === "subscribe"
                    ? t(COPY.newsletterPage.subscribeButton)
                    : t(COPY.newsletterPage.unsubscribeButton)}
              </button>
            </form>

            <Show when={guestResult() !== "idle"}>
              <div
                role={guestResult() === "error" ? "alert" : "status"}
                class={
                  guestResult() === "error"
                    ? "mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800"
                    : "mt-5 rounded-2xl border border-[#56ab29]/30 bg-[#56ab29]/10 px-5 py-4 text-sm text-[#244612]"
                }
              >
                <Switch>
                  <Match when={guestResult() === "pending_confirmation"}>
                    <p class="font-semibold">{t(COPY.newsletterPage.pendingConfirmationTitle)}</p>
                    <p class="mt-1 text-xs opacity-90">
                      {t(COPY.newsletterPage.pendingConfirmationDesc)}
                    </p>
                  </Match>
                  <Match when={guestResult() === "subscribed"}>
                    <p class="font-semibold">{t(COPY.newsletterPage.instantSubscribedTitle)}</p>
                    <p class="mt-1 text-xs opacity-90">
                      {t(COPY.newsletterPage.instantSubscribedDesc)}
                    </p>
                  </Match>
                  <Match when={guestResult() === "confirmation_sent"}>
                    <p class="font-semibold">{t(COPY.newsletterPage.unsubscribeEmailSentTitle)}</p>
                    <p class="mt-1 text-xs opacity-90">
                      {t(COPY.newsletterPage.unsubscribeEmailSentDesc)}
                    </p>
                  </Match>
                  <Match when={guestResult() === "unsubscribed"}>
                    <p class="font-semibold">{t(COPY.newsletterPage.instantUnsubscribedTitle)}</p>
                    <p class="mt-1 text-xs opacity-90">
                      {t(COPY.newsletterPage.instantUnsubscribedDesc)}
                    </p>
                  </Match>
                  <Match when={guestResult() === "error"}>
                    <p class="font-semibold">{t(COPY.newsletterPage.genericError)}</p>
                  </Match>
                </Switch>
              </div>
            </Show>

            <p class="mt-6 border-t border-stone-100 pt-5 text-xs text-stone-500">
              {t(COPY.newsletterPage.privacyBefore)}
              <a
                href={getPrivacyBasePath(locale())}
                class="font-semibold text-[#36671b] underline hover:text-[#56ab29]"
              >
                {t(COPY.newsletterPage.privacyLink)}
              </a>
              {t(COPY.newsletterPage.privacyAfter)}
            </p>
          </div>
        </Show>
      </section>
    </div>
  );
}
