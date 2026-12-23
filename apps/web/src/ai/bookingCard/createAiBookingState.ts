import { useCustomerPlatform } from "@in-and-out/customer-ui/CustomerHomePage";
import { useAuth } from "@in-and-out/customer-ui/desktop/authStore";
import { useLocale, type Locale } from "@in-and-out/customer-ui/desktop/i18n";
import type { CreatedBookingResponse } from "@in-and-out/domain";
import {
  createEffect,
  createMemo,
  createSignal,
  untrack,
  type Accessor,
  type Setter,
} from "solid-js";
import { consumePendingAiBooking, type PendingAiBooking } from "../aiOAuthResume";
import {
  getMadridTodayStr,
  mergeAvailabilityCenters,
  resolveBookingError,
  resolveInitialCenterId,
  type AiBookingProposal,
  type AiBookingProposalCenter,
  type AiBookingProposalSlot,
} from "./aiBookingSchedule";

export interface AiBookingStateOptions {
  initialProposal: () => AiBookingProposal;
  onPrepareOAuthResume?: (pending: PendingAiBooking) => void;
}

interface BookingStateStore {
  locale: Accessor<Locale>;
  auth: ReturnType<typeof useAuth>;
  platform: ReturnType<typeof useCustomerPlatform>;
  todayStr: string;
  proposal: Accessor<AiBookingProposal>;
  setProposal: Setter<AiBookingProposal>;
  selectedCenterId: Accessor<string>;
  setSelectedCenterId: Setter<string>;
  selectedSlot: Accessor<AiBookingProposalSlot | null>;
  setSelectedSlot: Setter<AiBookingProposalSlot | null>;
  loadingDate: Accessor<boolean>;
  setLoadingDate: Setter<boolean>;
  confirming: Accessor<boolean>;
  setConfirming: Setter<boolean>;
  confirmed: Accessor<CreatedBookingResponse | null>;
  setConfirmed: Setter<CreatedBookingResponse | null>;
  errorMsg: Accessor<string | null>;
  setErrorMsg: Setter<string | null>;
  activeCenter: Accessor<AiBookingProposalCenter | null>;
}

async function fetchAvailabilityForDate(store: BookingStateStore, targetDate: string) {
  if (store.loadingDate() || targetDate < store.todayStr) return;
  const apiClient = store.platform().apiClient;
  if (!apiClient) return;

  store.setLoadingDate(true);
  store.setErrorMsg(null);
  store.setSelectedSlot(null);

  try {
    const current = store.proposal();
    const res = await apiClient.booking.availability.query({
      date: targetDate,
      treatmentIds: current.treatments.map((t) => t.id),
    });

    const nextCenters = mergeAvailabilityCenters(current.centers, res.centers);
    store.setProposal({
      ...current,
      date: res.date,
      bookingOnlineEnabled: res.bookingOnlineEnabled,
      totalDurationMinutes: res.totalDurationMinutes || current.totalDurationMinutes,
      centers: nextCenters,
    });

    const currentCenterHasSlots = nextCenters.some(
      (c) => c.centerId === store.selectedCenterId() && c.slots.length > 0,
    );
    if (!currentCenterHasSlots) {
      const fallback = nextCenters.find((c) => c.slots.length > 0) ?? nextCenters[0];
      if (fallback) store.setSelectedCenterId(fallback.centerId);
    }
  } catch {
    store.setErrorMsg(
      store.locale() === "en"
        ? "Could not refresh availability for that date."
        : "No se pudo actualizar la disponibilidad para ese día.",
    );
  } finally {
    store.setLoadingDate(false);
  }
}

async function submitSelectedBooking(store: BookingStateStore) {
  const slot = store.selectedSlot();
  const center = store.activeCenter();
  const apiClient = store.platform().apiClient;
  if (!slot || !center || !apiClient || store.confirming()) return;

  store.setConfirming(true);
  store.setErrorMsg(null);

  try {
    const created = await apiClient.booking.create.mutate({
      date: store.proposal().date,
      start: slot.start,
      centerId: center.centerId,
      treatmentIds: store.proposal().treatments.map((t) => t.id),
    });
    store.setConfirmed(created);
    void store.auth.refreshNextBooking().catch(() => {});
  } catch (err) {
    const { message, isConflict } = resolveBookingError(err, store.locale());
    store.setErrorMsg(message);
    if (isConflict) {
      void fetchAvailabilityForDate(store, store.proposal().date);
    }
  } finally {
    store.setConfirming(false);
  }
}

