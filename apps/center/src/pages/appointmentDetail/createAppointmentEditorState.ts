import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  calculateDesktopTreatmentsTotal,
  getAdminTreatmentsAverageHours,
  resolveAdminEventProcessId,
  type DesktopBookingEvent,
  type DesktopBookingsDayResponse,
  type DesktopClientSummary,
} from "@in-and-out/domain";
import { useNavigate, useParams, useSearchParams } from "@solidjs/router";
import {
  createEffect,
  createMemo,
  createSignal,
  onMount,
  type Accessor,
  type Setter,
} from "solid-js";
import { NEW_EVENT_ID } from "../appointmentUtils";
import { getTodayMadridDateStr } from "../cashDateUtils";
import {
  adjustAppointmentDuration,
  applyAppointmentDuration,
  applyAppointmentRange,
  assignAppointmentClient,
  clearAppointmentClient,
  filterAndSortTreatments,
  readFirstSearchParam,
  resolveInitialAppointmentDate,
  shiftAppointmentToDate,
  type AppointmentSearchParams,
} from "./appointmentDraft";
import {
  bindAppointmentKeyboardShortcuts,
  loadInitialAppointment,
  persistAppointment,
} from "./appointmentPersistence";

interface EditorSignals {
  bookDate: Accessor<string>;
  setBookDate: Setter<string>;
  daySchedule: Accessor<DesktopBookingsDayResponse | null>;
  setDaySchedule: Setter<DesktopBookingsDayResponse | null>;
  loading: Accessor<boolean>;
  setLoading: Setter<boolean>;
  loadError: Accessor<string | null>;
  setLoadError: Setter<string | null>;
  saveError: Accessor<string | null>;
  setSaveError: Setter<string | null>;
  saving: Accessor<boolean>;
  setSaving: Setter<boolean>;
  selection: Accessor<DesktopBookingEvent | null>;
  setSelection: Setter<DesktopBookingEvent | null>;
  sendConfirmationEmail: Accessor<boolean>;
  setSendConfirmationEmail: Setter<boolean>;
  treatmentSearch: Accessor<string>;
  setTreatmentSearch: Setter<string>;
}

interface EditorMutationsParams {
  bookDate: Accessor<string>;
  setBookDate: Setter<string>;
  setSelection: Setter<DesktopBookingEvent | null>;
  worker: Accessor<DesktopBookingsDayResponse["workers"][number] | null>;
  estimatedHours: Accessor<number>;
  loadDayForDate: (dateStr: string) => Promise<void>;
}

interface EditorDerivationsParams {
  bookDate: Accessor<string>;
  selection: Accessor<DesktopBookingEvent | null>;
  setSelection: Setter<DesktopBookingEvent | null>;
  daySchedule: Accessor<DesktopBookingsDayResponse | null>;
  treatmentSearch: Accessor<string>;
  fallbackWorkerId: Accessor<string>;
}

interface EditorActionsParams {
  getDesktopClient: () => DesktopApiClient;
  isNew: Accessor<boolean>;
  signals: EditorSignals;
  canEdit: Accessor<boolean>;
  canSendEmail: Accessor<boolean>;
  navigateToSchedule: () => void;
}

interface MountLoaderParams {
  getDesktopClient: () => DesktopApiClient;
  isNew: Accessor<boolean>;
  workerId: Accessor<string>;
  eventId: Accessor<string>;
  searchParams: AppointmentSearchParams;
  signals: EditorSignals;
}

function createEditorSignals(searchParams: AppointmentSearchParams): EditorSignals {
  const [bookDate, setBookDate] = createSignal(resolveInitialAppointmentDate(searchParams));
  const [daySchedule, setDaySchedule] = createSignal<DesktopBookingsDayResponse | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);
  const [selection, setSelection] = createSignal<DesktopBookingEvent | null>(null);
  const [sendConfirmationEmail, setSendConfirmationEmail] = createSignal(false);
  const [treatmentSearch, setTreatmentSearch] = createSignal(
    readFirstSearchParam(searchParams.q) ?? "",
  );
  return {
    bookDate,
    setBookDate,
    daySchedule,
    setDaySchedule,
    loading,
    setLoading,
    loadError,
    setLoadError,
    saveError,
    setSaveError,
    saving,
    setSaving,
    selection,
    setSelection,
    sendConfirmationEmail,
    setSendConfirmationEmail,
    treatmentSearch,
    setTreatmentSearch,
  };
}

