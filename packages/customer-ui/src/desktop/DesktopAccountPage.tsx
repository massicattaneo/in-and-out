import type {
  AuthSessionUser,
  CancelBookingInput,
  CancelBookingResponse,
  CustomerAccountOverview,
  CustomerBookingSummary,
  CustomerOrderSummary,
  DeleteCustomerAccountInput,
  DeleteCustomerAccountResponse,
  RequestCustomerOrderInvoiceInput,
  RequestCustomerOrderInvoiceResponse,
} from "@in-and-out/domain";
import { createSignal, Show, Suspense, type Accessor } from "solid-js";
import { AccountHeaderBanner } from "./account/AccountHeaderBanner";
import { AccountTabBar } from "./account/AccountTabBar";
import { BookingListPanel } from "./account/BookingListPanel";
import { CancelBookingModal } from "./account/CancelBookingModal";
import { DeleteAccountModal } from "./account/DeleteAccountModal";
import { OrderInvoiceModal } from "./account/OrderInvoiceModal";
import { OrdersHistoryPanel } from "./account/OrdersHistoryPanel";
import { ProfileSettingsPanel } from "./account/ProfileSettingsPanel";
import { QrCodeModal } from "./account/QrCodeModal";
import {
  resolveAccountTab,
  type AccountTabId,
  type OrderDayInvoice,
} from "./account/accountFormatting";
import { createAccountOverviewState } from "./account/createAccountOverviewState";
import { useAuth } from "./authStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { getAccountBasePath, getLocaleBasePath, getLoginBasePath } from "./treatmentHelpers";

export type { AccountTabId } from "./account/accountFormatting";

export interface DesktopAccountPageProps {
  initialOverview?: CustomerAccountOverview;
  fetchOverview?: () => Promise<CustomerAccountOverview>;
  cancelBooking?: (input: CancelBookingInput) => Promise<CancelBookingResponse>;
  deleteAccount?: (input: DeleteCustomerAccountInput) => Promise<DeleteCustomerAccountResponse>;
  requestOrderInvoice?: (
    input: RequestCustomerOrderInvoiceInput,
  ) => Promise<RequestCustomerOrderInvoiceResponse>;
}

interface DesktopAccountPortalProps extends DesktopAccountPageProps {
  user: Accessor<AuthSessionUser>;
  onAccountDeleted: () => void;
}

