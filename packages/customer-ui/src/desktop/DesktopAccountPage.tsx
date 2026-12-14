import {
  stripTrailingSlashes,
  type AuthSessionUser,
  type CancelBookingInput,
  type CancelBookingResponse,
  type CustomerAccountOverview,
  type CustomerBookingSummary,
  type CustomerOrderSummary,
  type DeleteCustomerAccountInput,
  type DeleteCustomerAccountResponse,
  type RequestCustomerOrderInvoiceInput,
  type RequestCustomerOrderInvoiceResponse,
} from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { RouterContext } from "@solidjs/router";
import {
  createEffect,
  createResource,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
  Suspense,
  useContext,
  type Accessor,
} from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useAuth } from "./authStore";
import { COPY, readPreferredLocale, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import {
  buildOrderPdfUrl,
  buildQrCodeUrl,
  formatEuroPrice,
  getAccountBasePath,
  getBookingBasePath,
  getGiftBasePath,
  getGiftCardHref,
  getLocaleBasePath,
  getLoginBasePath,
} from "./treatmentHelpers";
import { useLocaleSwitch } from "./useLocaleSwitch";

export type AccountTabId = "bookings" | "pastBookings" | "orders" | "profile";

export interface DesktopAccountPageProps {
  initialOverview?: CustomerAccountOverview;
  fetchOverview?: () => Promise<CustomerAccountOverview>;
  cancelBooking?: (input: CancelBookingInput) => Promise<CancelBookingResponse>;
  deleteAccount?: (input: DeleteCustomerAccountInput) => Promise<DeleteCustomerAccountResponse>;
  requestOrderInvoice?: (
    input: RequestCustomerOrderInvoiceInput,
  ) => Promise<RequestCustomerOrderInvoiceResponse>;
}

const EMPTY_OVERVIEW: CustomerAccountOverview = {
  bookings: [],
  bonuses: [],
  orders: [],
};

function formatTimeOnly(timestamp: number, locale: "es" | "en"): string {
  if (!timestamp) return "—";
  try {
    return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", {
      timeStyle: "short",
      timeZone: "Europe/Madrid",
    }).format(new Date(timestamp));
  } catch {
    return String(timestamp);
  }
}

function formatMadridDayKey(timestamp: number): string {
  if (!timestamp) return "unknown";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Madrid",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(timestamp));
  } catch {
    return "unknown";
  }
}

function formatMadridDayLabel(timestamp: number, locale: "es" | "en"): string {
  if (!timestamp) return "—";
  try {
    return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", {
      dateStyle: "medium",
      timeZone: "Europe/Madrid",
    }).format(new Date(timestamp));
  } catch {
    return String(timestamp);
  }
}

interface OrderDayGroup {
  dateKey: string;
  dateLabel: string;
  orders: CustomerOrderSummary[];
  billableOrder: CustomerOrderSummary | null;
  invoice: { billNumber: string; downloadPath: string } | null;
}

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

function getBookingDurationMinutes(booking: CustomerBookingSummary): number {
  if (booking.end > booking.start) {
    return Math.round((booking.end - booking.start) / 60_000);
  }
  if (booking.duration > 0) {
    return booking.duration <= 12
      ? Math.round(booking.duration * 60)
      : Math.round(booking.duration);
  }
  return 0;
}

interface BookingListPanelProps {
  bookings: Accessor<CustomerBookingSummary[]>;
  loading: Accessor<boolean>;
  allowCancel: boolean;
  emptyText: string;
  showBookCta?: boolean;
  cancelSuccess?: Accessor<boolean>;
  onRequestCancel?: (booking: CustomerBookingSummary) => void;
}

