import type {
  BookingAvailabilityResponse,
  CreateBookingInput,
  CreatedBookingResponse,
  PublicCenter,
  PublicTreatment,
} from "@in-and-out/domain";
import { RouterContext } from "@solidjs/router";
import { Show, Suspense, useContext } from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";
import { AuthModal } from "./AuthModal";
import { useAuth } from "./authStore";
import { useBonuses } from "./bonusesStore";
import { BookingConfirmedCard } from "./booking/BookingConfirmedCard";
import { BookingHeroHeader } from "./booking/BookingHeroHeader";
import { BookingMobileActionBar, MobileSelectedRecapBar } from "./booking/BookingMobileActionBar";
import {
  formatDateChipParts,
  readInitialBookingQuery,
  scrollToSection,
  toMadridDateStr,
} from "./booking/bookingSchedule";
import { BookingSummarySidebar } from "./booking/BookingSummarySidebar";
import { createBookingAvailabilityState } from "./booking/createBookingAvailabilityState";
import { createBookingSelectionState } from "./booking/createBookingSelectionState";
import { createBookingSubmissionState } from "./booking/createBookingSubmissionState";
import { StudioDateStep } from "./booking/StudioDateStep";
import { TimeSlotStep } from "./booking/TimeSlotStep";
import { TreatmentSelectionStep } from "./booking/TreatmentSelectionStep";
import { useCenters } from "./centersStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { getBookingBasePath } from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";

export { toMadridDateStr };

export interface DesktopBookingPageProps {
  treatments?: PublicTreatment[];
  mostRequested?: PublicTreatment[];
  centers?: PublicCenter[];
  initialTreatmentIds?: string[];
  initialDate?: string;
  initialCenterId?: string;
  fetchAvailability?: (input: {
    date: string;
    treatmentIds: string[];
  }) => Promise<BookingAvailabilityResponse>;
  createBooking?: (input: CreateBookingInput) => Promise<CreatedBookingResponse>;
}

function readInitialSearchString(routerSearch: string | undefined): string {
  if (routerSearch !== undefined) return routerSearch;
  return !isServer && typeof window !== "undefined" ? window.location.search : "";
}

function useBookingPageState(props: DesktopBookingPageProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();
  const auth = useAuth();
  const router = useContext(RouterContext);
  const treatmentsStore = useTreatments();
  const centersStore = useCenters();
  const { bonuses } = useBonuses();

  const parsedInitial = readInitialBookingQuery(readInitialSearchString(router?.location.search));
  const centers = () => props.centers ?? centersStore.centers();

  const selection = createBookingSelectionState({
    initialTreatmentIds: props.initialTreatmentIds ?? parsedInitial.treatmentIds,
    allTreatments: () => props.treatments ?? treatmentsStore.treatments(),
    mostRequested: () => props.mostRequested ?? treatmentsStore.mostRequested(),
    locale,
    t,
    isAuthenticated: auth.authenticated,
    fetchAccountOverview: () => platform().apiClient?.account?.overview?.query?.() ?? null,
  });

  const availability = createBookingAvailabilityState({
    centers,
    selectedOnlineIds: selection.selectedOnlineIds,
    initialDate: props.initialDate ?? parsedInitial.date,
    initialCenterId: props.initialCenterId ?? parsedInitial.centerId,
    initialSlotStart: parsedInitial.slotStart,
    storeSelectedCenterId: centersStore.selectedCenterId,
    onSelectStoreCenter: (centerId) => centersStore.selectCenter(centerId),
    loadAvailability: (input) => {
      if (props.fetchAvailability) return props.fetchAvailability(input);
      return platform().apiClient?.booking.availability.query(input) ?? null;
    },
  });

  const submission = createBookingSubmissionState({
    selectedOnlineTreatments: selection.selectedOnlineTreatments,
    selectedOnlineIds: selection.selectedOnlineIds,
    activeCenter: availability.activeCenter,
    selectedDate: availability.selectedDate,
    selectedSlot: availability.selectedSlot,
    availability: availability.availability,
    bonuses,
    locale,
    t,
    todayStr: availability.todayStr,
    tomorrowStr: availability.tomorrowStr,
    isAuthenticated: auth.authenticated,
    submitBooking: (payload) =>
      props.createBooking
        ? props.createBooking(payload)
        : platform().apiClient!.booking.create.mutate(payload),
    onBookingConfirmed: () => {
      availability.clearAvailabilityCache();
      void auth.refreshNextBooking();
    },
    onBookingConflictReset: () => {
      availability.clearAvailabilityCache();
      availability.setSelectedSlot(null);
      availability.refetchAvailability();
    },
    onResetForAnotherBooking: () => {
      availability.setSelectedSlot(null);
      selection.clearSelectedTreatments();
      availability.refetchAvailability();
    },
  });

  const selectedDateFullLabel = () =>
    formatDateChipParts(
      availability.selectedDate(),
      locale(),
      availability.todayStr,
      availability.tomorrowStr,
    ).fullLabel;

  return { auth, centers, locale, t, selection, availability, submission, selectedDateFullLabel };
}