function AccountLoadingSkeleton() {
  return (
    <div class="space-y-3 sm:space-y-6" aria-busy="true">
      <div class="rounded-3xl border border-[#1c2e16]/10 bg-[linear-gradient(116deg,#eff7ec_0%,#deeed7_42%,#c8e0bd_76%,#b4d4a6_100%)] p-7 shadow-lg md:p-9">
        <div class="h-3 w-28 animate-pulse rounded bg-[#1c2e16]/12" />
        <div class="mt-3 h-8 w-56 animate-pulse rounded-lg bg-[#1c2e16]/15" />
        <div class="mt-2 h-4 w-44 animate-pulse rounded bg-[#1c2e16]/10" />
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

function AccountDeletedNotice() {
  const { locale, t } = useLocale();

  return (
    <div class="mx-auto max-w-lg rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-lg">
      <div class="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#d3edc4] text-[#36671b]">
        ✓
      </div>
      <h1 class="mt-4 text-2xl font-semibold text-[#111111]">{t(COPY.account.deletedDoneTitle)}</h1>
      <p class="mt-2 text-sm leading-relaxed text-[#555555]">{t(COPY.account.deletedDoneDesc)}</p>
      <a
        href={getLocaleBasePath(locale())}
        class="mt-6 inline-flex items-center justify-center rounded-xl bg-[#56ab29] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#36671b]"
      >
        {t(COPY.account.deletedDoneHomeCta)}
      </a>
    </div>
  );
}

function AccountSignInGate() {
  const { locale, t } = useLocale();
  const loginRedirectHref = () =>
    `${getLoginBasePath(locale())}?redirect=${encodeURIComponent(getAccountBasePath(locale()))}`;

  return (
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
  );
}

/** Authenticated account portal rendered inside <Suspense> after auth resolves so overviewResource participates in SSR. */
function DesktopAccountPortal(props: DesktopAccountPortalProps) {
  const { t } = useLocale();
  const auth = useAuth();
  const { overview, overviewLoading, refetchOverview } = createAccountOverviewState({
    initialOverview: () => props.initialOverview,
    fetchOverview: () => props.fetchOverview,
  });

  const [cancelledBookingIds, setCancelledBookingIds] = createSignal<string[]>([]);
  const [bookingToCancel, setBookingToCancel] = createSignal<CustomerBookingSummary | null>(null);
  const [cancelSuccess, setCancelSuccess] = createSignal(false);
  const [deleteModalOpen, setDeleteModalOpen] = createSignal(false);
  const [qrModalOpen, setQrModalOpen] = createSignal(false);
  const [invoiceTargetOrder, setInvoiceTargetOrder] = createSignal<CustomerOrderSummary | null>(
    null,
  );
  const [localInvoicesByDate, setLocalInvoicesByDate] = createSignal<
    Record<string, OrderDayInvoice>
  >({});

  const activeTab = (): AccountTabId => resolveAccountTab(auth.accountTab());
  const setActiveTab = (tab: AccountTabId) => auth.setAccountTab(tab);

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

  const handleRequestCancel = (booking: CustomerBookingSummary) => {
    setCancelSuccess(false);
    setBookingToCancel(booking);
  };

  const handleBookingCancelled = (bookingId: string) => {
    setCancelledBookingIds((prev) => (prev.includes(bookingId) ? prev : [...prev, bookingId]));
    setBookingToCancel(null);
    setCancelSuccess(true);
    void auth.refreshNextBooking();
    if (props.initialOverview === undefined) {
      void refetchOverview();
    }
  };

  const handleInvoiceCreated = (response: RequestCustomerOrderInvoiceResponse) => {
    setLocalInvoicesByDate((prev) => ({
      ...prev,
      [response.dateStr]: {
        billNumber: response.billNumber,
        downloadPath: response.downloadPath,
      },
    }));
    void refetchOverview();
  };

  return (
    <div class="space-y-3 sm:space-y-6">
      <AccountHeaderBanner
        user={props.user}
        onOpenQrModal={() => setQrModalOpen(true)}
        onRefetchOverview={refetchOverview}
      />

      <AccountTabBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        upcomingCount={() => upcomingBookings().length}
        pastCount={() => pastBookings().length}
        ordersCount={() => overview().orders.length}
      />

      <Show when={activeTab() === "bookings"}>
        <BookingListPanel
          bookings={upcomingBookings}
          loading={overviewLoading}
          allowCancel={true}
          emptyText={t(COPY.account.noBookings)}
          showBookCta={true}
          cancelSuccess={cancelSuccess}
          onRequestCancel={handleRequestCancel}
        />
      </Show>

      <Show when={activeTab() === "pastBookings"}>
        <BookingListPanel
          bookings={pastBookings}
          loading={overviewLoading}
          allowCancel={false}
          emptyText={t(COPY.account.noPastBookings)}
        />
      </Show>

      <Show when={activeTab() === "orders"}>
        <OrdersHistoryPanel
          orders={() => overview().orders}
          loading={overviewLoading}
          localInvoicesByDate={localInvoicesByDate}
          onRequestInvoice={(order) => setInvoiceTargetOrder(order)}
        />
      </Show>

      <Show when={activeTab() === "profile"}>
        <ProfileSettingsPanel
          user={props.user}
          upcomingBookingsCount={() => upcomingBookings().length}
          onViewBookings={() => setActiveTab("bookings")}
          onOpenDeleteModal={() => setDeleteModalOpen(true)}
        />
      </Show>

      <OrderInvoiceModal
        targetOrder={invoiceTargetOrder}
        user={props.user}
        savedBillingProfile={() => overview().lastBillInfo}
        requestOrderInvoice={props.requestOrderInvoice}
        onClose={() => setInvoiceTargetOrder(null)}
        onInvoiceCreated={handleInvoiceCreated}
      />

      <QrCodeModal
        open={qrModalOpen}
        user={props.user}
        qrToken={() => overview().qrToken}
        onClose={() => setQrModalOpen(false)}
      />

      <DeleteAccountModal
        open={deleteModalOpen}
        hasUpcomingBookings={() => upcomingBookings().length > 0}
        deleteAccount={props.deleteAccount}
        onClose={() => setDeleteModalOpen(false)}
        onAccountDeleted={props.onAccountDeleted}
        onRefetchOverview={() => {
          if (props.initialOverview === undefined) {
            void refetchOverview();
          }
        }}
      />

      <CancelBookingModal
        booking={bookingToCancel}
        cancelBooking={props.cancelBooking}
        onClose={() => setBookingToCancel(null)}
        onBookingCancelled={handleBookingCancelled}
      />
    </div>
  );
}

/** Customer private portal showing appointments, bonus packs, orders, and editable profile settings. */
export function DesktopAccountPage(props: DesktopAccountPageProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const [accountDeleted, setAccountDeleted] = createSignal(false);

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
            <Show when={!accountDeleted()} fallback={<AccountDeletedNotice />}>
              <Show when={!auth.loading()} fallback={<AccountLoadingSkeleton />}>
                <Show when={auth.authenticated() && auth.user()} fallback={<AccountSignInGate />}>
                  {(user) => (
                    <DesktopAccountPortal
                      user={user}
                      initialOverview={props.initialOverview}
                      fetchOverview={props.fetchOverview}
                      cancelBooking={props.cancelBooking}
                      deleteAccount={props.deleteAccount}
                      requestOrderInvoice={props.requestOrderInvoice}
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
