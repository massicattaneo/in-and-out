import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminCalendarDetail,
  AdminCalendarWorkerOption,
  AdminSettingsCenterSummary,
  LegacyCenterId,
} from "@in-and-out/domain";
import type { Accessor, Setter } from "solid-js";
import { cloneWeeksDeep, type CalendarWeek } from "../../components/calendario/calendarUtils";
import {
  filterRemovedException,
  resolveInitialCalendarSelection,
  sortCalendarsNewestFirst,
  type DateModalMode,
} from "./calendarWeekMutations";

export interface CalendarApiContext {
  getAdminClient: () => AdminApiClient;
  nowMs: number;
  calendars: Accessor<AdminCalendarDetail[]>;
  setCalendars: Setter<AdminCalendarDetail[]>;
  centers: Accessor<AdminSettingsCenterSummary[]>;
  setCenters: Setter<AdminSettingsCenterSummary[]>;
  setWorkers: Setter<AdminCalendarWorkerOption[]>;
  selectedId: Accessor<string | null>;
  setSelectedId: Setter<string | null>;
  selectedCalendar: Accessor<AdminCalendarDetail | null>;
  selectedCenterTab: Accessor<string>;
  setSelectedCenterTab: Setter<string>;
  weeks: Accessor<CalendarWeek[]>;
  setWeeks: Setter<CalendarWeek[]>;
  setUndoStack: Setter<CalendarWeek[][]>;
  setIsDirty: Setter<boolean>;
  setLoading: Setter<boolean>;
  setLoadError: Setter<string | null>;
  setSaving: Setter<boolean>;
  setSaveError: Setter<string | null>;
  setSaveSuccess: Setter<string | null>;
  setReorderingCenterId: Setter<string | null>;
  setConfirmDelete: Setter<boolean>;
  dateModalMode: Accessor<DateModalMode | null>;
  setDateModalMode: Setter<DateModalMode | null>;
  modalFromDate: Accessor<string>;
  modalToDate: Accessor<string>;
  copyFromCurrent: Accessor<boolean>;
  selectCalendar: (cal: AdminCalendarDetail) => void;
}

async function fetchCalendarCatalog(ctx: CalendarApiContext) {
  ctx.setLoading(true);
  ctx.setLoadError(null);
  try {
    const res = await ctx.getAdminClient().calendars.list.query();
    ctx.setCalendars(res.calendars);
    ctx.setCenters(res.centers);
    ctx.setWorkers(res.workers);
    if (res.centers.length > 0 && ctx.selectedCenterTab() === "all") {
      ctx.setSelectedCenterTab(res.centers[0]!.id);
    }
    const target = resolveInitialCalendarSelection(res.calendars, ctx.selectedId(), ctx.nowMs);
    if (target) {
      ctx.selectCalendar(target);
    } else {
      ctx.setSelectedId(null);
    }
  } catch (error) {
    ctx.setLoadError(
      error instanceof Error ? error.message : "No se pudieron cargar los calendarios.",
    );
  } finally {
    ctx.setLoading(false);
  }
}

async function reorderCenterWorkers(
  ctx: CalendarApiContext,
  centerId: LegacyCenterId,
  workerOrder: string[],
) {
  const previousCenters = ctx.centers();
  ctx.setCenters((prev) => prev.map((c) => (c.id === centerId ? { ...c, workerOrder } : c)));
  ctx.setReorderingCenterId(centerId);
  ctx.setSaveError(null);
  try {
    const updated = await ctx.getAdminClient().calendars.updateWorkerOrder.mutate({
      centerId,
      workerOrder,
    });
    ctx.setCenters((prev) =>
      prev.map((c) => (c.id === updated.centerId ? { ...c, workerOrder: updated.workerOrder } : c)),
    );
    ctx.setSaveSuccess("Orden de empleadas actualizado.");
  } catch (error) {
    ctx.setCenters(previousCenters);
    ctx.setSaveError(
      error instanceof Error ? error.message : "No se pudo guardar el orden de las empleadas.",
    );
  } finally {
    ctx.setReorderingCenterId(null);
  }
}

