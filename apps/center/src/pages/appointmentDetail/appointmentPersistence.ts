import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopBookingEvent, DesktopBookingsDayResponse } from "@in-and-out/domain";
import { onCleanup, onMount } from "solid-js";
import { getMadridDateTimeParts } from "../cashDateUtils";
import {
  buildNewAppointmentDraft,
  isEnterTargetAllowed,
  isShortcutSuppressed,
  type AppointmentSearchParams,
} from "./appointmentDraft";

export interface LoadInitialAppointmentParams {
  desktopClient: DesktopApiClient;
  isNew: boolean;
  workerId: string;
  eventId: string;
  bookDate: string;
  searchParams: AppointmentSearchParams;
}

export interface PersistAppointmentParams {
  desktopClient: DesktopApiClient;
  isNew: boolean;
  booking: DesktopBookingEvent;
  sendConfirmationEmail: boolean;
}

export interface ShortcutBindingsParams {
  canSubmitOnEnter: () => boolean;
  onCancel: () => void;
  onSave: () => void;
}

export async function loadInitialAppointment(params: LoadInitialAppointmentParams): Promise<{
  dateStr: string;
  daySchedule: DesktopBookingsDayResponse;
  booking: DesktopBookingEvent;
}> {
  if (params.isNew) {
    const daySchedule = await params.desktopClient.bookings.day.query({ date: params.bookDate });
    const booking = buildNewAppointmentDraft({
      dateStr: params.bookDate,
      workerId: params.workerId,
      searchParams: params.searchParams,
    });
    return { dateStr: params.bookDate, daySchedule, booking };
  }

  const existing = await params.desktopClient.bookings.byId.query({ id: params.eventId });
  const existingDate = getMadridDateTimeParts(existing.start).dateStr;
  const daySchedule = await params.desktopClient.bookings.day.query({ date: existingDate });
  return { dateStr: existingDate, daySchedule, booking: existing };
}

export async function persistAppointment(params: PersistAppointmentParams): Promise<void> {
  const { booking } = params;
  const sharedPayload = {
    workerId: booking.workerId,
    start: booking.start,
    end: booking.end,
    summary: booking.summary,
    label: booking.label,
    processId: booking.processId,
    clientId: booking.clientId,
    email: booking.email || booking.clientEmail,
    treatments: booking.treatments,
    blockedWith: booking.blockedWith,
    skipCheckAvailability: false,
  };

  if (params.isNew) {
    await params.desktopClient.bookings.create.mutate({
      ...sharedPayload,
      sendConfirmationEmail: params.sendConfirmationEmail,
    });
    return;
  }

  await params.desktopClient.bookings.update.mutate({
    id: booking.id,
    ...sharedPayload,
  });
}

export function bindAppointmentKeyboardShortcuts(params: ShortcutBindingsParams): void {
  onMount(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isShortcutSuppressed(event)) return;

      if (event.key === "Escape") {
        event.preventDefault();
        params.onCancel();
        return;
      }

      if (event.key !== "Enter") return;
      if (!isEnterTargetAllowed(event.target as HTMLElement | null, event.shiftKey)) return;
      if (!params.canSubmitOnEnter()) return;

      event.preventDefault();
      params.onSave();
    };

    window.addEventListener("keydown", handleKeyDown);
    onCleanup(() => window.removeEventListener("keydown", handleKeyDown));
  });
}