function BookingStepsGrid(props: { state: ReturnType<typeof useBookingPageState> }) {
  const selection = () => props.state.selection;
  const availability = () => props.state.availability;
  const submission = () => props.state.submission;

  return (
    <div class="grid grid-cols-1 gap-3 sm:gap-8 lg:grid-cols-12 lg:items-start">
      <div class="space-y-4 lg:col-span-7 lg:space-y-5 xl:col-span-8">
        <MobileSelectedRecapBar
          visible={
            selection().mobileStep() === 2 && selection().selectedOnlineTreatments().length > 0
          }
          treatments={selection().selectedOnlineTreatments()}
          estimatedDurationMinutes={submission().estimatedDurationMinutes()}
          finalTotalEur={submission().bundlePricing().finalTotal}
          onEditStep1={() => selection().goToMobileStep(1)}
        />

        <TreatmentSelectionStep
          mobileStep={selection().mobileStep()}
          step1Expanded={selection().step1Expanded()}
          selectedOnlineTreatments={selection().selectedOnlineTreatments()}
          selectedOfflineTreatments={selection().selectedOfflineTreatments()}
          selectedIds={selection().selectedIds()}
          estimatedDurationMinutes={submission().estimatedDurationMinutes()}
          centers={props.state.centers()}
          searchQuery={selection().searchQuery()}
          filteredCount={selection().filteredTreatments().length}
          onlineCount={selection().onlineTreatments().length}
          activeCategory={selection().activeCategory()}
          categoryTabs={selection().categoryTabs()}
          repeatTreatments={selection().repeatTreatments()}
          visibleTreatments={selection().visibleTreatments()}
          treatmentListHeading={selection().treatmentListHeading()}
          hasActiveFilter={selection().hasActiveFilter()}
          showAllTreatments={selection().showAllTreatments()}
          onExpandStep1={() => selection().setStep1Expanded(true)}
          onCollapseAndScrollToStep2={selection().collapseAndScrollToStep2}
          onClearSelected={selection().clearSelectedTreatments}
          onRemoveTreatment={selection().removeTreatment}
          onToggleTreatment={selection().toggleTreatment}
          onSearchInput={selection().setSearchQuery}
          onSelectCategory={selection().setActiveCategory}
          onShowAllChange={selection().setShowAllTreatments}
        />

        <StudioDateStep
          mobileStep={selection().mobileStep()}
          hasSelectedTreatments={selection().selectedOnlineTreatments().length > 0}
          centers={props.state.centers()}
          activeCenterId={availability().activeCenter()?.id ?? null}
          availability={availability().availability()}
          availabilityLoading={availability().availabilityLoading()}
          todayStr={availability().todayStr}
          tomorrowStr={availability().tomorrowStr}
          workingDates={availability().workingDates()}
          selectedDate={availability().selectedDate()}
          onSelectCenter={availability().selectCenter}
          onSelectDate={availability().setSelectedDate}
        />

        <TimeSlotStep
          mobileStep={selection().mobileStep()}
          hasSelectedTreatments={selection().selectedOnlineTreatments().length > 0}
          availability={availability().availability()}
          availabilityLoading={availability().availabilityLoading()}
          availabilityError={availability().availabilityError()}
          activeCenterAvailability={availability().activeCenterAvailability()}
          morningSlots={availability().morningSlots()}
          afternoonSlots={availability().afternoonSlots()}
          selectedSlot={availability().selectedSlot()}
          allCentersClosed={availability().allCentersClosed()}
          otherAvailableCenter={availability().otherAvailableCenter()}
          onSelectSlot={availability().setSelectedSlot}
          onSelectCenter={availability().selectCenter}
          onSelectNextDay={availability().selectNextWorkingDate}
          onRetryAvailability={availability().refetchAvailability}
        />

        <Show when={submission().bookingError()}>
          {(err) => (
            <div
              role="alert"
              class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 lg:hidden"
            >
              {err()}
            </div>
          )}
        </Show>
      </div>

      <BookingSummarySidebar
        selectedOnlineTreatments={selection().selectedOnlineTreatments()}
        activeCenter={availability().activeCenter()}
        dateFullLabel={props.state.selectedDateFullLabel()}
        selectedSlot={availability().selectedSlot()}
        estimatedDurationMinutes={submission().estimatedDurationMinutes()}
        discountEur={submission().bundlePricing().discount}
        finalTotalEur={submission().bundlePricing().finalTotal}
        authenticated={props.state.auth.authenticated()}
        user={props.state.auth.user()}
        bookingError={submission().bookingError()}
        canProceedToBook={submission().canProceedToBook()}
        submittingBooking={submission().submittingBooking()}
        onRemoveTreatment={selection().removeTreatment}
        onPrimaryAction={submission().handlePrimaryAction}
      />
    </div>
  );
}