async function saveCalendarWeeks(ctx: CalendarApiContext) {
  const cal = ctx.selectedCalendar();
  if (!cal) return;
  ctx.setSaving(true);
  ctx.setSaveError(null);
  ctx.setSaveSuccess(null);
  try {
    const updated = await ctx.getAdminClient().calendars.update.mutate({
      id: cal.id,
      weeks: ctx.weeks(),
    });
    ctx.setCalendars((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    ctx.setWeeks(cloneWeeksDeep(updated.weeks));
    ctx.setUndoStack([]);
    ctx.setIsDirty(false);
    ctx.setSaveSuccess("Cambios guardados correctamente.");
  } catch (error) {
    ctx.setSaveError(error instanceof Error ? error.message : "No se pudieron guardar los turnos.");
  } finally {
    ctx.setSaving(false);
  }
}

async function removeCalendarException(
  ctx: CalendarApiContext,
  exceptionToRemove: AdminCalendarDetail["exceptions"][number],
) {
  const cal = ctx.selectedCalendar();
  if (!cal) return;
  ctx.setSaving(true);
  ctx.setSaveError(null);
  try {
    const nextExceptions = filterRemovedException(cal.exceptions, exceptionToRemove);
    const updated = await ctx.getAdminClient().calendars.update.mutate({
      id: cal.id,
      exceptions: nextExceptions,
    });
    ctx.setCalendars((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    ctx.setSaveSuccess("Excepción eliminada.");
  } catch (error) {
    ctx.setSaveError(error instanceof Error ? error.message : "No se pudo eliminar la excepción.");
  } finally {
    ctx.setSaving(false);
  }
}

async function createOrCloneCalendar(ctx: CalendarApiContext) {
  const current = ctx.selectedCalendar();
  if (current && ctx.copyFromCurrent()) {
    const res = await ctx.getAdminClient().calendars.clone.mutate({
      id: current.id,
      changeDate: ctx.modalFromDate(),
    });
    ctx.setCalendars((prev) =>
      sortCalendarsNewestFirst([
        res.created,
        ...prev.map((c) => (c.id === res.closed.id ? res.closed : c)),
      ]),
    );
    ctx.selectCalendar(res.created);
    ctx.setDateModalMode(null);
    ctx.setSaveSuccess("Nuevo horario creado a partir del actual.");
    return;
  }
  const created = await ctx.getAdminClient().calendars.create.mutate({
    fromDate: ctx.modalFromDate(),
    toDate: ctx.modalToDate(),
  });
  ctx.setCalendars((prev) => sortCalendarsNewestFirst([created, ...prev]));
  ctx.selectCalendar(created);
  ctx.setDateModalMode(null);
  ctx.setSaveSuccess("Horario creado correctamente.");
}

async function updateCalendarDates(ctx: CalendarApiContext) {
  const cal = ctx.selectedCalendar();
  if (!cal) return;
  const updated = await ctx.getAdminClient().calendars.update.mutate({
    id: cal.id,
    fromDate: ctx.modalFromDate(),
    toDate: ctx.modalToDate(),
  });
  ctx.setCalendars((prev) =>
    sortCalendarsNewestFirst(prev.map((c) => (c.id === updated.id ? updated : c))),
  );
  ctx.selectCalendar(updated);
  ctx.setDateModalMode(null);
  ctx.setSaveSuccess("Fechas actualizadas correctamente.");
}

async function submitCalendarDateRange(ctx: CalendarApiContext, event: SubmitEvent) {
  event.preventDefault();
  const mode = ctx.dateModalMode();
  if (!mode) return;
  ctx.setSaving(true);
  ctx.setSaveError(null);
  ctx.setSaveSuccess(null);
  try {
    if (mode === "create") {
      await createOrCloneCalendar(ctx);
    } else {
      await updateCalendarDates(ctx);
    }
  } catch (error) {
    ctx.setSaveError(error instanceof Error ? error.message : "No se pudieron guardar las fechas.");
  } finally {
    ctx.setSaving(false);
  }
}

async function deleteSelectedCalendar(ctx: CalendarApiContext) {
  const cal = ctx.selectedCalendar();
  if (!cal) return;
  ctx.setSaving(true);
  ctx.setSaveError(null);
  try {
    await ctx.getAdminClient().calendars.delete.mutate({ id: cal.id });
    const remaining = ctx.calendars().filter((c) => c.id !== cal.id);
    ctx.setCalendars(remaining);
    ctx.setConfirmDelete(false);
    if (remaining[0]) {
      ctx.selectCalendar(remaining[0]);
    } else {
      ctx.setSelectedId(null);
    }
  } catch (error) {
    ctx.setSaveError(error instanceof Error ? error.message : "No se pudo eliminar el horario.");
  } finally {
    ctx.setSaving(false);
  }
}

export function createCalendarApiActions(ctx: CalendarApiContext) {
  return {
    loadCalendars: () => fetchCalendarCatalog(ctx),
    reorderWorkers: (centerId: LegacyCenterId, workerOrder: string[]) =>
      reorderCenterWorkers(ctx, centerId, workerOrder),
    saveWeeks: () => saveCalendarWeeks(ctx),
    deleteException: (exceptionToRemove: AdminCalendarDetail["exceptions"][number]) =>
      removeCalendarException(ctx, exceptionToRemove),
    submitDateModal: (event: SubmitEvent) => submitCalendarDateRange(ctx, event),
    deleteCalendar: () => deleteSelectedCalendar(ctx),
  };
}