function registerOAuthBookingResume(store: BookingStateStore) {
  // Resume pending booking automatically if the user just returned from Google/Facebook/Apple OAuth.
  createEffect(() => {
    if (!store.auth.authenticated() || store.confirmed() || store.confirming()) return;
    const current = store.proposal();
    const pending = consumePendingAiBooking(
      current.date,
      current.treatments.map((t) => t.id),
    );
    if (!pending) return;
    const center = current.centers.find((c) => c.centerId === pending.centerId);
    const slot = center?.slots.find((s) => s.start === pending.slotStart);
    if (!center || !slot) return;
    store.setSelectedCenterId(center.centerId);
    store.setSelectedSlot(slot);
    void submitSelectedBooking(store);
  });
}

function createBookingStore(options: AiBookingStateOptions): BookingStateStore {
  const { locale } = useLocale();
  const auth = useAuth();
  const platform = useCustomerPlatform();

  const initial = untrack(options.initialProposal);
  const [proposal, setProposal] = createSignal<AiBookingProposal>(initial);
  const [selectedCenterId, setSelectedCenterId] = createSignal(resolveInitialCenterId(initial));
  const [selectedSlot, setSelectedSlot] = createSignal<AiBookingProposalSlot | null>(null);
  const [loadingDate, setLoadingDate] = createSignal(false);
  const [confirming, setConfirming] = createSignal(false);
  const [confirmed, setConfirmed] = createSignal<CreatedBookingResponse | null>(null);
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);

  const activeCenter = createMemo(() => {
    const p = proposal();
    return p.centers.find((c) => c.centerId === selectedCenterId()) ?? p.centers[0] ?? null;
  });

  return {
    locale,
    auth,
    platform,
    todayStr: getMadridTodayStr(),
    proposal,
    setProposal,
    selectedCenterId,
    setSelectedCenterId,
    selectedSlot,
    setSelectedSlot,
    loadingDate,
    setLoadingDate,
    confirming,
    setConfirming,
    confirmed,
    setConfirmed,
    errorMsg,
    setErrorMsg,
    activeCenter,
  };
}

function confirmOrPromptAuth(
  store: BookingStateStore,
  options: AiBookingStateOptions,
  openAuthModal: () => void,
) {
  const slot = store.selectedSlot();
  const center = store.activeCenter();
  if (!slot || !center) return;
  if (!store.auth.authenticated()) {
    options.onPrepareOAuthResume?.({
      date: store.proposal().date,
      centerId: center.centerId,
      slotStart: slot.start,
      treatmentIds: store.proposal().treatments.map((t) => t.id),
    });
    openAuthModal();
    return;
  }
  void submitSelectedBooking(store);
}

export function createAiBookingState(options: AiBookingStateOptions) {
  const store = createBookingStore(options);
  const [authModalOpen, setAuthModalOpen] = createSignal(false);
  const treatmentsSummary = createMemo(() =>
    store
      .proposal()
      .treatments.map((t) => t.title)
      .join(" + "),
  );

  registerOAuthBookingResume(store);

  return {
    locale: store.locale,
    auth: store.auth,
    todayStr: store.todayStr,
    proposal: store.proposal,
    activeCenter: store.activeCenter,
    treatmentsSummary,
    selectedSlot: store.selectedSlot,
    loadingDate: store.loadingDate,
    confirming: store.confirming,
    authModalOpen,
    setAuthModalOpen,
    confirmed: store.confirmed,
    errorMsg: store.errorMsg,
    selectCenter: (centerId: string) => {
      store.setSelectedCenterId(centerId);
      store.setSelectedSlot(null);
      store.setErrorMsg(null);
    },
    selectSlot: (slot: AiBookingProposalSlot) => {
      store.setSelectedSlot(slot);
      store.setErrorMsg(null);
    },
    loadAvailabilityForDate: (targetDate: string) => fetchAvailabilityForDate(store, targetDate),
    executeBooking: () => submitSelectedBooking(store),
    handleConfirmClick: () => confirmOrPromptAuth(store, options, () => setAuthModalOpen(true)),
  };
}
