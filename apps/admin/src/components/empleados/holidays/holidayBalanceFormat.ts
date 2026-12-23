import type {
  AdminClosureItem,
  AdminHolidayEntryBalance,
  AdminWorkerHolidaySummaryItem,
  WorkerHolidayCategory,
} from "@in-and-out/domain";

export interface HolidayFeedback {
  type: "success" | "error";
  text: string;
}

export type AllocationModalMode =
  | { kind: "create"; preselectedWorkerIndexes: number[] }
  | { kind: "edit"; workerIndex: number; entry: AdminHolidayEntryBalance };

export type HolidayConfirmAction =
  | { kind: "approve"; closure: AdminClosureItem }
  | { kind: "reject"; closure: AdminClosureItem }
  | { kind: "deleteClosure"; closure: AdminClosureItem }
  | { kind: "deleteEntry"; entry: AdminHolidayEntryBalance; workerLabel: string };

export type AbsenceFilterType = "all" | "holiday" | "exception";
export type AbsenceFilterStatus = "all" | "accepted" | "pending" | "rejected";

export interface WorkerClosureFilterParams {
  closures: AdminClosureItem[];
  workerIndex: string;
  type: AbsenceFilterType;
  status: AbsenceFilterStatus;
  query: string;
}

export const HOLIDAY_CATEGORY_LABELS: Record<WorkerHolidayCategory, string> = {
  annual: "Cuota anual",
  carryover: "Remanente",
  extra: "Extra",
  adjustment: "Ajuste",
};

export const HOLIDAY_ENTRY_STATUS_META: Record<
  AdminHolidayEntryBalance["status"],
  { label: string; className: string }
> = {
  active: { label: "Activo", className: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  expiring_soon: {
    label: "Caduca pronto",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  expired: { label: "Caducado", className: "bg-rose-50 text-rose-700 border-rose-200" },
  consumed: { label: "Consumido", className: "bg-stone-100 text-stone-600 border-stone-200" },
};

export function formatIsoToEs(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function formatHolidayDays(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function defaultAllocationDescription(
  category: WorkerHolidayCategory,
  year: number,
): string {
  switch (category) {
    case "annual":
      return `Cuota anual ${year}`;
    case "carryover":
      return `Remanente ${year - 1}`;
    case "extra":
      return "Días extra";
    case "adjustment":
      return "Ajuste manual";
  }
}

export function selectWorkerClosures(closures: AdminClosureItem[]): AdminClosureItem[] {
  return closures.filter((item) => item.type === "holiday" || item.type === "exception");
}

export function selectPendingHolidayRequests(closures: AdminClosureItem[]): AdminClosureItem[] {
  return closures.filter((item) => item.type === "holiday" && item.status === "pending");
}

export function filterWorkerClosures(params: WorkerClosureFilterParams): AdminClosureItem[] {
  const normalizedQuery = params.query.trim().toLowerCase();

  return params.closures.filter((item) => {
    if (params.workerIndex !== "all" && String(item.workerIndex) !== params.workerIndex) {
      return false;
    }
    if (params.type !== "all" && item.type !== params.type) return false;
    if (params.status !== "all" && item.status !== params.status) return false;
    if (normalizedQuery) {
      const haystack =
        `${item.workerLabel ?? ""} ${item.description} ${item.fromDate} ${item.toDate}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }
    return true;
  });
}

export function collectAvailableYears(
  currentYear: number,
  selectedYear: number,
  closureYears: readonly number[] | undefined,
): number[] {
  const set = new Set<number>([
    currentYear - 1,
    currentYear,
    currentYear + 1,
    selectedYear,
    ...(closureYears ?? []),
  ]);
  return Array.from(set).sort((a, b) => b - a);
}

export function findWorkerByIndex(
  workers: AdminWorkerHolidaySummaryItem[],
  workerIndex: number | null,
): AdminWorkerHolidaySummaryItem | null {
  if (workerIndex === null) return null;
  return workers.find((w) => w.workerIndex === workerIndex) ?? null;
}

export function resolveDefaultAbsenceWorkerIndex(
  filterWorkerIndex: string,
  workers: AdminWorkerHolidaySummaryItem[],
): string {
  if (filterWorkerIndex !== "all") return filterWorkerIndex;
  const firstWorker = workers[0];
  return firstWorker ? String(firstWorker.workerIndex) : "";
}

export function getAvailableDaysBadgeClass(availableDays: number): string {
  if (availableDays < 0) return "bg-rose-100 text-rose-800";
  if (availableDays === 0) return "bg-stone-100 text-stone-600";
  return "bg-emerald-100 text-emerald-800";
}

export function getClosureStatusBadge(status: AdminClosureItem["status"]): {
  label: string;
  className: string;
} {
  switch (status) {
    case "accepted":
      return { label: "Aprobada", className: "bg-emerald-100 text-emerald-800" };
    case "pending":
      return { label: "Pendiente", className: "bg-amber-100 text-amber-900" };
    case "rejected":
      return { label: "Rechazada", className: "bg-rose-100 text-rose-800" };
    default:
      return { label: "—", className: "bg-stone-100 text-stone-600" };
  }
}

export function describeConfirmAction(action: HolidayConfirmAction): {
  title: string;
  message: string;
  confirmTone: "approve" | "danger";
} {
  switch (action.kind) {
    case "approve": {
      const label = action.closure.workerLabel ?? "este empleado";
      return {
        title: "Aprobar vacaciones",
        message: `¿Confirmas aprobar las vacaciones de ${label}? Se enviará un correo de aviso si tiene email configurado.`,
        confirmTone: "approve",
      };
    }
    case "reject": {
      const label = action.closure.workerLabel ?? "este empleado";
      return {
        title: "Rechazar vacaciones",
        message: `¿Confirmas rechazar la solicitud de ${label}? Se enviará un correo de aviso si tiene email configurado.`,
        confirmTone: "danger",
      };
    }
    case "deleteClosure":
      return {
        title: "Confirmar eliminación",
        message: `¿Eliminar el registro "${action.closure.description}"?`,
        confirmTone: "danger",
      };
    case "deleteEntry":
      return {
        title: "Confirmar eliminación",
        message: `¿Eliminar el movimiento "${action.entry.description}" de ${action.workerLabel}?`,
        confirmTone: "danger",
      };
  }
}
