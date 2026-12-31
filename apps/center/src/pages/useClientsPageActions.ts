import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopCashEditableCenter,
  DesktopClientSummary,
  DesktopTodayBookingsResponse,
} from "@in-and-out/domain";
import { createSignal } from "solid-js";
import { buildCashModalLaunchState } from "./appointments/appointmentMutations";
import type { CashModalLaunchState } from "./appointments/appointmentTypes";
import { getMadridDateTimeParts } from "./cashDateUtils";
import type { TodayBookingItem } from "./TodayBookingCard";

export interface PayBookingModalState {
  bookingId: string;
  selectedDate: string;
  launch: CashModalLaunchState;
  editableCenters: readonly DesktopCashEditableCenter[];
}

async function persistLinkedBookingClient(
  desktopClient: DesktopApiClient,
  booking: TodayBookingItem,
  client: DesktopClientSummary,
): Promise<void> {
  const fullBooking = await desktopClient.bookings.byId.query({ id: booking.id });
  await desktopClient.bookings.update.mutate({
    id: fullBooking.id,
    workerId: fullBooking.workerId,
    start: fullBooking.start,
    end: fullBooking.end,
    summary: fullBooking.summary,
    label: fullBooking.label,
    processId: fullBooking.processId,
    clientId: client.id,
    email: client.email || fullBooking.email,
    treatments: fullBooking.treatments,
    blockedWith: fullBooking.blockedWith,
    skipCheckAvailability: true,
  });
}

export function patchTodayBookingClient(
  prev: DesktopTodayBookingsResponse,
  bookingId: string,
  client: DesktopClientSummary,
): DesktopTodayBookingsResponse {
  return {
    ...prev,
    bookings: prev.bookings.map((item) =>
      item.id === bookingId
        ? {
            ...item,
            clientId: client.id,
            clientName: client.name,
            clientSurname: client.surname,
            clientTel: client.tel,
          }
        : item,
    ),
  };
}

export function useLinkBookingClientState(params: {
  getClient: () => DesktopApiClient;
  onPatched: (bookingId: string, client: DesktopClientSummary) => void;
}) {
  const [booking, setBooking] = createSignal<TodayBookingItem | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  const open = (target: TodayBookingItem) => {
    setError(null);
    setBooking(target);
  };

  const close = () => {
    setBooking(null);
    setError(null);
  };

  const confirm = async (target: TodayBookingItem, client: DesktopClientSummary) => {
    setBusy(true);
    setError(null);
    try {
      await persistLinkedBookingClient(params.getClient(), target, client);
      params.onPatched(target.id, client);
      setBooking(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo vincular el cliente a la cita");
    } finally {
      setBusy(false);
    }
  };

  return { booking, busy, error, open, close, confirm };
}

export function usePayTodayBookingState(params: {
  getClient: () => DesktopApiClient;
  onError: (message: string) => void;
}) {
  const [modalState, setModalState] = createSignal<PayBookingModalState | null>(null);
  const [loadingBookingId, setLoadingBookingId] = createSignal<string | null>(null);

  const openForBooking = async (booking: TodayBookingItem) => {
    if (loadingBookingId()) return;
    setLoadingBookingId(booking.id);
    try {
      const selectedDate = getMadridDateTimeParts(booking.start).dateStr;
      const client = params.getClient();
      const [fullBooking, daySchedule] = await Promise.all([
        client.bookings.byId.query({ id: booking.id }),
        client.bookings.day.query({ date: selectedDate }),
      ]);
      const launch = buildCashModalLaunchState(fullBooking, daySchedule);
      setModalState({
        bookingId: booking.id,
        selectedDate,
        launch,
        editableCenters: daySchedule.editableCenters,
      });
    } catch (err) {
      params.onError(
        err instanceof Error ? err.message : "No se pudo abrir el cobro de esta cita",
      );
    } finally {
      setLoadingBookingId(null);
    }
  };

  const close = () => setModalState(null);

  return { modalState, loadingBookingId, openForBooking, close };
}
