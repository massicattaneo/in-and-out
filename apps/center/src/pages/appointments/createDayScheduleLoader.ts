import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopBookingsDayResponse } from "@in-and-out/domain";
import type { Accessor, Setter } from "solid-js";

export interface DayScheduleLoaderParams {
  desktopClient: Accessor<DesktopApiClient>;
  selectedDate: Accessor<string>;
  daySchedule: Accessor<DesktopBookingsDayResponse | null>;
  setDaySchedule: Setter<DesktopBookingsDayResponse | null>;
  loading: Accessor<boolean>;
  setLoading: Setter<boolean>;
  setError: Setter<string | null>;
  isInteractionActive: Accessor<boolean>;
  onAllowedCentersLoaded: (allowedCenterIds: string[]) => void;
}

interface DayScheduleSyncState {
  requestSeq: number;
  /** Revision of the day currently rendered; compared against `bookings.dayRevision` polls. */
  loadedRevision: { date: string; revision: string } | null;
  revisionCheckInFlight: boolean;
}

interface ApplyLoadedScheduleArgs {
  params: DayScheduleLoaderParams;
  syncState: DayScheduleSyncState;
  dateStr: string;
  res: DesktopBookingsDayResponse;
  revision: string | null;
}

async function fetchDayRevision(
  desktopClient: Accessor<DesktopApiClient>,
  dateStr: string,
): Promise<string | null> {
  try {
    const res = await desktopClient().bookings.dayRevision.query({ date: dateStr });
    return res.revision;
  } catch {
    return null;
  }
}

function applyLoadedSchedule(args: ApplyLoadedScheduleArgs) {
  args.params.setDaySchedule(args.res);
  args.params.setError(null);
  args.syncState.loadedRevision =
    args.revision === null ? null : { date: args.dateStr, revision: args.revision };
  args.params.onAllowedCentersLoaded(args.res.allowedCenterIds);
}

function isRemoteRevisionPollBlocked(
  params: DayScheduleLoaderParams,
  revisionCheckInFlight: boolean,
): boolean {
  return (
    revisionCheckInFlight ||
    (typeof document !== "undefined" && document.visibilityState === "hidden") ||
    params.loading() ||
    !params.daySchedule() ||
    params.isInteractionActive()
  );
}

function createRemoteRevisionChecker(
  params: DayScheduleLoaderParams,
  syncState: DayScheduleSyncState,
) {
  /**
   * Refreshes in place (no spinner, no error banner) so background updates never
   * unmount the grid or reset scroll.
   */
  const refreshDaySilently = async (dateStr: string, revision: string) => {
    const seq = ++syncState.requestSeq;
    try {
      const res = await params.desktopClient().bookings.day.query({ date: dateStr });
      if (seq !== syncState.requestSeq) return;
      applyLoadedSchedule({ params, syncState, dateStr, res, revision });
    } catch {
      // Keep the currently rendered schedule on transient background poll failures.
    }
  };

  const checkForRemoteChanges = async () => {
    if (isRemoteRevisionPollBlocked(params, syncState.revisionCheckInFlight)) return;
    const dateStr = params.selectedDate();
    syncState.revisionCheckInFlight = true;
    try {
      const revision = await fetchDayRevision(params.desktopClient, dateStr);
      if (revision === null || dateStr !== params.selectedDate()) return;
      if (
        syncState.loadedRevision?.date === dateStr &&
        syncState.loadedRevision.revision === revision
      ) {
        return;
      }
      if (params.isInteractionActive()) return;
      await refreshDaySilently(dateStr, revision);
    } finally {
      syncState.revisionCheckInFlight = false;
    }
  };

  return checkForRemoteChanges;
}

export function createDayScheduleLoader(params: DayScheduleLoaderParams) {
  const syncState: DayScheduleSyncState = {
    requestSeq: 0,
    loadedRevision: null,
    revisionCheckInFlight: false,
  };

  const loadDay = async (dateStr: string) => {
    const seq = ++syncState.requestSeq;
    params.setLoading(true);
    params.setError(null);
    try {
      const revision = await fetchDayRevision(params.desktopClient, dateStr);
      if (seq !== syncState.requestSeq) return;
      const res = await params.desktopClient().bookings.day.query({ date: dateStr });
      if (seq !== syncState.requestSeq) return;
      applyLoadedSchedule({ params, syncState, dateStr, res, revision });
    } catch (err) {
      if (seq !== syncState.requestSeq) return;
      params.setError(
        err instanceof Error ? err.message : "No se pudieron cargar las citas del día",
      );
    } finally {
      if (seq === syncState.requestSeq) {
        params.setLoading(false);
      }
    }
  };

  const checkForRemoteChanges = createRemoteRevisionChecker(params, syncState);

  return { loadDay, checkForRemoteChanges };
}