function mountInitialAppointmentLoader(params: MountLoaderParams): void {
  onMount(() => {
    void (async () => {
      params.signals.setLoading(true);
      params.signals.setLoadError(null);
      try {
        const loaded = await loadInitialAppointment({
          desktopClient: params.getDesktopClient(),
          isNew: params.isNew(),
          workerId: params.workerId(),
          eventId: params.eventId(),
          bookDate: params.signals.bookDate(),
          searchParams: params.searchParams,
        });
        params.signals.setBookDate(loaded.dateStr);
        params.signals.setDaySchedule(loaded.daySchedule);
        params.signals.setSelection(loaded.booking);
      } catch (err) {
        params.signals.setLoadError(
          err instanceof Error ? err.message : "No se pudo cargar la cita",
        );
      } finally {
        params.signals.setLoading(false);
      }
    })();
  });
}

function createAppointmentDerivations(params: EditorDerivationsParams) {
  const canEdit = createMemo(() => params.bookDate() >= getTodayMadridDateStr());

  createEffect(() => {
    const booking = params.selection();
    const schedule = params.daySchedule();
    if (!booking || !schedule) return;
    const nextResolved = resolveAdminEventProcessId(
      booking.treatments,
      booking.processId,
      schedule.treatments,
      schedule.processes,
    );
    if (nextResolved !== booking.resolvedProcessId) {
      params.setSelection((prev) => (prev ? { ...prev, resolvedProcessId: nextResolved } : prev));
    }
  });

  const worker = createMemo(() => {
    const schedule = params.daySchedule();
    const workerId = params.selection()?.workerId ?? params.fallbackWorkerId();
    return schedule?.workers.find((entry) => entry.id === workerId) ?? null;
  });

  const estimatedHours = createMemo(() => {
    const booking = params.selection();
    const schedule = params.daySchedule();
    if (!booking || !schedule || booking.treatments.length === 0) return 0;
    return getAdminTreatmentsAverageHours(booking.treatments, schedule.treatments);
  });

  const totalEur = createMemo(() => {
    const booking = params.selection();
    const schedule = params.daySchedule();
    if (!booking || !schedule) return 0;
    return calculateDesktopTreatmentsTotal({
      treatmentIds: booking.treatments,
      treatments: schedule.treatments,
      promotions: schedule.promotions,
      bonusCards: schedule.bonusCards,
    }).real;
  });

  const filteredTreatments = createMemo(() => {
    const schedule = params.daySchedule();
    if (!schedule) return [];
    return filterAndSortTreatments(schedule.treatments, params.treatmentSearch());
  });

  const canSendEmail = createMemo(() => {
    const booking = params.selection();
    const email = booking?.clientEmail || booking?.email || "";
    return Boolean(email.includes("@") && canEdit());
  });

  return { canEdit, worker, estimatedHours, totalEur, filteredTreatments, canSendEmail };
}

