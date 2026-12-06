import type { AuthSessionUser, CustomerAccountOverview } from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { RouterContext } from "@solidjs/router";
import {
  createEffect,
  createResource,
  createSignal,
  For,
  Show,
  Suspense,
  useContext,
  type Accessor,
} from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useAuth } from "./authStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import {
  formatEuroPrice,
  getAccountBasePath,
  getBonusesBasePath,
  getGiftBasePath,
  getGiftCardHref,
  getLoginBasePath,
  getTreatmentsBasePath,
} from "./treatmentHelpers";

export type AccountTabId = "bookings" | "bonuses" | "orders" | "profile";

export interface DesktopAccountPageProps {
  initialOverview?: CustomerAccountOverview;
  fetchOverview?: () => Promise<CustomerAccountOverview>;
}

const EMPTY_OVERVIEW: CustomerAccountOverview = {
  bookings: [],
  bonuses: [],
  orders: [],
};

function formatDateTime(timestamp: number, locale: "es" | "en"): string {
  if (!timestamp) return "—";
  try {
    return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(timestamp));
  } catch {
    return String(timestamp);
  }
}

interface DesktopAccountPortalProps extends DesktopAccountPageProps {
  user: Accessor<AuthSessionUser>;
}

/** Authenticated account portal rendered inside <Suspense> after auth resolves so overviewResource participates in SSR. */
function DesktopAccountPortal(props: DesktopAccountPortalProps) {
  const { locale, setLocale, t } = useLocale();
  const auth = useAuth();
  const platform = useCustomerPlatform();
  const router = useContext(RouterContext);
  const user = () => props.user();

  const [activeTab, setActiveTab] = createSignal<AccountTabId>("bookings");
  const [verifyOtpOpen, setVerifyOtpOpen] = createSignal(false);
  const [verifyOtpCode, setVerifyOtpCode] = createSignal("");
  const [verifyError, setVerifyError] = createSignal<string | null>(null);
  const [verifying, setVerifying] = createSignal(false);

  const [profileName, setProfileName] = createSignal("");
  const [profileSurname, setProfileSurname] = createSignal("");
  const [profilePhone, setProfilePhone] = createSignal("");
  const [profileLocale, setProfileLocale] = createSignal<"es" | "en">("es");
  const [bookReminder, setBookReminder] = createSignal<"email" | "push">("email");
  const [promotionsPref, setPromotionsPref] = createSignal<"email" | "push" | "none">("email");
  const [savingProfile, setSavingProfile] = createSignal(false);
  const [profileSaved, setProfileSaved] = createSignal(false);
  const [profileError, setProfileError] = createSignal<string | null>(null);

  createEffect(() => {
    const currentUser = user();
    setProfileName(currentUser.name);
    setProfileSurname(currentUser.surname ?? "");
    setProfilePhone(currentUser.phone ?? "");
    setProfileLocale(currentUser.preferredLocale ?? locale());
    setBookReminder(currentUser.notifications?.bookReminder ?? "email");
    setPromotionsPref(currentUser.notifications?.promotions ?? "email");
  });

  const shouldFetchOverview = () => {
    if (props.initialOverview !== undefined) return false;
    return Boolean(props.fetchOverview ?? platform().apiClient);
  };

  const [overviewResource, { refetch: refetchOverview }] = createResource(
    shouldFetchOverview,
    async (enabled) => {
      if (!enabled) return EMPTY_OVERVIEW;
      if (props.fetchOverview) return props.fetchOverview();
      const client = platform().apiClient;
      if (!client) return EMPTY_OVERVIEW;
      return client.account.overview.query();
    },
  );

  // Plain accessor (not createMemo) so SSR <Suspense> picks up resolved overview data.
  const overview = (): CustomerAccountOverview => {
    if (props.initialOverview !== undefined) return props.initialOverview;
    if (!shouldFetchOverview()) return EMPTY_OVERVIEW;
    return overviewResource.error ? EMPTY_OVERVIEW : (overviewResource() ?? EMPTY_OVERVIEW);
  };

  const handleRequestEmailVerification = async () => {
    const user = auth.user();
    const client = auth.authClient();
    if (!user || !client) return;
    setVerifyError(null);
    setVerifying(true);
    try {
      const res = await client.emailOtp.sendVerificationOtp({
        email: user.email,
        type: "email-verification",
      });
      if (res.error) {
        setVerifyError(res.error.message || t(COPY.auth.errors.generic));
        return;
      }
      setVerifyOtpOpen(true);
    } catch {
      setVerifyError(t(COPY.auth.errors.generic));
    } finally {
      setVerifying(false);
    }
  };

  const handleConfirmEmailVerification = async (event: Event) => {
    event.preventDefault();
    const user = auth.user();
    const client = auth.authClient();
    if (!user || !client) return;

    setVerifyError(null);
    setVerifying(true);
    try {
      const res = await client.emailOtp.verifyEmail({
        email: user.email,
        otp: verifyOtpCode().trim(),
      });
      if (res.error) {
        setVerifyError(res.error.message || t(COPY.auth.errors.generic));
        return;
      }
      setVerifyOtpOpen(false);
      setVerifyOtpCode("");
      await auth.refetch();
      await refetchOverview();
    } catch {
      setVerifyError(t(COPY.auth.errors.generic));
    } finally {
      setVerifying(false);
    }
  };

  const handleSaveProfile = async (event: Event) => {
    event.preventDefault();
    setProfileError(null);
    setProfileSaved(false);
    const client = platform().apiClient;
    if (!client) return;

    const cleanName = profileName().trim();
    if (!cleanName) {
      setProfileError(t(COPY.auth.errors.invalidName));
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await client.account.updateProfile.mutate({
        name: cleanName,
        surname: profileSurname().trim(),
        phone: profilePhone().trim(),
        preferredLocale: profileLocale(),
        notifications: {
          bookReminder: bookReminder(),
          promotions: promotionsPref(),
        },
      });
      auth.setAuthenticatedUser(updated);
      setLocale(profileLocale());
      setProfileSaved(true);
    } catch {
      setProfileError(t(COPY.auth.errors.generic));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSignOut = async () => {
    await auth.signOut();
    if (router) {
      router.navigatorFactory()(getLoginBasePath(locale()));
    }
  };

  return (
    <div class="space-y-6">
      {/* Account Header Banner */}
      <div class="rounded-3xl bg-[#111111] p-7 text-white shadow-xl md:p-9">
        <div class="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p class="text-xs font-semibold tracking-[0.2em] text-[#d3ff00] uppercase">
              {t(COPY.account.greeting)}
            </p>
            <h1 class="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">
              {user().name} {user().surname ?? ""}
            </h1>
            <p class="mt-1 text-sm text-stone-300">{user().email}</p>
            <div class="mt-3 flex flex-wrap items-center gap-2">
              <Show
                when={user().emailVerified}
                fallback={
                  <span class="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-medium text-amber-200">
                    {t(COPY.account.unverifiedBadge)}
                  </span>
                }
              >
                <span class="rounded-full bg-[#56ab29]/25 px-3 py-1 text-xs font-medium text-[#d3edc4]">
                  ✓ {t(COPY.account.verifiedBadge)}
                </span>
              </Show>
              <Show when={user().legacyUserId}>
                <span class="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-stone-200">
                  ✦ {t(COPY.account.legacyLinkedBadge)}
                </span>
              </Show>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <Show when={!user().emailVerified}>
              <Button
                variant="brand"
                disabled={verifying()}
                onClick={handleRequestEmailVerification}
              >
                {t(COPY.account.verifyNowButton)}
              </Button>
            </Show>
            <Button
              variant="outline"
              class="border-white/25 bg-white/5 text-white hover:bg-white/15"
              onClick={() => {
                void handleSignOut();
              }}
            >
              {t(COPY.auth.signOut)}
            </Button>
          </div>
        </div>

        <Show when={verifyOtpOpen()}>
          <form
            onSubmit={handleConfirmEmailVerification}
            class="mt-6 flex flex-col gap-3 rounded-2xl border border-white/15 bg-white/8 p-4 sm:flex-row sm:items-center"
          >
            <div class="flex-1 text-xs text-[#d3edc4]">
              {t(COPY.account.verifyOtpPrompt)} ({user().email})
            </div>
            <input
              type="text"
              inputmode="numeric"
              required
              value={verifyOtpCode()}
              onInput={(e) => setVerifyOtpCode(e.currentTarget.value)}
              placeholder="123456"
              class="w-full rounded-xl border border-white/20 bg-black/30 px-3 py-2 text-center font-mono text-sm tracking-widest text-white focus:border-[#56ab29] focus:outline-none sm:w-36"
            />
            <Button variant="brand" type="submit" disabled={verifying()}>
              {t(COPY.account.verifyConfirmButton)}
            </Button>
          </form>
        </Show>
        <Show when={verifyError()}>
          {(err) => <p class="mt-3 text-xs text-rose-300">{err()}</p>}
        </Show>
      </div>

      {/* Section Tabs */}
      <div
        class="flex flex-wrap gap-2 rounded-2xl border border-stone-200 bg-white p-2 shadow-xs"
        role="tablist"
      >
        <For
          each={
            [
              ["bookings", COPY.account.tabs.bookings, overview().bookings.length],
              ["bonuses", COPY.account.tabs.bonuses, overview().bonuses.length],
              ["orders", COPY.account.tabs.orders, overview().orders.length],
              ["profile", COPY.account.tabs.profile, null],
            ] as const
          }
        >
          {([id, label, count]) => (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab() === id}
              onClick={() => setActiveTab(id)}
              class={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                activeTab() === id
                  ? "bg-[#111111] text-white"
                  : "text-[#555555] hover:bg-[#eeeeee] hover:text-[#111111]"
              }`}
            >
              <span>{t(label)}</span>
              <Show when={count !== null}>
                <span
                  class={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${
                    activeTab() === id ? "bg-[#56ab29] text-white" : "bg-[#eeeeee] text-[#555555]"
                  }`}
                >
                  {count}
                </span>
              </Show>
            </button>
          )}
        </For>
      </div>

      {/* Bookings Tab */}
      <Show when={activeTab() === "bookings"}>
        <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
          <Show
            when={!overviewResource.loading}
            fallback={<p class="text-sm text-[#7d7d7d]">{t(COPY.account.loadingOverview)}</p>}
          >
            <Show
              when={overview().bookings.length > 0}
              fallback={
                <div class="py-8 text-center">
                  <p class="text-sm text-[#7d7d7d]">{t(COPY.account.noBookings)}</p>
                  <a
                    href={getTreatmentsBasePath(locale())}
                    class="mt-4 inline-flex rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#36671b]"
                  >
                    {t(COPY.account.exploreTreatments)}
                  </a>
                </div>
              }
            >
              <div class="space-y-3">
                <For each={overview().bookings}>
                  {(booking) => (
                    <div class="flex flex-col justify-between gap-3 rounded-2xl border border-stone-200 p-4 sm:flex-row sm:items-center">
                      <div>
                        <div class="text-sm font-semibold text-[#111111]">
                          {booking.summary || booking.treatments.join(", ")}
                        </div>
                        <div class="mt-1 text-xs text-[#7d7d7d]">
                          {formatDateTime(booking.start, locale())} · {booking.duration} min
                          <Show when={booking.workerName}>{(worker) => ` · ${worker()}`}</Show>
                        </div>
                      </div>
                      <Show when={booking.centerLabel}>
                        {(center) => (
                          <span class="self-start rounded-full bg-[#d3edc4] px-3 py-1 text-xs font-semibold text-[#36671b] sm:self-auto">
                            {center()}
                          </span>
                        )}
                      </Show>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </Show>
        </div>
      </Show>

      {/* Bonuses Tab */}
      <Show when={activeTab() === "bonuses"}>
        <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
          <Show
            when={overview().bonuses.length > 0}
            fallback={
              <div class="py-8 text-center">
                <p class="text-sm text-[#7d7d7d]">{t(COPY.account.noBonuses)}</p>
                <a
                  href={getBonusesBasePath(locale())}
                  class="mt-4 inline-flex rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#36671b]"
                >
                  {t(COPY.account.exploreBonuses)}
                </a>
              </div>
            }
          >
            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
              <For each={overview().bonuses}>
                {(bonus) => (
                  <div class="rounded-2xl border border-stone-200 p-5">
                    <div class="flex items-start justify-between gap-3">
                      <h3 class="text-base font-semibold text-[#111111]">{bonus.title}</h3>
                      <span
                        class={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          bonus.finished
                            ? "bg-stone-200 text-stone-700"
                            : "bg-[#d3edc4] text-[#36671b]"
                        }`}
                      >
                        {bonus.finished
                          ? t(COPY.account.packCompleted)
                          : t(COPY.account.packActive)}
                      </span>
                    </div>
                    <div class="mt-3 flex flex-wrap gap-4 text-xs text-[#555555]">
                      <Show when={bonus.totalTreatments > 0}>
                        <span>
                          <strong class="text-[#111111]">
                            {bonus.remainingTreatments} / {bonus.totalTreatments}
                          </strong>{" "}
                          {t(COPY.account.remainingSessions)}
                        </span>
                      </Show>
                      <Show when={bonus.credit > 0}>
                        <span>
                          {t(COPY.account.creditBalance)}:{" "}
                          <strong class="text-[#36671b]">{formatEuroPrice(bonus.credit)}</strong>
                        </span>
                      </Show>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>
      </Show>

      {/* Orders Tab */}
      <Show when={activeTab() === "orders"}>
        <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
          <Show
            when={overview().orders.length > 0}
            fallback={
              <div class="py-8 text-center">
                <p class="text-sm text-[#7d7d7d]">{t(COPY.account.noOrders)}</p>
                <a
                  href={getGiftBasePath(locale())}
                  class="mt-4 inline-flex rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#36671b]"
                >
                  {t(COPY.account.exploreGifts)}
                </a>
              </div>
            }
          >
            <div class="space-y-3">
              <For each={overview().orders}>
                {(order) => (
                  <div class="rounded-2xl border border-stone-200 p-4">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div class="text-sm font-semibold text-[#111111]">
                          #{order.id.slice(-8).toUpperCase()} · {formatEuroPrice(order.amount)}
                        </div>
                        <div class="mt-0.5 text-xs text-[#7d7d7d]">
                          {formatDateTime(order.timestamp, locale())}
                        </div>
                      </div>
                      <span
                        class={`rounded-full px-3 py-1 text-xs font-semibold ${
                          order.payed
                            ? "bg-[#d3edc4] text-[#36671b]"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {order.payed ? t(COPY.account.orderPaid) : t(COPY.account.orderPending)}
                      </span>
                    </div>
                    <Show when={order.gifts.length > 0 && order.payed}>
                      <div class="mt-3 flex flex-wrap gap-2">
                        <For each={order.gifts}>
                          {(gift) => (
                            <a
                              href={getGiftCardHref(gift.id, locale())}
                              class="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-[#eeeeee] px-3 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29]"
                            >
                              <span>
                                {t(COPY.account.viewGiftCard)}: {gift.name}
                              </span>
                              <span>→</span>
                            </a>
                          )}
                        </For>
                      </div>
                    </Show>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>
      </Show>

      {/* Profile Tab */}
      <Show when={activeTab() === "profile"}>
        <form
          onSubmit={handleSaveProfile}
          class="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs md:p-8"
        >
          <h2 class="text-lg font-semibold text-[#111111]">{t(COPY.account.profileTitle)}</h2>

          <Show when={profileError()}>
            {(err) => (
              <div class="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
                {err()}
              </div>
            )}
          </Show>
          <Show when={profileSaved()}>
            <div class="mt-4 rounded-xl border border-[#d3edc4] bg-[#f5f9f2] px-4 py-2.5 text-xs text-[#36671b]">
              {t(COPY.account.profileSavedNotice)}
            </div>
          </Show>

          <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                for="profile-name"
                class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
              >
                {t(COPY.auth.nameLabel)}
              </label>
              <input
                id="profile-name"
                type="text"
                required
                value={profileName()}
                onInput={(e) => setProfileName(e.currentTarget.value)}
                class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
              />
            </div>
            <div>
              <label
                for="profile-surname"
                class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
              >
                {t(COPY.auth.surnameLabel)}
              </label>
              <input
                id="profile-surname"
                type="text"
                value={profileSurname()}
                onInput={(e) => setProfileSurname(e.currentTarget.value)}
                class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
              />
            </div>
            <div>
              <label
                for="profile-phone"
                class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
              >
                {t(COPY.auth.phoneLabel)}
              </label>
              <input
                id="profile-phone"
                type="tel"
                value={profilePhone()}
                onInput={(e) => setProfilePhone(e.currentTarget.value)}
                class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
              />
            </div>
            <div>
              <label
                for="profile-locale"
                class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
              >
                {t(COPY.account.preferredLocaleLabel)}
              </label>
              <select
                id="profile-locale"
                value={profileLocale()}
                onChange={(e) => setProfileLocale(e.currentTarget.value === "en" ? "en" : "es")}
                class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
              >
                <option value="es">Español</option>
                <option value="en">English</option>
              </select>
            </div>
            <div>
              <label
                for="profile-reminder"
                class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
              >
                {t(COPY.account.bookReminderLabel)}
              </label>
              <select
                id="profile-reminder"
                value={bookReminder()}
                onChange={(e) =>
                  setBookReminder(e.currentTarget.value === "push" ? "push" : "email")
                }
                class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
              >
                <option value="email">{t(COPY.account.channelEmail)}</option>
                <option value="push">{t(COPY.account.channelPush)}</option>
              </select>
            </div>
            <div>
              <label
                for="profile-promotions"
                class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
              >
                {t(COPY.account.promotionsLabel)}
              </label>
              <select
                id="profile-promotions"
                value={promotionsPref()}
                onChange={(e) => {
                  const val = e.currentTarget.value;
                  setPromotionsPref(val === "push" || val === "none" ? val : "email");
                }}
                class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
              >
                <option value="email">{t(COPY.account.channelEmail)}</option>
                <option value="push">{t(COPY.account.channelPush)}</option>
                <option value="none">{t(COPY.account.channelNone)}</option>
              </select>
            </div>
          </div>

          <div class="mt-6 flex justify-end">
            <Button
              variant="brand"
              type="submit"
              disabled={savingProfile()}
              class="px-6 py-2.5 font-semibold"
            >
              {t(COPY.account.saveProfileButton)}
            </Button>
          </div>
        </form>
      </Show>
    </div>
  );
}

/** Customer private portal showing appointments, bonus packs, orders, and editable profile settings. */
export function DesktopAccountPage(props: DesktopAccountPageProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();

  const loginRedirectHref = () =>
    `${getLoginBasePath(locale())}?redirect=${encodeURIComponent(getAccountBasePath(locale()))}`;

  return (
    <>
      <SeoHead
        title={t(COPY.account.seoTitle)}
        description={t(COPY.account.seoDescription)}
        canonicalPath={getAccountBasePath(locale())}
        alternates={{ es: "/es/mi-cuenta", en: "/en/account" }}
      />

      <section class="bg-[#eeeeee] py-10 md:py-14">
        <div class="mx-auto max-w-[1200px] px-6 xl:px-8">
          <Suspense>
            <Show
              when={auth.authenticated() && auth.user()}
              fallback={
                <div class="mx-auto max-w-lg rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-lg">
                  <div class="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#d3edc4] text-[#36671b]">
                    <svg
                      class="h-6 w-6"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.8"
                      aria-hidden="true"
                    >
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                  </div>
                  <h1 class="mt-4 text-2xl font-semibold text-[#111111]">
                    {t(COPY.account.signInRequiredTitle)}
                  </h1>
                  <p class="mt-2 text-sm text-[#7d7d7d]">{t(COPY.account.signInRequiredDesc)}</p>
                  <a
                    href={loginRedirectHref()}
                    class="mt-6 inline-flex items-center justify-center rounded-xl bg-[#56ab29] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#36671b]"
                  >
                    {t(COPY.account.signInRequiredCta)}
                  </a>
                </div>
              }
            >
              {(user) => (
                <DesktopAccountPortal
                  user={user}
                  initialOverview={props.initialOverview}
                  fetchOverview={props.fetchOverview}
                />
              )}
            </Show>
          </Suspense>
        </div>
      </section>
    </>
  );
}