function BookingListPanel(props: BookingListPanelProps) {
  const { locale, t } = useLocale();

  return (
    <div class="rounded-3xl border border-stone-200 bg-white p-3 shadow-xs sm:p-6">
      <Show when={props.allowCancel && props.cancelSuccess?.()}>
        <div class="mb-4 rounded-xl border border-[#82be63] bg-[#d3edc4]/40 px-4 py-3 text-sm text-[#2d5816]">
          {t(COPY.account.cancelSuccessNotice)}
        </div>
      </Show>
      <Show
        when={!props.loading()}
        fallback={<p class="text-sm text-[#7d7d7d]">{t(COPY.account.loadingOverview)}</p>}
      >
        <Show
          when={props.bookings().length > 0}
          fallback={
            <div class="py-8 text-center">
              <p class="text-sm text-[#7d7d7d]">{props.emptyText}</p>
              <Show when={props.showBookCta}>
                <a
                  href={getBookingBasePath(locale())}
                  class="mt-4 inline-flex rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#36671b]"
                >
                  {t(COPY.account.bookNowCta)}
                </a>
              </Show>
            </div>
          }
        >
          <div class="space-y-3">
            <For each={props.bookings()}>
              {(booking) => (
                <div class="flex flex-col justify-between gap-3 rounded-2xl border border-stone-200 p-4 sm:flex-row sm:items-center">
                  <div>
                    <div class="text-sm font-semibold text-[#111111]">
                      {booking.summary || booking.treatments.join(", ")}
                    </div>
                    <div class="mt-1 text-xs text-[#7d7d7d]">
                      {formatDateTime(booking.start, locale())} ·{" "}
                      {getBookingDurationMinutes(booking)} min
                    </div>
                  </div>
                  <div class="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    <Show when={booking.centerLabel}>
                      {(center) => (
                        <span class="rounded-full bg-[#d3edc4] px-3 py-1 text-xs font-semibold text-[#36671b]">
                          {center()}
                        </span>
                      )}
                    </Show>
                    <Show when={props.allowCancel}>
                      <Show
                        when={booking.source !== "admin"}
                        fallback={
                          <span class="text-[11px] font-medium text-[#7d7d7d]">
                            {t(COPY.account.cancelAdminOnlyHint)}
                          </span>
                        }
                      >
                        <button
                          type="button"
                          onClick={() => props.onRequestCancel?.(booking)}
                          class="cursor-pointer rounded-full border border-stone-300 bg-white px-3 py-1 text-xs font-semibold text-[#7d7d7d] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                        >
                          {t(COPY.account.cancelBookingButton)}
                        </button>
                      </Show>
                    </Show>
                  </div>
                </div>
              )}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
}

interface DesktopAccountPortalProps extends DesktopAccountPageProps {
  user: Accessor<AuthSessionUser>;
  onAccountDeleted: () => void;
}

const VALID_ACCOUNT_TABS: ReadonlySet<AccountTabId> = new Set([
  "bookings",
  "pastBookings",
  "orders",
  "profile",
]);

function resolveAccountTab(raw: string): AccountTabId {
  return VALID_ACCOUNT_TABS.has(raw as AccountTabId) ? (raw as AccountTabId) : "bookings";
}

function AccountLoadingSkeleton() {
  return (
    <div class="space-y-3 sm:space-y-6" aria-busy="true">
      <div class="rounded-3xl bg-[#111111] p-7 shadow-xl md:p-9">
        <div class="h-3 w-28 animate-pulse rounded bg-white/15" />
        <div class="mt-3 h-8 w-56 animate-pulse rounded-lg bg-white/20" />
        <div class="mt-2 h-4 w-44 animate-pulse rounded bg-white/10" />
      </div>
      <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
        <div class="h-5 w-40 animate-pulse rounded bg-stone-200" />
        <div class="mt-4 space-y-3">
          <div class="h-16 animate-pulse rounded-2xl bg-stone-100" />
          <div class="h-16 animate-pulse rounded-2xl bg-stone-100" />
        </div>
      </div>
    </div>
  );
}

/** Authenticated account portal rendered inside <Suspense> after auth resolves so overviewResource participates in SSR. */
function DesktopAccountPortal(props: DesktopAccountPortalProps) {
  const { locale, t } = useLocale();
  const switchLocale = useLocaleSwitch();
  const auth = useAuth();
  const platform = useCustomerPlatform();
  const router = useContext(RouterContext);
  const user = () => props.user();

  const activeTab = (): AccountTabId => resolveAccountTab(auth.accountTab());
  const setActiveTab = (tab: AccountTabId) => auth.setAccountTab(tab);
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

  const [cancelledBookingIds, setCancelledBookingIds] = createSignal<string[]>([]);
  const [bookingToCancel, setBookingToCancel] = createSignal<CustomerBookingSummary | null>(null);
  const [cancelReason, setCancelReason] = createSignal("");
  const [cancellingBooking, setCancellingBooking] = createSignal(false);
  const [cancelError, setCancelError] = createSignal<string | null>(null);
  const [cancelSuccess, setCancelSuccess] = createSignal(false);

  const [deleteModalOpen, setDeleteModalOpen] = createSignal(false);
  const [qrModalOpen, setQrModalOpen] = createSignal(false);
  const [invoiceTargetOrder, setInvoiceTargetOrder] = createSignal<CustomerOrderSummary | null>(
    null,
  );
  const [invoiceName, setInvoiceName] = createSignal("");
  const [invoiceNif, setInvoiceNif] = createSignal("");
  const [invoiceAddress, setInvoiceAddress] = createSignal("");
  const [invoiceCity, setInvoiceCity] = createSignal("");
  const [invoiceCap, setInvoiceCap] = createSignal("");
  const [invoiceSubmitting, setInvoiceSubmitting] = createSignal(false);
  const [invoiceError, setInvoiceError] = createSignal<string | null>(null);
  const [invoiceResult, setInvoiceResult] =
    createSignal<RequestCustomerOrderInvoiceResponse | null>(null);
  const [localInvoicesByDate, setLocalInvoicesByDate] = createSignal<
    Record<string, { billNumber: string; downloadPath: string }>
  >({});

  const buildApiDownloadUrl = (path: string) =>
    `${stripTrailingSlashes(platform().apiBaseUrl ?? "")}${path.startsWith("/") ? path : `/${path}`}`;

  const openInvoiceModal = (order: CustomerOrderSummary) => {
    const saved = overview().lastBillInfo;
    const fallbackName = [user().name, user().surname].filter(Boolean).join(" ").trim();
    setInvoiceName(saved?.name || fallbackName);
    setInvoiceNif(saved?.nif || "");
    setInvoiceAddress(saved?.address || "");
    setInvoiceCity(saved?.city || "");
    setInvoiceCap(saved?.cap || "");
    setInvoiceError(null);
    setInvoiceResult(null);
    setInvoiceTargetOrder(order);
  };

  const closeInvoiceModal = () => {
    if (invoiceSubmitting()) return;
    setInvoiceTargetOrder(null);
    setInvoiceError(null);
    setInvoiceResult(null);
  };

  const submitInvoiceRequest = async (event: SubmitEvent) => {
    event.preventDefault();
    const order = invoiceTargetOrder();
    if (!order || invoiceSubmitting()) return;

    setInvoiceSubmitting(true);
    setInvoiceError(null);

    const payload: RequestCustomerOrderInvoiceInput = {
      orderId: order.id,
      billInfo: {
        name: invoiceName().trim(),
        nif: invoiceNif().trim(),
        address: invoiceAddress().trim(),
        city: invoiceCity().trim(),
        cap: invoiceCap().trim(),
      },
    };

    try {
      const response = props.requestOrderInvoice
        ? await props.requestOrderInvoice(payload)
        : await platform().apiClient!.account.requestOrderInvoice.mutate(payload);

      setInvoiceResult(response);
      setLocalInvoicesByDate((prev) => ({
        ...prev,
        [response.dateStr]: {
          billNumber: response.billNumber,
          downloadPath: response.downloadPath,
        },
      }));
      void refetchOverview();
    } catch (error) {
      setInvoiceError(error instanceof Error ? error.message : t(COPY.account.invoiceErrorGeneric));
    } finally {
      setInvoiceSubmitting(false);
    }
  };
  const [deleteAcknowledged, setDeleteAcknowledged] = createSignal(false);
  const [deletingAccount, setDeletingAccount] = createSignal(false);
  const [deleteError, setDeleteError] = createSignal<string | null>(null);

  onMount(() => {
    if (isServer) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (bookingToCancel() && !cancellingBooking()) {
          closeCancelModal();
        } else if (deleteModalOpen() && !deletingAccount()) {
          closeDeleteModal();
        } else if (qrModalOpen()) {
          setQrModalOpen(false);
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    onCleanup(() => document.removeEventListener("keydown", handleKeyDown));
  });

  createEffect(() => {
    const activeLocale = locale();
    const stored = readPreferredLocale();
    const userPref = user().preferredLocale;
    setProfileLocale(stored ?? userPref ?? activeLocale);
  });

  let syncedUserKey = "";
  createEffect(() => {
    const currentUser = user();
    const key = [
      currentUser.id,
      currentUser.name,
      currentUser.surname ?? "",
      currentUser.phone ?? "",
      currentUser.emailVerified ? "1" : "0",
      currentUser.preferredLocale ?? "",
      currentUser.notifications?.bookReminder ?? "",
      currentUser.notifications?.promotions ?? "",
    ].join("|");
    if (key === syncedUserKey) return;
    syncedUserKey = key;
    setProfileName(currentUser.name);
    setProfileSurname(currentUser.surname ?? "");
    setProfilePhone(currentUser.phone ?? "");
    setBookReminder(currentUser.notifications?.bookReminder ?? "email");
    setPromotionsPref(currentUser.notifications?.promotions ?? "email");
  });

  const cachedOverview = () =>
    props.initialOverview !== undefined ? props.initialOverview : auth.accountOverview();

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
    {
      initialValue: cachedOverview() ?? undefined,
    },
  );

  // Sync resolved overview into AuthProvider so route/locale changes reuse it without flashing.
  createEffect(() => {
    if (isServer || props.initialOverview !== undefined) return;
    if (overviewResource.error) return;
    const latest = overviewResource.latest;
    if (latest) {
      auth.setAccountOverview(latest);
    }
  });

  // Read overviewResource() on SSR so renderToStringAsync waits, and .latest on client so Suspense never blanks the portal.
  const overview = (): CustomerAccountOverview => {
    if (props.initialOverview !== undefined) return props.initialOverview;
    if (!shouldFetchOverview()) return auth.accountOverview() ?? EMPTY_OVERVIEW;
    if (isServer) {
      return overviewResource.error ? EMPTY_OVERVIEW : (overviewResource() ?? EMPTY_OVERVIEW);
    }
    return overviewResource.error
      ? (auth.accountOverview() ?? EMPTY_OVERVIEW)
      : (overviewResource.latest ?? auth.accountOverview() ?? EMPTY_OVERVIEW);
  };

  const overviewLoading = () => {
    if (props.initialOverview !== undefined) return false;
    if (auth.accountOverview() !== null || overviewResource.latest !== undefined) return false;
    return overviewResource.loading;
  };

  const visibleBookings = () => {
    const cancelled = new Set(cancelledBookingIds());
    return overview().bookings.filter((booking) => !cancelled.has(booking.id));
  };

  const upcomingBookings = () => {
    const now = Date.now();
    return visibleBookings()
      .filter((booking) => booking.start > now)
      .sort((a, b) => a.start - b.start);
  };

  const pastBookings = () => {
    const now = Date.now();
    return visibleBookings()
      .filter((booking) => booking.start <= now)
      .sort((a, b) => b.start - a.start);
  };

  const openCancelModal = (booking: CustomerBookingSummary) => {
    setBookingToCancel(booking);
    setCancelReason("");
    setCancelError(null);
    setCancelSuccess(false);
  };

  const closeCancelModal = () => {
    if (cancellingBooking()) return;
    setBookingToCancel(null);
    setCancelReason("");
    setCancelError(null);
  };

  const confirmCancelBooking = async (event: SubmitEvent) => {
    event.preventDefault();
    const target = bookingToCancel();
    if (!target || cancellingBooking()) return;

    const cancelMutate = props.cancelBooking ?? platform().apiClient?.booking?.cancel?.mutate;
    if (!cancelMutate) {
      setCancelError(t(COPY.account.cancelErrorNotice));
      return;
    }

    setCancellingBooking(true);
    setCancelError(null);

    try {
      const trimmedReason = cancelReason().trim();
      await cancelMutate({
        bookingId: target.id,
        ...(trimmedReason ? { motivation: trimmedReason } : {}),
      });
      setCancelledBookingIds((prev) => (prev.includes(target.id) ? prev : [...prev, target.id]));
      setBookingToCancel(null);
      setCancelReason("");
      setCancelSuccess(true);
      void auth.refreshNextBooking();
      if (props.initialOverview === undefined) {
        void refetchOverview();
      }
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : t(COPY.account.cancelErrorNotice));
    } finally {
      setCancellingBooking(false);
    }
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

    const nextLocale = profileLocale();
    setSavingProfile(true);
    try {
      const updated = await client.account.updateProfile.mutate({
        name: cleanName,
        surname: profileSurname().trim(),
        phone: profilePhone().trim(),
        preferredLocale: nextLocale,
        notifications: {
          bookReminder: bookReminder(),
          promotions: promotionsPref(),
        },
      });
      switchLocale(nextLocale);
      auth.setAuthenticatedUser(updated);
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

  const openDeleteModal = () => {
    setDeleteAcknowledged(false);
    setDeleteError(null);
    setDeleteModalOpen(true);
  };

  const closeDeleteModal = () => {
    if (deletingAccount()) return;
    setDeleteModalOpen(false);
    setDeleteAcknowledged(false);
    setDeleteError(null);
  };

  const confirmDeleteAccount = async (event: SubmitEvent) => {
    event.preventDefault();
    if (deletingAccount() || !deleteAcknowledged()) return;

    if (upcomingBookings().length > 0) {
      setDeleteError(t(COPY.account.deleteBlockedUpcomingDesc));
      return;
    }

    const deleteMutate =
      props.deleteAccount ?? platform().apiClient?.account?.deleteAccount?.mutate;
    if (!deleteMutate) {
      setDeleteError(t(COPY.account.deleteGenericError));
      return;
    }

    setDeletingAccount(true);
    setDeleteError(null);

    try {
      await deleteMutate({ confirm: true });
      setDeleteModalOpen(false);
      props.onAccountDeleted();
      await auth.signOut().catch(() => {});
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("future")) {
        setDeleteError(t(COPY.account.deleteBlockedUpcomingDesc));
        if (props.initialOverview === undefined) {
          void refetchOverview();
        }
      } else {
        setDeleteError(msg || t(COPY.account.deleteGenericError));
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div class="space-y-3 sm:space-y-6">
      {/* Account Header Banner */}
      <div class="rounded-3xl bg-[#111111] p-5 text-white shadow-xl sm:p-7 md:p-9">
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
              onClick={() => setQrModalOpen(true)}
            >
              {t(COPY.account.showQrButton)}
            </Button>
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
        class="grid grid-cols-2 gap-1.5 rounded-2xl border border-stone-200 bg-white p-1.5 shadow-xs sm:flex sm:flex-wrap sm:gap-2 sm:p-2"
        role="tablist"
      >
        <For
          each={
            [
              ["bookings", COPY.account.tabs.bookings, upcomingBookings().length],
              ["pastBookings", COPY.account.tabs.pastBookings, pastBookings().length],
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
              class={`flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors sm:w-auto sm:gap-2 sm:px-4 sm:py-2 sm:text-sm ${
                activeTab() === id
                  ? "bg-[#111111] text-white shadow-xs"
                  : "bg-stone-50 text-[#555555] hover:bg-[#eeeeee] hover:text-[#111111] sm:bg-transparent"
              }`}
            >
              <span class="truncate">{t(label)}</span>
              <Show when={count !== null}>
                <span
                  class={`shrink-0 rounded-full px-1.5 py-0.5 text-[11px] tabular-nums sm:px-2 ${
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

      {/* Upcoming Bookings Tab */}
      <Show when={activeTab() === "bookings"}>
        <BookingListPanel
          bookings={upcomingBookings}
          loading={overviewLoading}
          allowCancel={true}
          emptyText={t(COPY.account.noBookings)}
          showBookCta={true}
          cancelSuccess={cancelSuccess}
          onRequestCancel={openCancelModal}
        />
      </Show>

      {/* Past Bookings Tab */}
      <Show when={activeTab() === "pastBookings"}>
        <BookingListPanel
          bookings={pastBookings}
          loading={overviewLoading}
          allowCancel={false}
          emptyText={t(COPY.account.noPastBookings)}
        />
      </Show>

      {/* Orders Tab */}
      <Show when={activeTab() === "orders"}>
        <div class="rounded-3xl border border-stone-200 bg-white p-3 shadow-xs sm:p-6">
          <Show
            when={!overviewLoading()}
            fallback={<p class="text-sm text-[#7d7d7d]">{t(COPY.account.loadingOverview)}</p>}
          >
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
              <div class="space-y-5">
                <For
                  each={(() => {
                    const groups: OrderDayGroup[] = [];
                    const byKey = new Map<string, OrderDayGroup>();
                    const localMap = localInvoicesByDate();
                    const activeLocale = locale();

                    for (const order of overview().orders) {
                      const dateKey = order.invoiceDateStr || formatMadridDayKey(order.timestamp);
                      let group = byKey.get(dateKey);
                      if (!group) {
                        group = {
                          dateKey,
                          dateLabel: formatMadridDayLabel(order.timestamp, activeLocale),
                          orders: [],
                          billableOrder: null,
                          invoice: localMap[dateKey] ?? null,
                        };
                        byKey.set(dateKey, group);
                        groups.push(group);
                      }
                      group.orders.push(order);
                      if (!group.billableOrder && order.payed && order.canRequestInvoice) {
                        group.billableOrder = order;
                      }
                      if (!group.invoice && order.invoiceNumber && order.invoiceDownloadPath) {
                        group.invoice = {
                          billNumber: order.invoiceNumber,
                          downloadPath: order.invoiceDownloadPath,
                        };
                      }
                    }

                    return groups;
                  })()}
                >
                  {(group) => (
                    <section class="rounded-2xl border border-stone-200 bg-stone-50/45 p-4">
                      <div class="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/80 pb-3">
                        <div class="flex items-center gap-2">
                          <h3 class="text-sm font-semibold text-[#111111]">{group.dateLabel}</h3>
                          <Show when={group.orders.length > 1}>
                            <span class="rounded-full bg-stone-200/80 px-2 py-0.5 text-[11px] font-medium text-stone-600">
                              {group.orders.length} {locale() === "en" ? "orders" : "pedidos"}
                            </span>
                          </Show>
                        </div>

                        <Show when={group.billableOrder}>
                          {(billable) => (
                            <Show
                              when={group.invoice}
                              fallback={
                                <button
                                  type="button"
                                  onClick={() => openInvoiceModal(billable())}
                                  class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:text-[#36671b]"
                                >
                                  <span>{t(COPY.account.requestInvoice)}</span>
                                </button>
                              }
                            >
                              {(inv) => (
                                <a
                                  href={buildApiDownloadUrl(inv().downloadPath)}
                                  target="_blank"
                                  rel="noopener"
                                  download={`factura-${inv().billNumber}.pdf`}
                                  class="inline-flex items-center gap-1.5 rounded-xl border border-[#56ab29]/40 bg-[#d3edc4]/60 px-3.5 py-1.5 text-xs font-semibold text-[#36671b] transition-colors hover:bg-[#56ab29] hover:text-white"
                                >
                                  <span>
                                    {t(COPY.account.downloadInvoicePdf)} ({inv().billNumber})
                                  </span>
                                  <span aria-hidden="true">↓</span>
                                </a>
                              )}
                            </Show>
                          )}
                        </Show>
                      </div>

                      <div class="space-y-2.5">
                        <For each={group.orders}>
                          {(order) => (
                            <div class="rounded-xl border border-stone-200/90 bg-white p-3.5">
                              <div class="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <div class="text-sm font-semibold text-[#111111]">
                                    #{order.id.slice(-8).toUpperCase()} ·{" "}
                                    {formatEuroPrice(order.amount)}
                                  </div>
                                  <div class="mt-0.5 text-xs text-[#7d7d7d]">
                                    {formatTimeOnly(order.timestamp, locale())}
                                  </div>
                                </div>
                                <span
                                  class={`rounded-full px-3 py-1 text-xs font-semibold ${
                                    order.payed
                                      ? "bg-[#d3edc4] text-[#36671b]"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {order.payed
                                    ? t(COPY.account.orderPaid)
                                    : t(COPY.account.orderPending)}
                                </span>
                              </div>
                              <Show when={order.payed || order.gifts.length > 0}>
                                <div class="mt-3 flex flex-wrap items-center gap-2">
                                  <Show when={order.payed}>
                                    <a
                                      href={buildOrderPdfUrl(platform().apiBaseUrl, order.id, {
                                        locale: locale(),
                                        download: true,
                                        token: order.receiptToken,
                                      })}
                                      target="_blank"
                                      rel="noopener"
                                      download={`pedido-${order.id.slice(-8).toLowerCase()}.pdf`}
                                      class="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
                                    >
                                      <span>{t(COPY.account.downloadOrderPdf)}</span>
                                      <span aria-hidden="true">↓</span>
                                    </a>
                                  </Show>
                                  <Show when={order.gifts.length > 0 && order.payed}>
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
                                  </Show>
                                </div>
                              </Show>
                            </div>
                          )}
                        </For>
                      </div>
                    </section>
                  )}
                </For>
              </div>
            </Show>
          </Show>
        </div>
      </Show>

      {/* Profile Tab */}
      <Show when={activeTab() === "profile"}>
        <div class="space-y-3 sm:space-y-6">
          <form
            onSubmit={handleSaveProfile}
            class="rounded-3xl border border-stone-200 bg-white p-4 shadow-xs sm:p-6 md:p-8"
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

          {/* GDPR Account Deletion Card */}
          <Show when={user().role === "customer"}>
            <div class="rounded-3xl border border-rose-200 bg-rose-50/40 p-4 shadow-xs sm:p-6 md:p-8">
              <h2 class="text-lg font-semibold text-rose-900">
                {t(COPY.account.deleteSectionTitle)}
              </h2>
              <p class="mt-2 max-w-3xl text-sm leading-relaxed text-[#555555]">
                {t(COPY.account.deleteSectionDesc)}
              </p>

              <Show when={upcomingBookings().length > 0}>
                <div class="mt-4 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p class="font-semibold">{t(COPY.account.deleteBlockedUpcomingTitle)}</p>
                    <p class="mt-1 opacity-90">{t(COPY.account.deleteBlockedUpcomingDesc)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("bookings")}
                    class="shrink-0 cursor-pointer rounded-xl border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100"
                  >
                    {t(COPY.account.deleteViewBookingsCta)}
                  </button>
                </div>
              </Show>

              <div class="mt-5 flex justify-end">
                <button
                  type="button"
                  disabled={upcomingBookings().length > 0}
                  onClick={openDeleteModal}
                  class="inline-flex cursor-pointer items-center justify-center rounded-xl border border-rose-300 bg-white px-5 py-2.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {t(COPY.account.deleteOpenButton)}
                </button>
              </div>
            </div>
          </Show>
        </div>
      </Show>

      {/* Order Invoice Request Modal */}
      <Show when={invoiceTargetOrder()}>
        {(targetOrder) => (
          <div
            class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-invoice-modal-title"
          >
            <button
              type="button"
              aria-label={t(COPY.account.invoiceCancelButton)}
              onClick={closeInvoiceModal}
              class="animate-backdrop-in fixed inset-0 cursor-pointer bg-black/60 backdrop-blur-xs"
            />

            <div class="animate-fade-up relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl">
              <div class="bg-[#111111] px-6 py-5 text-[#eeeeee]">
                <h3
                  id="order-invoice-modal-title"
                  class="font-serif text-xl leading-tight font-normal text-white"
                >
                  {t(COPY.account.invoiceModalTitle)} ·{" "}
                  {formatMadridDayLabel(targetOrder().timestamp, locale())}
                </h3>
                <p class="mt-1.5 text-xs leading-relaxed text-[#eeeeee]/80">
                  {t(COPY.account.invoiceModalDayNotice)}
                </p>
              </div>

              <Show
                when={invoiceResult()}
                fallback={
                  <form onSubmit={(e) => void submitInvoiceRequest(e)} class="space-y-3.5 p-6">
                    <div>
                      <label
                        for="invoice-bill-name"
                        class="block text-xs font-semibold text-[#111111]"
                      >
                        {t(COPY.account.invoiceFieldName)}
                      </label>
                      <input
                        id="invoice-bill-name"
                        type="text"
                        required
                        maxlength="140"
                        value={invoiceName()}
                        onInput={(e) => setInvoiceName(e.currentTarget.value)}
                        class="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3.5 py-2 text-sm text-[#111111] focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        for="invoice-bill-nif"
                        class="block text-xs font-semibold text-[#111111]"
                      >
                        {t(COPY.account.invoiceFieldNif)}
                      </label>
                      <input
                        id="invoice-bill-nif"
                        type="text"
                        required
                        maxlength="40"
                        value={invoiceNif()}
                        onInput={(e) => setInvoiceNif(e.currentTarget.value)}
                        class="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3.5 py-2 text-sm text-[#111111] focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        for="invoice-bill-address"
                        class="block text-xs font-semibold text-[#111111]"
                      >
                        {t(COPY.account.invoiceFieldAddress)}
                      </label>
                      <input
                        id="invoice-bill-address"
                        type="text"
                        required
                        maxlength="200"
                        value={invoiceAddress()}
                        onInput={(e) => setInvoiceAddress(e.currentTarget.value)}
                        class="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3.5 py-2 text-sm text-[#111111] focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                      />
                    </div>

                    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          for="invoice-bill-city"
                          class="block text-xs font-semibold text-[#111111]"
                        >
                          {t(COPY.account.invoiceFieldCity)}
                        </label>
                        <input
                          id="invoice-bill-city"
                          type="text"
                          required
                          maxlength="120"
                          value={invoiceCity()}
                          onInput={(e) => setInvoiceCity(e.currentTarget.value)}
                          class="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3.5 py-2 text-sm text-[#111111] focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          for="invoice-bill-cap"
                          class="block text-xs font-semibold text-[#111111]"
                        >
                          {t(COPY.account.invoiceFieldCap)}
                        </label>
                        <input
                          id="invoice-bill-cap"
                          type="text"
                          required
                          maxlength="24"
                          value={invoiceCap()}
                          onInput={(e) => setInvoiceCap(e.currentTarget.value)}
                          class="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3.5 py-2 text-sm text-[#111111] focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                        />
                      </div>
                    </div>

                    <Show when={invoiceError()}>
                      {(err) => (
                        <p
                          role="alert"
                          class="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800"
                        >
                          {err()}
                        </p>
                      )}
                    </Show>

                    <div class="flex flex-wrap justify-end gap-2 pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={closeInvoiceModal}
                        disabled={invoiceSubmitting()}
                        class="px-4 py-2 text-xs font-semibold"
                      >
                        {t(COPY.account.invoiceCancelButton)}
                      </Button>
                      <Button
                        type="submit"
                        disabled={invoiceSubmitting()}
                        class="bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#36671b]"
                      >
                        {invoiceSubmitting()
                          ? t(COPY.account.invoiceSubmitting)
                          : t(COPY.account.invoiceSubmitButton)}
                      </Button>
                    </div>
                  </form>
                }
              >
                {(res) => (
                  <div class="space-y-4 p-6 text-center">
                    <div class="mx-auto inline-flex rounded-full bg-[#d3edc4] px-3 py-1 text-xs font-semibold text-[#36671b]">
                      {t(COPY.account.invoiceBadge)} {res().billNumber}
                    </div>
                    <div>
                      <h4 class="text-base font-semibold text-[#111111]">
                        {t(COPY.account.invoiceSuccessTitle)}
                      </h4>
                      <p class="mt-1 text-xs leading-relaxed text-[#7d7d7d]">
                        {t(COPY.account.invoiceSuccessDesc)}
                      </p>
                      <p class="mt-1 text-xs font-medium text-[#111111]">{res().email}</p>
                    </div>
                    <div class="flex flex-wrap justify-center gap-2 pt-1">
                      <a
                        href={buildApiDownloadUrl(res().downloadPath)}
                        target="_blank"
                        rel="noopener"
                        download={`factura-${res().billNumber}.pdf`}
                        class="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
                      >
                        <span>{t(COPY.account.downloadInvoicePdf)}</span>
                        <span aria-hidden="true">↓</span>
                      </a>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={closeInvoiceModal}
                        class="px-4 py-2 text-xs font-semibold"
                      >
                        {t(COPY.account.qrCloseButton)}
                      </Button>
                    </div>
                  </div>
                )}
              </Show>
            </div>
          </div>
        )}
      </Show>

      {/* Studio Check-In QR Pass Modal */}
      <Show when={qrModalOpen()}>
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="client-qr-modal-title"
        >
          <button
            type="button"
            aria-label={t(COPY.account.qrCloseButton)}
            onClick={() => setQrModalOpen(false)}
            class="animate-backdrop-in fixed inset-0 cursor-pointer bg-black/60 backdrop-blur-xs"
          />

          <div class="animate-fade-up relative z-10 w-full max-w-sm overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl">
            <div class="bg-[#111111] px-6 py-5 text-white">
              <h3 id="client-qr-modal-title" class="font-serif text-xl font-normal text-white">
                {t(COPY.account.qrModalTitle)}
              </h3>
              <p class="mt-1.5 text-xs leading-relaxed text-white/75">
                {t(COPY.account.qrModalDesc)}
              </p>
            </div>
            <div class="flex flex-col items-center p-6 text-center">
              <div class="rounded-2xl border border-stone-200 bg-[#f7f7f6] p-3">
                <img
                  src={buildQrCodeUrl(
                    platform().apiBaseUrl,
                    user().legacyUserId ?? user().id,
                    overview().qrToken,
                  )}
                  alt={t(COPY.account.qrModalTitle)}
                  width={180}
                  height={180}
                  class="h-44 w-44 rounded-xl bg-white object-contain"
                />
              </div>
              <p class="mt-3 text-xs font-semibold text-[#111111]">
                {user().name} {user().surname ?? ""}
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => setQrModalOpen(false)}
                class="mt-5 px-5 py-2 text-xs font-semibold"
              >
                {t(COPY.account.qrCloseButton)}
              </Button>
            </div>
          </div>
        </div>
      </Show>

      {/* Delete Account Confirmation Modal */}
      <Show when={deleteModalOpen()}>
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-modal-title"
        >
          <button
            type="button"
            aria-label={t(COPY.account.deleteKeepButton)}
            onClick={closeDeleteModal}
            class="animate-backdrop-in fixed inset-0 cursor-pointer bg-black/60 backdrop-blur-xs"
          />

          <form
            onSubmit={confirmDeleteAccount}
            class="animate-fade-up relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl"
          >
            <div class="bg-[#111111] px-6 py-5 text-[#eeeeee]">
              <h3
                id="delete-account-modal-title"
                class="font-serif text-xl leading-tight font-normal text-white"
              >
                {t(COPY.account.deleteModalTitle)}
              </h3>
              <p class="mt-1.5 text-xs leading-relaxed text-[#eeeeee]/75">
                {t(COPY.account.deleteModalSubtitle)}
              </p>
            </div>

            <div class="space-y-4 p-6">
              <p class="text-sm leading-relaxed text-[#444444]">
                {t(COPY.account.deleteModalBody)}
              </p>

              <label class="flex cursor-pointer items-start gap-3 rounded-2xl border border-stone-200 bg-stone-50 p-3.5 text-xs leading-relaxed text-[#222222]">
                <input
                  type="checkbox"
                  checked={deleteAcknowledged()}
                  disabled={deletingAccount()}
                  onChange={(e) => setDeleteAcknowledged(e.currentTarget.checked)}
                  class="mt-0.5 h-4 w-4 shrink-0 rounded border-stone-300 accent-rose-600"
                />
                <span>{t(COPY.account.deleteConfirmCheckbox)}</span>
              </label>

              <Show when={deleteError()}>
                {(err) => (
                  <div
                    role="alert"
                    class="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
                  >
                    {err()}
                  </div>
                )}
              </Show>

              <div class="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  disabled={deletingAccount()}
                  onClick={closeDeleteModal}
                  class="px-4 py-2 text-xs font-semibold sm:text-sm"
                >
                  {t(COPY.account.deleteKeepButton)}
                </Button>
                <button
                  type="submit"
                  disabled={!deleteAcknowledged() || deletingAccount()}
                  class="inline-flex cursor-pointer items-center justify-center rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-55 sm:text-sm"
                >
                  {deletingAccount()
                    ? t(COPY.account.deleteDeletingButton)
                    : t(COPY.account.deleteConfirmButton)}
                </button>
              </div>
            </div>
          </form>
        </div>
      </Show>

      {/* Cancel Booking Confirmation Modal */}
      <Show when={bookingToCancel()}>
        {(target) => (
          <div
            class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-booking-modal-title"
          >
            <button
              type="button"
              aria-label={t(COPY.account.cancelKeepButton)}
              onClick={closeCancelModal}
              class="animate-backdrop-in fixed inset-0 cursor-pointer bg-black/60 backdrop-blur-xs"
            />

            <form
              onSubmit={confirmCancelBooking}
              class="animate-fade-up relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl"
            >
              <div class="bg-[#111111] px-6 py-5 text-[#eeeeee]">
                <h3
                  id="cancel-booking-modal-title"
                  class="font-serif text-xl leading-tight font-normal text-white"
                >
                  {t(COPY.account.cancelModalTitle)}
                </h3>
                <p class="mt-1.5 text-xs leading-relaxed text-[#eeeeee]/75">
                  {t(COPY.account.cancelModalSubtitle)}
                </p>
              </div>

              <div class="space-y-4 p-6">
                <div class="rounded-2xl border border-stone-200 bg-[#eeeeee]/45 p-3.5">
                  <div class="text-sm font-semibold text-[#111111]">
                    {target().summary || target().treatments.join(", ")}
                  </div>
                  <div class="mt-1 text-xs text-[#555555]">
                    {formatDateTime(target().start, locale())}
                    <Show when={target().centerLabel}>{(center) => ` · ${center()}`}</Show>
                  </div>
                </div>

                <div>
                  <label
                    for="cancel-booking-reason"
                    class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                  >
                    {t(COPY.account.cancelReasonLabel)}
                  </label>
                  <textarea
                    id="cancel-booking-reason"
                    rows={3}
                    maxLength={500}
                    value={cancelReason()}
                    onInput={(e) => setCancelReason(e.currentTarget.value)}
                    placeholder={t(COPY.account.cancelReasonPlaceholder)}
                    disabled={cancellingBooking()}
                    class="mt-1.5 w-full resize-none rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm text-[#111111] placeholder:text-[#7d7d7d]/70 focus:border-[#56ab29] focus:outline-none disabled:opacity-60"
                  />
                </div>

                <Show when={cancelError()}>
                  {(err) => (
                    <div class="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                      {err()}
                    </div>
                  )}
                </Show>

                <div class="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={cancellingBooking()}
                    onClick={closeCancelModal}
                    class="px-4 py-2 text-xs font-semibold sm:text-sm"
                  >
                    {t(COPY.account.cancelKeepButton)}
                  </Button>
                  <button
                    type="submit"
                    disabled={cancellingBooking()}
                    class="inline-flex cursor-pointer items-center justify-center rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                  >
                    {cancellingBooking()
                      ? t(COPY.account.cancelCancellingButton)
                      : t(COPY.account.cancelConfirmButton)}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </Show>
    </div>
  );
}

/** Customer private portal showing appointments, bonus packs, orders, and editable profile settings. */
export function DesktopAccountPage(props: DesktopAccountPageProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const [accountDeleted, setAccountDeleted] = createSignal(false);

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

      <section class="bg-[#eeeeee] py-4 sm:py-10 md:py-14">
        <div class="mx-auto max-w-[1200px] px-2 sm:px-6 xl:px-8">
          <Suspense fallback={<AccountLoadingSkeleton />}>
            <Show
              when={!accountDeleted()}
              fallback={
                <div class="mx-auto max-w-lg rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-lg">
                  <div class="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#d3edc4] text-[#36671b]">
                    ✓
                  </div>
                  <h1 class="mt-4 text-2xl font-semibold text-[#111111]">
                    {t(COPY.account.deletedDoneTitle)}
                  </h1>
                  <p class="mt-2 text-sm leading-relaxed text-[#555555]">
                    {t(COPY.account.deletedDoneDesc)}
                  </p>
                  <a
                    href={getLocaleBasePath(locale())}
                    class="mt-6 inline-flex items-center justify-center rounded-xl bg-[#56ab29] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#36671b]"
                  >
                    {t(COPY.account.deletedDoneHomeCta)}
                  </a>
                </div>
              }
            >
              <Show when={!auth.loading()} fallback={<AccountLoadingSkeleton />}>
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
                      <p class="mt-2 text-sm text-[#7d7d7d]">
                        {t(COPY.account.signInRequiredDesc)}
                      </p>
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
                      cancelBooking={props.cancelBooking}
                      deleteAccount={props.deleteAccount}
                      onAccountDeleted={() => setAccountDeleted(true)}
                    />
                  )}
                </Show>
              </Show>
            </Show>
          </Suspense>
        </div>
      </section>
    </>
  );
}