function createAppointmentMutations(params: EditorMutationsParams) {
  const updateSelection = (updater: (prev: DesktopBookingEvent) => DesktopBookingEvent) => {
    params.setSelection((prev) => (prev ? updater(prev) : prev));
  };

  return {
    changeDate: (nextDate: string) => {
      params.setBookDate(nextDate);
      updateSelection((prev) => shiftAppointmentToDate(prev, nextDate));
      void params.loadDayForDate(nextDate);
    },
    selectClient: (client: DesktopClientSummary) => {
      updateSelection((prev) => assignAppointmentClient(prev, client));
    },
    clearClient: () => {
      updateSelection(clearAppointmentClient);
    },
    toggleBlocked: (checked: boolean) => {
      updateSelection((prev) => ({
        ...prev,
        blockedWith: checked ? (params.worker()?.id ?? prev.workerId) : "",
      }));
    },
    adjustDuration: (deltaHours: number) => {
      updateSelection((prev) => adjustAppointmentDuration(prev, deltaHours));
    },
    applyEstimatedDuration: () => {
      updateSelection((prev) => applyAppointmentDuration(prev, params.estimatedHours()));
    },
    addTreatment: (treatmentId: string) => {
      updateSelection((prev) => ({ ...prev, treatments: [...prev.treatments, treatmentId] }));
    },
    removeTreatmentAt: (index: number) => {
      updateSelection((prev) => {
        const nextTreatments = [...prev.treatments];
        nextTreatments.splice(index, 1);
        return { ...prev, treatments: nextTreatments };
      });
    },
    updateClientNotes: (label: string) => {
      updateSelection((prev) => ({ ...prev, label }));
    },
    updateInternalNotes: (summary: string) => {
      updateSelection((prev) => ({ ...prev, summary }));
    },
    selectRange: (startHour: number, endHour: number) => {
      updateSelection((prev) =>
        applyAppointmentRange({
          booking: prev,
          dateStr: params.bookDate(),
          startHour,
          endHour,
        }),
      );
    },
  };
}

function createAppointmentPersistenceActions(params: EditorActionsParams) {
  const saveBooking = async () => {
    const booking = params.signals.selection();
    if (!booking || params.signals.saving() || !params.canEdit()) return;
    params.signals.setSaveError(null);
    params.signals.setSaving(true);
    try {
      await persistAppointment({
        desktopClient: params.getDesktopClient(),
        isNew: params.isNew(),
        booking,
        sendConfirmationEmail: params.canSendEmail() && params.signals.sendConfirmationEmail(),
      });
      params.navigateToSchedule();
    } catch {
      params.signals.setSaveError("Parece que ya hay una cita en esas horas");
    } finally {
      params.signals.setSaving(false);
    }
  };

  const cancelBooking = () => {
    if (params.signals.saving()) return;
    params.navigateToSchedule();
  };

  return { saveBooking, cancelBooking };
}

export function createAppointmentEditorState(getDesktopClient: () => DesktopApiClient) {
  const params = useParams<{ workerId: string; eventId: string }>();
  const [searchParams] = useSearchParams<Record<string, string>>();
  const navigate = useNavigate();
  const isNew = () => params.eventId === NEW_EVENT_ID;
  const signals = createEditorSignals(searchParams);

  const loadDayForDate = async (dateStr: string) => {
    try {
      signals.setDaySchedule(await getDesktopClient().bookings.day.query({ date: dateStr }));
    } catch (err) {
      signals.setLoadError(
        err instanceof Error ? err.message : "No se pudieron cargar los datos del día",
      );
    }
  };

  mountInitialAppointmentLoader({
    getDesktopClient,
    isNew,
    workerId: () => params.workerId,
    eventId: () => params.eventId,
    searchParams,
    signals,
  });

  const derivations = createAppointmentDerivations({
    bookDate: signals.bookDate,
    selection: signals.selection,
    setSelection: signals.setSelection,
    daySchedule: signals.daySchedule,
    treatmentSearch: signals.treatmentSearch,
    fallbackWorkerId: () => params.workerId,
  });

  const mutations = createAppointmentMutations({
    bookDate: signals.bookDate,
    setBookDate: signals.setBookDate,
    setSelection: signals.setSelection,
    worker: derivations.worker,
    estimatedHours: derivations.estimatedHours,
    loadDayForDate,
  });

  const actions = createAppointmentPersistenceActions({
    getDesktopClient,
    isNew,
    signals,
    canEdit: derivations.canEdit,
    canSendEmail: derivations.canSendEmail,
    navigateToSchedule: () => navigate(`/citas?date=${encodeURIComponent(signals.bookDate())}`),
  });

  bindAppointmentKeyboardShortcuts({
    canSubmitOnEnter: () =>
      Boolean(
        !signals.loading() && signals.selection() && derivations.canEdit() && !signals.saving(),
      ),
    onCancel: actions.cancelBooking,
    onSave: () => void actions.saveBooking(),
  });

  return { isNew, ...signals, ...derivations, ...mutations, ...actions };
}
