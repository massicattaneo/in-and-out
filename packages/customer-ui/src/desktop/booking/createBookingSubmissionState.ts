import type {
  BookingAvailabilityResponse,
  BookingSlot,
  CreateBookingInput,
  CreatedBookingResponse,
  PublicBonus,
  PublicCenter,
  PublicTreatment,
} from "@in-and-out/domain";
import { calculateBonusBundlePricing } from "@in-and-out/domain/pricing";
import { createEffect, createMemo, createSignal, type Accessor } from "solid-js";
import type { AuthModalSummary } from "../AuthModal";
import { getCenterDisplayName } from "../centerHelpers";
import { COPY, type Locale, type LocalizedText } from "../i18n";
import { formatEuroPrice, getBookingHref, getLocalizedTreatmentTitle } from "../treatmentHelpers";
import { formatDateChipParts, scrollToSectionAfterPaint } from "./bookingSchedule";

export interface BookingSubmissionOptions {
  selectedOnlineTreatments: Accessor<PublicTreatment[]>;
  selectedOnlineIds: Accessor<string[]>;
  activeCenter: Accessor<PublicCenter | null>;
  selectedDate: Accessor<string>;
  selectedSlot: Accessor<BookingSlot | null>;
  availability: Accessor<BookingAvailabilityResponse | null>;
  bonuses: Accessor<PublicBonus[]>;
  locale: Accessor<Locale>;
  t: (copy: LocalizedText) => string;
  todayStr: string;
  tomorrowStr: string;
  isAuthenticated: Accessor<boolean>;
  submitBooking: (payload: CreateBookingInput) => Promise<CreatedBookingResponse>;
  onBookingConfirmed: () => void;
  onBookingConflictReset: () => void;
  onResetForAnotherBooking: () => void;
}

export interface BookingSubmissionState {
  authModalOpen: Accessor<boolean>;
  setAuthModalOpen: (open: boolean) => void;
  submittingBooking: Accessor<boolean>;
  bookingError: Accessor<string | null>;
  confirmedBooking: Accessor<CreatedBookingResponse | null>;
  bundlePricing: Accessor<ReturnType<typeof calculateBonusBundlePricing>>;
  estimatedDurationMinutes: Accessor<number>;
  canProceedToBook: Accessor<boolean>;
  bookingRedirectTarget: Accessor<string>;
  modalSummary: Accessor<AuthModalSummary | null>;
  currentStepIndex: Accessor<number>;
  handleConfirmBooking: () => Promise<void>;
  handlePrimaryAction: () => void;
  resetForAnotherBooking: () => void;
}

function resolveBookingErrorMessage(err: unknown, t: (copy: LocalizedText) => string): string {
  const msg = err && typeof err === "object" && "message" in err ? String(err.message) : "";
  const lower = msg.toLowerCase();
  if (lower.includes("no longer available") || lower.includes("conflict")) {
    return t(COPY.booking.slotConflictError);
  }
  return t(COPY.booking.confirmError);
}

