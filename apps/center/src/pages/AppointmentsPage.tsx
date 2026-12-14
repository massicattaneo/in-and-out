import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  adminMadridHourToUtcMs,
  calculateDesktopTreatmentsTotal,
  type DesktopBookingDayShift,
  type DesktopBookingEvent,
  type DesktopBookingProcess,
  type DesktopBookingsDayResponse,
  type DesktopBookingWorker,
  type DesktopClientSummary,
  type LegacyCenterId,
} from "@in-and-out/domain";
import { useNavigate, useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { BookingsGrid } from "./BookingsGrid";
import { CashEntryModal } from "./CashEntryModal";
import { formatClientPhone } from "./ClientSearchRail";
import { DesktopModal } from "./DesktopModal";
import { MiniCalendar } from "./MiniCalendar";
import { getMadridDateTimeParts, getTodayMadridDateStr, isValidDateStr } from "./cashDateUtils";
import {
  addDaysToDateStr,
  EXCEPTION_HOUR_SLOTS,
  formatDurationSpanish,
  getNextWorkingDateStr,
  getPrevWorkingDateStr,
  NEW_EVENT_ID,
  sortBookingWorkers,
} from "./appointmentUtils";

const VISIBLE_CENTERS_STORAGE_KEY = "in-and-out-desktop.visible-centers";
/** How often the appointments grid checks whether another center changed the selected day. */
const REVISION_POLL_MS = 5_000;

function readStoredVisibleCenters(): string[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(VISIBLE_CENTERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeStoredVisibleCenters(centers: readonly string[]) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(VISIBLE_CENTERS_STORAGE_KEY, JSON.stringify(centers));
  } catch {
    // Ignore storage failures in restricted webviews.
  }
}

export interface AppointmentsPageProps {
  desktopClient: DesktopApiClient;
  isWorker: boolean;
}

export function AppointmentsPage(props: AppointmentsPageProps) {
  const [searchParams, setSearchParams] = useSearchParams<{ date?: string }>();
  const navigate = useNavigate();

  const selectedDate = createMemo(() => {
    const raw = Array.isArray(searchParams.date) ? searchParams.date[0] : searchParams.date;
    return isValidDateStr(raw) ? raw : getTodayMadridDateStr();
  });

  const [dayData, setDayData] = createSignal<DesktopBookingsDayResponse | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [notice, setNotice] = createSignal<string | null>(null);
  const [nowMs, setNowMs] = createSignal(Date.now());

  const [visibleCenters, setVisibleCenters] = createSignal<string[]>(readStoredVisibleCenters());
  const [dragProcess, setDragProcess] = createSignal<DesktopBookingProcess | null>(null);
  const [draggingEvent, setDraggingEvent] = createSignal<DesktopBookingEvent | null>(null);
  const [trashHover, setTrashHover] = createSignal(false);
  const [mobileWorkerIdx, setMobileWorkerIdx] = createSignal(0);
  const [isNarrow, setIsNarrow] = createSignal(
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 767px)").matches
      : false,
  );

  // Modals & Popovers
  const [menuEvent, setMenuEvent] = createSignal<DesktopBookingEvent | null>(null);
  const [noteModal, setNoteModal] = createSignal<{
    worker: DesktopBookingWorker;
    existing: DesktopBookingEvent | null;
  } | null>(null);
  const [noteText, setNoteText] = createSignal("");
  const [noteBusy, setNoteBusy] = createSignal(false);

  const [exceptionModal, setExceptionModal] = createSignal<{
    worker: DesktopBookingWorker;
    centerIndex: number;
    from: number;
    to: number;
  } | null>(null);
  const [exceptionBusy, setExceptionBusy] = createSignal(false);
  const [exceptionError, setExceptionError] = createSignal<string | null>(null);

  const [holidayModalWorker, setHolidayModalWorker] = createSignal<DesktopBookingWorker | null>(
    null,
  );
  const [holidayFrom, setHolidayFrom] = createSignal("");
  const [holidayTo, setHolidayTo] = createSignal("");
  const [holidayBusy, setHolidayBusy] = createSignal(false);

  const [deleteTarget, setDeleteTarget] = createSignal<DesktopBookingEvent | null>(null);
  const [deleteMotivation, setDeleteMotivation] = createSignal("");
  const [deleteBusy, setDeleteBusy] = createSignal(false);

  const [cashModalState, setCashModalState] = createSignal<{
    open: boolean;
    client: DesktopClientSummary | null;
    amount: number;
    description: string;
    cart: string[];
    centerId: LegacyCenterId;
  } | null>(null);

  let dayRequestSeq = 0;
  /** Revision of the day currently rendered; compared against `bookings.dayRevision` polls. */
  let loadedRevision: { date: string; revision: string } | null = null;

  const fetchDayRevision = async (dateStr: string): Promise<string | null> => {
    try {
      const res = await props.desktopClient.bookings.dayRevision.query({ date: dateStr });
      return res.revision;
    } catch {
      return null;
    }
  };

  /**
   * Loads a day. `silent` refreshes in place (no spinner, no error banner) so background
   * updates never unmount the grid or reset scroll. The revision is fetched before the
   * day so any change racing with the load is picked up by the next poll.
   */
  const loadDay = async (
    dateStr: string,
    options: { silent?: boolean; revision?: string } = {},
  ) => {
    const seq = ++dayRequestSeq;
    if (!options.silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const revision = options.revision ?? (await fetchDayRevision(dateStr));
      if (seq !== dayRequestSeq) return;
      const res = await props.desktopClient.bookings.day.query({ date: dateStr });
      if (seq !== dayRequestSeq) return;
      setDayData(res);
      if (options.silent) setError(null);
      loadedRevision = revision === null ? null : { date: dateStr, revision };
      if (!props.isWorker && visibleCenters().length === 0 && res.allowedCenterIds.length > 0) {
        setVisibleCenters(res.allowedCenterIds);
        writeStoredVisibleCenters(res.allowedCenterIds);
      }
    } catch (err) {
      if (seq !== dayRequestSeq || options.silent) return;
      setError(err instanceof Error ? err.message : "No se pudieron cargar las citas del día");
    } finally {
      if (seq === dayRequestSeq && !options.silent) {
        setLoading(false);
      }
    }
  };

  createEffect(() => {
    void loadDay(selectedDate());
  });

  const selectDateInUrl = (nextDate: string) => {
    setMenuEvent(null);
    setSearchParams({ date: nextDate }, { replace: true });
  };

  const anyModalOpen = () =>
    Boolean(
      menuEvent() ||
      noteModal() ||
      exceptionModal() ||
      holidayModalWorker() ||
      deleteTarget() ||
      cashModalState()?.open,
    );

  let revisionCheckInFlight = false;

  /**
   * Polls the day revision and silently reloads when another center (or the web) changed
   * it. Skipped while hidden, loading, dragging or with a modal open; the pending change
   * is picked up on the next tick once the user is done.
   */
  const checkForRemoteChanges = async () => {
    if (revisionCheckInFlight) return;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    if (loading() || !dayData() || anyModalOpen() || dragProcess() || draggingEvent()) return;

    const dateStr = selectedDate();
    revisionCheckInFlight = true;
    try {
      const revision = await fetchDayRevision(dateStr);
      if (revision === null || dateStr !== selectedDate()) return;
      if (loadedRevision?.date === dateStr && loadedRevision.revision === revision) return;
      if (anyModalOpen() || dragProcess() || draggingEvent()) return;
      await loadDay(dateStr, { silent: true, revision });
    } finally {
      revisionCheckInFlight = false;
    }
  };

  onMount(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    const revisionTimer = setInterval(() => void checkForRemoteChanges(), REVISION_POLL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void checkForRemoteChanges();
    };
    const onWindowFocus = () => void checkForRemoteChanges();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onWindowFocus);
    const mq =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(max-width: 767px)")
        : null;
    const onMqChange = (e: MediaQueryListEvent) => setIsNarrow(e.matches);
    mq?.addEventListener("change", onMqChange);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (anyModalOpen()) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        selectDateInUrl(getNextWorkingDateStr(selectedDate()));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        selectDateInUrl(getPrevWorkingDateStr(selectedDate()));
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        selectDateInUrl(addDaysToDateStr(selectedDate(), 7));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        selectDateInUrl(addDaysToDateStr(selectedDate(), -7));
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    onCleanup(() => {
      clearInterval(timer);
      clearInterval(revisionTimer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onWindowFocus);
      mq?.removeEventListener("change", onMqChange);
      document.removeEventListener("keydown", handleKeyDown);
    });
  });

  const toggleCenter = (centerId: string) => {
    const current = visibleCenters();
    const next = current.includes(centerId)
      ? current.filter((id) => id !== centerId)
      : [...current, centerId];
    setVisibleCenters(next);
    writeStoredVisibleCenters(next);
  };

  const visibleWorkers = createMemo(() => {
    const data = dayData();
    if (!data) return [];
    const filtered = data.workers.filter((worker) => {
      if (props.isWorker) {
        return data.restrictedWorkerId ? worker.id === data.restrictedWorkerId : false;
      }
      const shift = data.dayShifts.find((s) => s.workerIndex === worker.index);
      if (!shift) return false;
      const center = data.centers.find((c) => c.index === shift.centerIndex);
      return center ? visibleCenters().includes(center.id) : false;
    });
    return sortBookingWorkers(filtered, data.dayShifts, data.centers);
  });

  createEffect(() => {
    const count = visibleWorkers().length;
    if (count > 0 && mobileWorkerIdx() >= count) {
      setMobileWorkerIdx(0);
    }
  });

  const buildEditorUrl = (params: {
    workerId: string;
    eventId: string;
    startMs: number;
    endMs: number;
    duration: number;
    processId?: number;
    summary?: string;
    treatmentQuery?: string;
  }) => {
    const sp = new URLSearchParams();
    sp.set("date", selectedDate());
    sp.set("start", String(params.startMs));
    sp.set("end", String(params.endMs));
    sp.set("duration", String(params.duration));
    if (params.processId !== undefined) sp.set("processId", String(params.processId));
    if (params.summary) sp.set("summary", params.summary);
    if (params.treatmentQuery) sp.set("q", params.treatmentQuery);
    return `/citas/${encodeURIComponent(params.workerId)}/${encodeURIComponent(params.eventId)}?${sp.toString()}`;
  };

  const handleSelectRange = (workerId: string, startHour: number, endHour: number) => {
    const startMs = adminMadridHourToUtcMs(selectedDate(), startHour);
    const endMs = adminMadridHourToUtcMs(selectedDate(), endHour);
    const duration = Math.max(0.25, endHour - startHour);
    navigate(
      buildEditorUrl({
        workerId,
        eventId: NEW_EVENT_ID,
        startMs,
        endMs,
        duration,
        processId: 98,
      }),
    );
  };

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      if (notice() === msg) setNotice(null);
    }, 4500);
  };

  const handleDropProcess = async (
    worker: DesktopBookingWorker,
    decimalHour: number,
    proc: DesktopBookingProcess,
  ) => {
    const data = dayData();
    if (!data) return;
    const dateStr = selectedDate();

    if (proc.processId === 99) {
      const shift = data.dayShifts.find((s) => s.workerIndex === worker.index);
      const from = shift && shift.to > shift.from ? shift.from : 9.5;
      const to = shift && shift.to > shift.from ? shift.to : 20;
      try {
        await props.desktopClient.bookings.create.mutate({
          workerId: worker.id,
          start: adminMadridHourToUtcMs(dateStr, from),
          end: adminMadridHourToUtcMs(dateStr, to),
          summary: proc.summary,
          label: "",
          processId: proc.processId,
          clientId: "",
          email: "",
          treatments: [],
          blockedWith: "",
          sendConfirmationEmail: false,
          skipCheckAvailability: false,
        });
        await loadDay(dateStr);
      } catch {
        showTempNotice("Parece que ya hay una cita en esas horas");
      }
      return;
    }

    if (proc.processId === 100) {
      setHolidayModalWorker(worker);
      setHolidayFrom(dateStr);
      setHolidayTo(dateStr);
      return;
    }

    if (proc.processId === 101) {
      let hadConflict = false;
      for (const targetWorker of data.workers) {
        const shift = data.dayShifts.find((s) => s.workerIndex === targetWorker.index);
        if (!shift || shift.to <= shift.from) continue;
        try {
          await props.desktopClient.bookings.create.mutate({
            workerId: targetWorker.id,
            start: adminMadridHourToUtcMs(dateStr, shift.from),
            end: adminMadridHourToUtcMs(dateStr, shift.to),
            summary: proc.summary,
            label: "",
            processId: proc.processId,
            clientId: "",
            email: "",
            treatments: [],
            blockedWith: "",
            sendConfirmationEmail: false,
            skipCheckAvailability: false,
          });
        } catch {
          hadConflict = true;
        }
      }
      if (hadConflict) showTempNotice("Parece que ya hay una cita en esas horas");
      await loadDay(dateStr);
      return;
    }

    if (proc.processId === 102) {
      if (!worker.breakTimeDuration || worker.breakTimeDuration <= 0) return;
      const startMs = adminMadridHourToUtcMs(dateStr, decimalHour);
      const endMs = adminMadridHourToUtcMs(dateStr, decimalHour + worker.breakTimeDuration);
      try {
        await props.desktopClient.bookings.create.mutate({
          workerId: worker.id,
          start: startMs,
          end: endMs,
          summary: proc.summary,
          label: "",
          processId: proc.processId,
          clientId: "",
          email: "",
          treatments: [],
          blockedWith: "",
          sendConfirmationEmail: false,
          skipCheckAvailability: false,
        });
        await loadDay(dateStr);
      } catch {
        showTempNotice("Parece que ya hay una cita en esas horas");
      }
      return;
    }

    const dur = proc.duration > 0 ? proc.duration : 0.5;
    const startMs = adminMadridHourToUtcMs(dateStr, decimalHour);
    const endMs = adminMadridHourToUtcMs(dateStr, decimalHour + dur);
    navigate(
      buildEditorUrl({
        workerId: worker.id,
        eventId: NEW_EVENT_ID,
        startMs,
        endMs,
        duration: dur,
        processId: proc.processId,
        summary: proc.summary,
        treatmentQuery: proc.processId < 90 ? proc.summary.toLowerCase() : undefined,
      }),
    );
  };

  const handleDropEvent = async (
    targetWorker: DesktopBookingWorker,
    decimalHour: number,
    ev: DesktopBookingEvent,
  ) => {
    const startMs = adminMadridHourToUtcMs(selectedDate(), decimalHour);
    const endMs = startMs + Math.round(ev.duration * 60 * 60 * 1000);
    try {
      await props.desktopClient.bookings.update.mutate({
        id: ev.id,
        workerId: targetWorker.id,
        start: startMs,
        end: endMs,
        summary: ev.summary,
        label: ev.label,
        processId: ev.processId,
        clientId: ev.clientId,
        email: ev.email,
        treatments: ev.treatments,
        blockedWith: ev.blockedWith,
        skipCheckAvailability: false,
      });
      await loadDay(selectedDate());
    } catch {
      showTempNotice("Parece que ya hay una cita en esas horas");
    }
  };

  const handleOpenNote = (worker: DesktopBookingWorker, existing: DesktopBookingEvent | null) => {
    setNoteModal({ worker, existing });
    setNoteText(existing?.summary ?? "");
  };

  const handleSaveNote = async (event: SubmitEvent) => {
    event.preventDefault();
    const state = noteModal();
    if (!state || noteBusy()) return;
    const trimmed = noteText().trim();
    setNoteBusy(true);
    try {
      if (state.existing) {
        if (!trimmed) {
          await props.desktopClient.bookings.delete.mutate({
            id: state.existing.id,
            motivation: "Cambios de nota",
          });
        } else {
          await props.desktopClient.bookings.update.mutate({
            id: state.existing.id,
            workerId: state.worker.id,
            start: state.existing.start,
            end: state.existing.end,
            summary: trimmed,
            label: state.existing.label,
            processId: 96,
            clientId: "",
            email: "",
            treatments: [],
            blockedWith: "",
            skipCheckAvailability: true,
          });
        }
      } else if (trimmed) {
        await props.desktopClient.bookings.create.mutate({
          workerId: state.worker.id,
          start: adminMadridHourToUtcMs(selectedDate(), 20.5),
          end: adminMadridHourToUtcMs(selectedDate(), 21.5),
          summary: trimmed,
          label: "",
          processId: 96,
          clientId: "",
          email: "",
          treatments: [],
          blockedWith: "",
          sendConfirmationEmail: false,
          skipCheckAvailability: true,
        });
      }
      setNoteModal(null);
      await loadDay(selectedDate());
    } catch (err) {
      showTempNotice(err instanceof Error ? err.message : "No se pudo guardar la nota");
    } finally {
      setNoteBusy(false);
    }
  };

  const handleOpenException = (
    worker: DesktopBookingWorker,
    shift: DesktopBookingDayShift | undefined,
  ) => {
    const data = dayData();
    if (!data || !data.calendarId) return;
    setExceptionError(null);
    setExceptionModal({
      worker,
      centerIndex: shift?.centerIndex ?? data.centers[0]?.index ?? 0,
      from: shift?.from ?? 9.5,
      to: shift?.to ?? 20,
    });
  };

  const handleSaveException = async (event: SubmitEvent) => {
    event.preventDefault();
    const state = exceptionModal();
    const calId = dayData()?.calendarId;
    if (!state || !calId || exceptionBusy()) return;
    if (state.to < state.from) {
      setExceptionError("La hora HASTA debe ser mayor o igual que DESDE.");
      return;
    }
    setExceptionBusy(true);
    setExceptionError(null);
    try {
      await props.desktopClient.bookings.upsertException.mutate({
        calendarId: calId,
        date: selectedDate(),
        workerIndex: state.worker.index,
        centerIndex: state.centerIndex,
        from: state.from,
        to: state.to,
      });
      setExceptionModal(null);
      await loadDay(selectedDate());
    } catch (err) {
      setExceptionError(err instanceof Error ? err.message : "No se pudo guardar el horario.");
    } finally {
      setExceptionBusy(false);
    }
  };

  const handleSaveHolidays = async (event: SubmitEvent) => {
    event.preventDefault();
    const worker = holidayModalWorker();
    const data = dayData();
    if (!worker || !data || holidayBusy()) return;
    if (!holidayFrom() || !holidayTo() || holidayTo() < holidayFrom()) return;

    setHolidayBusy(true);
    let hadConflict = false;
    try {
      let cursor = holidayFrom();
      let safety = 0;
      while (cursor <= holidayTo() && safety < 90) {
        safety += 1;
        let from = 9.5;
        let to = 20;
        try {
          const dayInfo =
            cursor === selectedDate()
              ? data
              : await props.desktopClient.bookings.day.query({ date: cursor });
          const shift = dayInfo.dayShifts.find((s) => s.workerIndex === worker.index);
          if (shift && shift.to > shift.from) {
            from = shift.from;
            to = shift.to;
          }
          await props.desktopClient.bookings.create.mutate({
            workerId: worker.id,
            start: adminMadridHourToUtcMs(cursor, from),
            end: adminMadridHourToUtcMs(cursor, to),
            summary: "Vacaciones",
            label: "",
            processId: 100,
            clientId: "",
            email: "",
            treatments: [],
            blockedWith: "",
            sendConfirmationEmail: false,
            skipCheckAvailability: false,
          });
        } catch {
          hadConflict = true;
        }
        cursor = addDaysToDateStr(cursor, 1);
      }
      setHolidayModalWorker(null);
      if (hadConflict) showTempNotice("Parece que ya hay una cita en esas horas");
      await loadDay(selectedDate());
    } finally {
      setHolidayBusy(false);
    }
  };

  let deleteDetailsInputRef: HTMLInputElement | undefined;

  const handleConfirmDelete = async (event?: SubmitEvent) => {
    event?.preventDefault();
    const target = deleteTarget();
    const motivation = deleteMotivation().trim();
    if (!target || deleteBusy()) return;
    setDeleteBusy(true);
    try {
      await props.desktopClient.bookings.delete.mutate({
        id: target.id,
        motivation,
      });
      setDeleteTarget(null);
      setDeleteMotivation("");
      await loadDay(selectedDate());
    } catch (err) {
      showTempNotice(err instanceof Error ? err.message : "No se pudo eliminar la cita");
    } finally {
      setDeleteBusy(false);
    }
  };

  createEffect(() => {
    if (!deleteTarget()) return;

    queueMicrotask(() => {
      deleteDetailsInputRef?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Escape" && !deleteBusy()) {
        event.preventDefault();
        setDeleteTarget(null);
        return;
      }
      if (event.key === "Enter" && !deleteBusy()) {
        const targetEl = event.target as HTMLElement | null;
        if (targetEl && (targetEl.tagName === "BUTTON" || targetEl.tagName === "A")) return;
        event.preventDefault();
        void handleConfirmDelete();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    onCleanup(() => window.removeEventListener("keydown", handleKeyDown));
  });

  const openPayBookingModal = (ev: DesktopBookingEvent) => {
    const data = dayData();
    if (!data) return;
    const trtTitles = ev.treatments
      .map((id) => data.treatments.find((t) => t.id === id)?.title ?? "")
      .filter(Boolean)
      .join(", ");
    const total = calculateDesktopTreatmentsTotal({
      treatmentIds: ev.treatments,
      treatments: data.treatments,
      promotions: data.promotions,
      bonusCards: data.bonusCards,
    }).real;

    const worker = data.workers.find((w) => w.id === ev.workerId);
    const shift = worker ? data.dayShifts.find((s) => s.workerIndex === worker.index) : undefined;
    const center = shift ? data.centers.find((c) => c.index === shift.centerIndex) : undefined;
    const defaultCenterId = (center?.id ??
      data.editableCenters[0]?.id ??
      "salitre") as LegacyCenterId;

    const clientSummary: DesktopClientSummary | null = ev.clientId
      ? {
          id: ev.clientId,
          name: ev.clientName,
          surname: ev.clientSurname,
          tel: ev.clientTel,
          email: ev.clientEmail || ev.email,
          user: defaultCenterId,
        }
      : null;

    setCashModalState({
      open: true,
      client: clientSummary,
      amount: total,
      description: trtTitles,
      cart: [...ev.treatments],
      centerId: defaultCenterId,
    });
  };

  const menuWorker = createMemo(() => {
    const ev = menuEvent();
    const data = dayData();
    if (!ev || !data) return null;
    return data.workers.find((w) => w.id === ev.workerId) ?? null;
  });

  const activeMobileWorkerList = createMemo(() => {
    const list = visibleWorkers();
    const item = list[mobileWorkerIdx()];
    return item ? [item] : [];
  });

  return (
    <div class="flex h-full min-h-0 flex-col md:flex-row">
      {/* Left Sidebar: MiniCalendar + Center Checkboxes + Processes / Trash */}
      <aside
        aria-label="Controles de citas"
        class="flex shrink-0 flex-col border-b border-white/10 bg-[#111111] text-white md:h-full md:w-[276px] md:border-r md:border-b-0"
      >
        <MiniCalendar selectedDate={selectedDate()} onSelectDate={selectDateInUrl} />

        <Show when={!props.isWorker && dayData()}>
          {(data) => (
            <>
              {/* Center visibility checkboxes */}
              <div class="border-b border-white/10 px-3 py-2.5">
                <div class="mb-1.5 text-[10px] font-semibold tracking-wider text-stone-400 uppercase">
                  Centros
                </div>
                <div class="flex flex-wrap gap-x-3 gap-y-1.5 md:flex-col">
                  <For each={data().centers}>
                    {(center) => {
                      const checked = () => visibleCenters().includes(center.id);
                      return (
                        <label class="flex cursor-pointer items-center gap-2 text-xs text-stone-200 select-none">
                          <input
                            type="checkbox"
                            checked={checked()}
                            onChange={() => toggleCenter(center.id)}
                            class="h-3.5 w-3.5 cursor-pointer rounded accent-[#56ab29]"
                          />
                          <span
                            class="inline-block h-2.5 w-2.5 rounded-full border border-white/30"
                            style={{ "background-color": center.color }}
                          />
                          <span>{center.label}</span>
                        </label>
                      );
                    }}
                  </For>
                </div>
              </div>

              {/* Processes palette or EventTrash drop zone */}
              <div class="desktop-dark-scroll hidden min-h-0 flex-1 overflow-y-auto p-2.5 md:block">
                <Show
                  when={draggingEvent()}
                  fallback={
                    <div aria-label="Procesos" class="flex flex-wrap gap-1.5">
                      <For each={data().processes}>
                        {(proc) => (
                          <span
                            draggable={true}
                            onDragStart={(e) => {
                              e.dataTransfer?.setData("text/plain", String(proc.processId));
                              setDragProcess(proc);
                            }}
                            onDragEnd={() => {
                              setDragProcess(null);
                            }}
                            title={proc.summary}
                            class={`inline-flex cursor-grab items-center rounded-full px-2.5 py-1 text-[11px] font-medium shadow-xs active:cursor-grabbing process-color-${proc.processId}`}
                          >
                            {proc.summary}
                          </span>
                        )}
                      </For>
                    </div>
                  }
                >
                  <div
                    data-testid="citas-event-trash"
                    onDragOver={(e) => {
                      e.preventDefault();
                      setTrashHover(true);
                    }}
                    onDragLeave={() => setTrashHover(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      const ev = draggingEvent();
                      setTrashHover(false);
                      setDraggingEvent(null);
                      if (ev) {
                        setDeleteMotivation("");
                        setDeleteTarget(ev);
                      }
                    }}
                    class={`flex h-44 flex-col items-center justify-center rounded-xl border-2 border-dashed p-4 text-center transition ${
                      trashHover()
                        ? "border-rose-400 bg-rose-500/20 text-rose-200"
                        : "border-stone-500 bg-white/[0.04] text-stone-300"
                    }`}
                  >
                    <svg viewBox="0 0 24 24" class="h-8 w-8" fill="currentColor" aria-hidden="true">
                      <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" />
                    </svg>
                    <span class="mt-2 text-xs font-medium">Suelta aquí para eliminar la cita</span>
                  </div>
                </Show>
              </div>
            </>
          )}
        </Show>
      </aside>

      {/* Main Calendar Area */}
      <section aria-label="Calendario de citas" class="flex min-h-0 min-w-0 flex-1 flex-col p-2.5">
        <Show when={error()}>
          {(err) => (
            <div class="mb-2 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <span>{err()}</span>
              <button
                type="button"
                onClick={() => void loadDay(selectedDate())}
                class="shrink-0 cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
              >
                Reintentar
              </button>
            </div>
          )}
        </Show>

        <Show when={notice()}>
          {(msg) => (
            <div
              role="status"
              class="mb-2 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              <span>{msg()}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                class="cursor-pointer text-rose-700 hover:text-rose-950"
              >
                ✕
              </button>
            </div>
          )}
        </Show>

        <Show
          when={!loading() && dayData()}
          fallback={
            <div class="flex flex-1 items-center justify-center rounded-xl border border-stone-200/80 bg-white text-sm text-stone-500">
              Cargando citas...
            </div>
          }
        >
          {(data) => (
            <>
              {/* Mobile worker switcher (< md) */}
              <Show when={isNarrow() && visibleWorkers().length > 1}>
                <div class="mb-2 flex items-center justify-between rounded-lg border border-stone-200 bg-white px-2.5 py-1.5">
                  <button
                    type="button"
                    aria-label="Trabajadora anterior"
                    onClick={() =>
                      setMobileWorkerIdx(
                        (i) => (i - 1 + visibleWorkers().length) % visibleWorkers().length,
                      )
                    }
                    class="cursor-pointer rounded px-2 py-0.5 text-sm font-bold text-stone-700 hover:bg-stone-100"
                  >
                    ‹
                  </button>
                  <span class="text-xs font-semibold text-stone-900">
                    {visibleWorkers()[mobileWorkerIdx()]?.label ?? ""}
                  </span>
                  <button
                    type="button"
                    aria-label="Siguiente trabajadora"
                    onClick={() => setMobileWorkerIdx((i) => (i + 1) % visibleWorkers().length)}
                    class="cursor-pointer rounded px-2 py-0.5 text-sm font-bold text-stone-700 hover:bg-stone-100"
                  >
                    ›
                  </button>
                </div>
              </Show>

              <div class="flex min-h-0 flex-1">
                <BookingsGrid
                  dayData={data()}
                  workers={isNarrow() ? activeMobileWorkerList() : visibleWorkers()}
                  dateStr={selectedDate()}
                  isWorker={props.isWorker}
                  nowMs={nowMs()}
                  dragProcess={dragProcess()}
                  draggingEvent={draggingEvent()}
                  onDragEventStart={(ev) => setDraggingEvent(ev)}
                  onDragEndAll={() => {
                    setDragProcess(null);
                    setDraggingEvent(null);
                  }}
                  onSelectRange={handleSelectRange}
                  onDropProcess={(worker, hour, proc) => void handleDropProcess(worker, hour, proc)}
                  onDropEvent={(worker, hour, ev) => void handleDropEvent(worker, hour, ev)}
                  onEventClick={(ev) => setMenuEvent(ev)}
                  onNoteClick={handleOpenNote}
                  onExceptionClick={handleOpenException}
                />
              </div>
            </>
          )}
        </Show>
      </section>

      {/* Event Context Menu Modal */}
      <DesktopModal
        open={Boolean(menuEvent())}
        titleId="citas-event-menu-title"
        title="Detalle de cita"
        subtitle={
          menuEvent()
            ? `${getMadridDateTimeParts(menuEvent()!.start).timeStr} - ${getMadridDateTimeParts(menuEvent()!.end).timeStr} · ${formatDurationSpanish(menuEvent()!.duration)}`
            : undefined
        }
        maxWidthClass="max-w-sm"
        onClose={() => setMenuEvent(null)}
      >
        <Show when={menuEvent()}>
          {(ev) => (
            <div class="space-y-3 p-4 text-xs text-stone-800">
              <Show when={ev().blockedWith}>
                <div class="font-semibold text-rose-700">
                  Bloqueada con {menuWorker()?.label ?? ev().workerId}
                </div>
              </Show>

              <Show when={ev().clientName || ev().clientTel}>
                <div class="rounded-lg bg-stone-100 p-2.5">
                  <div class="font-semibold text-stone-900">
                    CLIENTE: {[ev().clientName, ev().clientSurname].filter(Boolean).join(" ")}
                  </div>
                  <Show when={ev().clientTel}>
                    <div class="mt-0.5 text-stone-600 tabular-nums">
                      TEL: {formatClientPhone(ev().clientTel)}
                    </div>
                  </Show>
                </div>
              </Show>

              <Show when={ev().reminderSent !== "none"}>
                <div class="flex items-center gap-1.5 font-medium text-[#36671b]">
                  <span>✓</span>
                  <span>Correo de recordatorio enviado</span>
                </div>
              </Show>

              <Show when={ev().treatments.length > 0}>
                <div class="space-y-0.5 border-t border-stone-200 pt-2">
                  <For each={ev().treatments}>
                    {(tid) => {
                      const title = dayData()?.treatments.find((t) => t.id === tid)?.title;
                      return <div>- {title ?? "tratamiento"}</div>;
                    }}
                  </For>
                </div>
              </Show>

              <Show when={ev().summary}>
                <div class="border-t border-stone-200 pt-2 whitespace-pre-wrap text-stone-700">
                  {ev().summary}
                </div>
              </Show>

              <div class="space-y-1.5 border-t border-stone-200 pt-3">
                <Show when={ev().clientId}>
                  <button
                    type="button"
                    onClick={() => {
                      const cid = ev().clientId;
                      setMenuEvent(null);
                      navigate(`/clientes/${encodeURIComponent(cid)}`);
                    }}
                    class="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-left font-medium text-stone-800 transition hover:bg-stone-50"
                  >
                    <span>Ficha cliente</span>
                  </button>
                </Show>

                <Show when={ev().treatments.length > 0}>
                  <button
                    type="button"
                    onClick={() => {
                      const target = ev();
                      setMenuEvent(null);
                      openPayBookingModal(target);
                    }}
                    class="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-left font-medium text-stone-800 transition hover:bg-stone-50"
                  >
                    <span>Pagar cita</span>
                  </button>
                </Show>

                <button
                  type="button"
                  onClick={() => {
                    const target = ev();
                    setMenuEvent(null);
                    navigate(
                      `/citas/${encodeURIComponent(target.workerId)}/${encodeURIComponent(target.id)}?date=${encodeURIComponent(selectedDate())}`,
                    );
                  }}
                  class="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-left font-medium text-stone-800 transition hover:bg-stone-50"
                >
                  <span>Modifica cita</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = ev();
                    setMenuEvent(null);
                    setDeleteMotivation("");
                    setDeleteTarget(target);
                  }}
                  class="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-left font-medium text-rose-700 transition hover:bg-rose-100"
                >
                  <span>Elimina cita</span>
                </button>
              </div>
            </div>
          )}
        </Show>
      </DesktopModal>

      {/* Day notes modal */}
      <DesktopModal
        open={Boolean(noteModal())}
        titleId="citas-note-modal-title"
        title="NOTAS:"
        subtitle={noteModal()?.worker.label}
        busy={noteBusy()}
        maxWidthClass="max-w-md"
        onClose={() => setNoteModal(null)}
      >
        <form class="p-5" onSubmit={(e) => void handleSaveNote(e)}>
          <label for="citas-note-textarea" class="block text-xs font-medium text-stone-700">
            Nota
          </label>
          <textarea
            id="citas-note-textarea"
            rows={5}
            autofocus
            value={noteText()}
            onInput={(e) => setNoteText(e.currentTarget.value)}
            disabled={noteBusy()}
            class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
          <div class="mt-4 flex justify-end gap-2">
            <button
              type="button"
              disabled={noteBusy()}
              onClick={() => setNoteModal(null)}
              class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={noteBusy()}
              class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
            >
              {noteBusy() ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </DesktopModal>

      {/* Schedule Exception Modal */}
      <DesktopModal
        open={Boolean(exceptionModal())}
        titleId="citas-exception-modal-title"
        title={`Cambiar el horario por "${exceptionModal()?.worker.label ?? ""}"`}
        busy={exceptionBusy()}
        maxWidthClass="max-w-sm"
        onClose={() => setExceptionModal(null)}
      >
        <Show when={exceptionModal()}>
          {(exc) => (
            <form class="space-y-3.5 p-5" onSubmit={(e) => void handleSaveException(e)}>
              <div>
                <label
                  for="citas-exception-center"
                  class="block text-xs font-medium text-stone-700"
                >
                  CENTRO
                </label>
                <select
                  id="citas-exception-center"
                  value={exc().centerIndex}
                  onChange={(e) =>
                    setExceptionModal({ ...exc(), centerIndex: Number(e.currentTarget.value) })
                  }
                  class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                >
                  <For each={dayData()?.centers ?? []}>
                    {(c) => <option value={c.index}>{c.label}</option>}
                  </For>
                </select>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label
                    for="citas-exception-from"
                    class="block text-xs font-medium text-stone-700"
                  >
                    DESDE
                  </label>
                  <select
                    id="citas-exception-from"
                    value={exc().from}
                    onChange={(e) =>
                      setExceptionModal({ ...exc(), from: Number(e.currentTarget.value) })
                    }
                    class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <For each={EXCEPTION_HOUR_SLOTS}>
                      {(slot) => <option value={slot.value}>{slot.label}</option>}
                    </For>
                  </select>
                </div>

                <div>
                  <label for="citas-exception-to" class="block text-xs font-medium text-stone-700">
                    HASTA
                  </label>
                  <select
                    id="citas-exception-to"
                    value={exc().to}
                    onChange={(e) =>
                      setExceptionModal({ ...exc(), to: Number(e.currentTarget.value) })
                    }
                    class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <For each={EXCEPTION_HOUR_SLOTS}>
                      {(slot) => <option value={slot.value}>{slot.label}</option>}
                    </For>
                  </select>
                </div>
              </div>

              <Show when={exceptionError()}>
                {(err) => (
                  <p role="alert" class="text-xs font-medium text-rose-700">
                    {err()}
                  </p>
                )}
              </Show>

              <div class="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={exceptionBusy()}
                  onClick={() => setExceptionModal(null)}
                  class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={exceptionBusy()}
                  class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
                >
                  {exceptionBusy() ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          )}
        </Show>
      </DesktopModal>

      {/* Vacations modal */}
      <DesktopModal
        open={Boolean(holidayModalWorker())}
        titleId="citas-holiday-modal-title"
        title="VACACIONES:"
        subtitle={holidayModalWorker()?.label}
        busy={holidayBusy()}
        maxWidthClass="max-w-sm"
        onClose={() => setHolidayModalWorker(null)}
      >
        <form class="space-y-3.5 p-5" onSubmit={(e) => void handleSaveHolidays(e)}>
          <div>
            <label for="citas-holiday-from" class="block text-xs font-medium text-stone-700">
              DESDE
            </label>
            <input
              id="citas-holiday-from"
              type="date"
              value={holidayFrom()}
              onInput={(e) => setHolidayFrom(e.currentTarget.value)}
              class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label for="citas-holiday-to" class="block text-xs font-medium text-stone-700">
              HASTA
            </label>
            <input
              id="citas-holiday-to"
              type="date"
              value={holidayTo()}
              onInput={(e) => setHolidayTo(e.currentTarget.value)}
              class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={holidayBusy()}
              onClick={() => setHolidayModalWorker(null)}
              class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={holidayBusy()}
              class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
            >
              {holidayBusy() ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </DesktopModal>

      {/* Delete Motivation Prompt Modal */}
      <DesktopModal
        open={Boolean(deleteTarget())}
        titleId="citas-delete-modal-title"
        title="Eliminar cita"
        busy={deleteBusy()}
        maxWidthClass="max-w-sm"
        onClose={() => setDeleteTarget(null)}
      >
        <form class="space-y-3.5 p-5" onSubmit={(e) => void handleConfirmDelete(e)}>
          <p class="text-xs text-stone-600">Añade tu nombre y mas detalles para eliminar la cita</p>
          <input
            ref={deleteDetailsInputRef}
            type="text"
            aria-label="Detalles"
            placeholder="Detalles"
            autofocus
            value={deleteMotivation()}
            onInput={(e) => setDeleteMotivation(e.currentTarget.value)}
            disabled={deleteBusy()}
            class="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-[#56ab29] focus:outline-none"
          />
          <div class="flex justify-end gap-2">
            <button
              type="button"
              disabled={deleteBusy()}
              onClick={() => setDeleteTarget(null)}
              class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={deleteBusy()}
              class="cursor-pointer rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {deleteBusy() ? "Eliminando..." : "Eliminar"}
            </button>
          </div>
        </form>
      </DesktopModal>

      {/* Pay appointment -> CashEntryModal */}
      <CashEntryModal
        open={Boolean(cashModalState()?.open)}
        mode="create"
        selectedDate={selectedDate()}
        client={cashModalState()?.client ?? null}
        initialAmount={cashModalState()?.amount}
        initialDescription={cashModalState()?.description}
        initialCart={cashModalState()?.cart}
        initialCenterId={cashModalState()?.centerId}
        editableCenters={dayData()?.editableCenters ?? []}
        desktopClient={props.desktopClient}
        onClose={() => setCashModalState(null)}
        onSaved={() => {
          setCashModalState(null);
        }}
      />
    </div>
  );
}