function DesktopBookingPageContent(props: DesktopBookingPageProps) {
  const state = useBookingPageState(props);
  const { auth, locale, t, selection, availability, submission, selectedDateFullLabel } = state;

  return (
    <>
      <SeoHead
        title={t(COPY.booking.seoTitle)}
        description={t(COPY.booking.seoDescription)}
        canonicalPath={getBookingBasePath(locale())}
        alternates={{ es: "/es/reservar", en: "/en/book" }}
      />

      <BookingHeroHeader
        confirmed={Boolean(submission.confirmedBooking())}
        mobileStep={selection.mobileStep()}
        selectedCount={selection.selectedOnlineTreatments().length}
        hasSelectedSlot={Boolean(availability.selectedSlot())}
        currentStepIndex={submission.currentStepIndex()}
        onSelectMobileStep={selection.goToMobileStep}
        onSelectDesktopStep={(stepNum, sectionId) => {
          if (stepNum === 1) selection.setStep1Expanded(true);
          scrollToSection(sectionId);
        }}
      />

      <section class="mx-auto max-w-7xl px-2 pt-4 pb-40 sm:px-6 lg:py-10 xl:px-8">
        <Show
          when={!submission.confirmedBooking()}
          fallback={
            <Show when={submission.confirmedBooking()}>
              {(confirmed) => (
                <BookingConfirmedCard
                  confirmed={confirmed()}
                  userEmail={auth.user()?.email}
                  dateFullLabel={selectedDateFullLabel()}
                  onBookAnother={submission.resetForAnotherBooking}
                />
              )}
            </Show>
          }
        >
          <BookingStepsGrid state={state} />
        </Show>
      </section>

      <BookingMobileActionBar
        visible={!submission.confirmedBooking() && selection.selectedOnlineTreatments().length > 0}
        mobileStep={selection.mobileStep()}
        selectedCount={selection.selectedOnlineTreatments().length}
        activeCenter={availability.activeCenter()}
        selectedSlot={availability.selectedSlot()}
        estimatedDurationMinutes={submission.estimatedDurationMinutes()}
        discountEur={submission.bundlePricing().discount}
        finalTotalEur={submission.bundlePricing().finalTotal}
        canProceedToBook={submission.canProceedToBook()}
        submittingBooking={submission.submittingBooking()}
        authenticated={auth.authenticated()}
        onGoToStep2={() => selection.goToMobileStep(2)}
        onPrimaryAction={submission.handlePrimaryAction}
      />

      <AuthModal
        open={submission.authModalOpen()}
        onClose={() => submission.setAuthModalOpen(false)}
        onAuthenticated={() => {
          void submission.handleConfirmBooking();
        }}
        redirectTarget={submission.bookingRedirectTarget()}
        summary={submission.modalSummary()}
      />
    </>
  );
}

/** Public interactive booking page up to the authentication modal gate. */
export function DesktopBookingPage(props: DesktopBookingPageProps) {
  const { t } = useLocale();
  return (
    <Suspense
      fallback={
        <section class="mx-auto max-w-7xl px-2 py-16 text-center text-sm text-[#7d7d7d] sm:px-6 xl:px-8">
          {t(COPY.categories.loading)}
        </section>
      }
    >
      <DesktopBookingPageContent {...props} />
    </Suspense>
  );
}