function buildBookingRedirectTarget(options: BookingSubmissionOptions): string {
  const base = getBookingHref(options.locale(), {
    treatmentIds: options.selectedOnlineIds(),
    centerId: options.activeCenter()?.id,
    date: options.selectedDate(),
  });
  const slot = options.selectedSlot();
  if (!slot) return base;
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}hora=${slot.start}`;
}

function buildAuthModalSummary(
  options: BookingSubmissionOptions,
  finalTotal: number,
): AuthModalSummary | null {
  const selected = options.selectedOnlineTreatments();
  const center = options.activeCenter();
  const slot = options.selectedSlot();
  if (selected.length === 0 || !center || !slot) return null;
  const dateParts = formatDateChipParts(
    options.selectedDate(),
    options.locale(),
    options.todayStr,
    options.tomorrowStr,
  );
  return {
    treatmentsLabel: selected
      .map((tr) => getLocalizedTreatmentTitle(tr, options.locale()))
      .join(" + "),
    centerLabel: getCenterDisplayName(center),
    dateTimeLabel: `${dateParts.fullLabel} · ${slot.timeLabel}–${slot.endTimeLabel}`,
    priceLabel: formatEuroPrice(finalTotal),
  };
}

function createBookingSummaryMemos(options: BookingSubmissionOptions) {
  const bundlePricing = createMemo(() =>
    calculateBonusBundlePricing(
      options.selectedOnlineTreatments().map((tr) => ({
        id: tr.id,
        unitPrice: tr.promoPrice ?? tr.price,
        quantity: 1,
      })),
      options.bonuses(),
    ),
  );
  const estimatedDurationMinutes = createMemo(() => {
    const avail = options.availability();
    if (avail && avail.totalDurationMinutes > 0) return avail.totalDurationMinutes;
    return options.selectedOnlineTreatments().reduce((sum, tr) => sum + tr.averageDuration, 0);
  });
  const canProceedToBook = createMemo(() => {
    const avail = options.availability();
    if (avail && !avail.bookingOnlineEnabled) return false;
    return Boolean(
      options.selectedOnlineTreatments().length > 0 &&
      options.activeCenter() &&
      options.selectedDate() &&
      options.selectedSlot(),
    );
  });
  const bookingRedirectTarget = createMemo(() => buildBookingRedirectTarget(options));
  const modalSummary = createMemo(() => buildAuthModalSummary(options, bundlePricing().finalTotal));

  return {
    bundlePricing,
    estimatedDurationMinutes,
    canProceedToBook,
    bookingRedirectTarget,
    modalSummary,
  };
}

function createConfirmBookingAction(params: {
  options: BookingSubmissionOptions;
  submittingBooking: Accessor<boolean>;
  setSubmittingBooking: (submitting: boolean) => void;
  setBookingError: (error: string | null) => void;
  setConfirmedBooking: (booking: CreatedBookingResponse | null) => void;
}) {
  return async () => {
    const center = params.options.activeCenter();
    const slot = params.options.selectedSlot();
    const ids = params.options.selectedOnlineIds();
    if (!center || !slot || ids.length === 0 || params.submittingBooking()) return;

    params.setBookingError(null);
    params.setSubmittingBooking(true);
    try {
      const result = await params.options.submitBooking({
        date: params.options.selectedDate(),
        start: slot.start,
        centerId: center.id,
        treatmentIds: ids,
      });
      params.setConfirmedBooking(result);
      params.options.onBookingConfirmed();
      scrollToSectionAfterPaint("booking-confirmed");
    } catch (err) {
      params.setBookingError(resolveBookingErrorMessage(err, params.options.t));
      params.options.onBookingConflictReset();
    } finally {
      params.setSubmittingBooking(false);
    }
  };
}

export function createBookingSubmissionState(
  options: BookingSubmissionOptions,
): BookingSubmissionState {
  const [authModalOpen, setAuthModalOpen] = createSignal(false);
  const [submittingBooking, setSubmittingBooking] = createSignal(false);
  const [bookingError, setBookingError] = createSignal<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = createSignal<CreatedBookingResponse | null>(null);
  const memos = createBookingSummaryMemos(options);

  createEffect(() => {
    options.selectedOnlineIds();
    options.selectedDate();
    setBookingError(null);
  });

  const handleConfirmBooking = createConfirmBookingAction({
    options,
    submittingBooking,
    setSubmittingBooking,
    setBookingError,
    setConfirmedBooking,
  });

  const handlePrimaryAction = () => {
    if (!memos.canProceedToBook() || submittingBooking()) return;
    if (!options.isAuthenticated()) {
      setAuthModalOpen(true);
      return;
    }
    void handleConfirmBooking();
  };

  return {
    ...memos,
    authModalOpen,
    setAuthModalOpen,
    submittingBooking,
    bookingError,
    confirmedBooking,
    currentStepIndex: () =>
      options.selectedOnlineTreatments().length === 0 ? 1 : options.selectedSlot() ? 3 : 2,
    handleConfirmBooking,
    handlePrimaryAction,
    resetForAnotherBooking: () => {
      setConfirmedBooking(null);
      setBookingError(null);
      options.onResetForAnotherBooking();
    },
  };
}
