import { createMemo, For, Show } from "solid-js";
import { TodayBookingCard, type TodayBookingItem } from "./TodayBookingCard";
import {
  TodayBookingsToolbar,
  type TodayBookingsStatusFilter,
  type TodayCenterBadge,
} from "./TodayBookingsToolbar";

export type { TodayBookingsStatusFilter, TodayCenterBadge };

const RECENTLY_FINISHED_WINDOW_MS = 60 * 60 * 1000;

export interface TodayBookingsPanelProps {
  centerTitles: string;
  centers: readonly TodayCenterBadge[];
  bookings: readonly TodayBookingItem[];
  loading: boolean;
  nowMs: number;
  isWorker?: boolean;
  payingBookingId?: string | null;
  statusFilter: TodayBookingsStatusFilter;
  centerFilter: string;
  query: string;
  onStatusChange: (next: TodayBookingsStatusFilter) => void;
  onCenterChange: (next: string) => void;
  onQueryChange: (next: string) => void;
  onRefresh: () => void;
  onEditBooking: (workerId: string, bookingId: string) => void;
  onOpenClient: (clientId: string) => void;
  onLinkClient?: (booking: TodayBookingItem) => void;
  onPayBooking?: (booking: TodayBookingItem) => void;
}

interface ActiveRoomsSummary {
  inUse: number;
  total: number;
  tooltip: string;
}

function classifyBookingBucket(
  booking: TodayBookingItem,
  nowMs: number,
): "expired" | "recent" | "now" | "upcoming" {
  if (booking.end < nowMs - RECENTLY_FINISHED_WINDOW_MS) return "expired";
  if (booking.end < nowMs) return booking.isPaid ? "expired" : "recent";
  if (nowMs >= booking.start) return "now";
  return "upcoming";
}

function matchesBookingQuery(booking: TodayBookingItem, query: string): boolean {
  if (!query) return true;
  const normalized = query.toLowerCase();
  const haystack = [
    booking.clientName,
    booking.clientSurname,
    booking.clientTel,
    booking.workerLabel,
    booking.centerLabel,
    booking.description,
    booking.timeLabel,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(normalized);
}

function computeActiveRoomsSummary(
  activeBookings: readonly TodayBookingItem[],
  centers: readonly TodayCenterBadge[],
  centerFilter: string,
): ActiveRoomsSummary | null {
  const scopedCenters =
    centerFilter === "all" ? centers : centers.filter((c) => c.id === centerFilter);
  const inUse = activeBookings.filter((b) => b.usesRoom).length;
  const total = scopedCenters.reduce((acc, c) => acc + (c.totalRooms ?? 0), 0);
  if (inUse === 0 && total === 0) return null;

  const breakdown = scopedCenters
    .filter((c) => (c.totalRooms ?? 0) > 0)
    .map((c) => {
      const used = activeBookings.filter((b) => b.centerId === c.id && b.usesRoom).length;
      return `${c.label}: ${used}/${c.totalRooms}`;
    })
    .join(" · ");

  return {
    inUse,
    total,
    tooltip: breakdown || `Cabinas en uso ahora: ${inUse}`,
  };
}

function BookingSectionGroup(props: {
  title: string;
  count: number;
  live?: boolean;
  roomsSummary?: ActiveRoomsSummary | null;
  bookings: readonly TodayBookingItem[];
  showCenterTag: boolean;
  nowMs: number;
  isWorker?: boolean;
  payingBookingId?: string | null;
  onEditBooking: (workerId: string, bookingId: string) => void;
  onOpenClient: (clientId: string) => void;
  onLinkClient?: (booking: TodayBookingItem) => void;
  onPayBooking?: (booking: TodayBookingItem) => void;
}) {
  return (
    <Show when={props.bookings.length > 0}>
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2 px-1 pt-1">
          <div class="flex items-center gap-2">
            <Show when={props.live}>
              <span class="h-2 w-2 rounded-full bg-[#56ab29]" />
            </Show>
            <span class="text-[11px] font-bold tracking-wider text-stone-500 uppercase">
              {props.title}
            </span>
            <span class="rounded-full bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600 tabular-nums">
              {props.count}
            </span>
          </div>
          <Show when={props.roomsSummary}>
            {(rooms) => {
              const isFull = () => rooms().total > 0 && rooms().inUse >= rooms().total;
              return (
                <span
                  title={rooms().tooltip}
                  class={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                    isFull()
                      ? "border-amber-300 bg-amber-50 text-amber-800"
                      : "border-stone-200 bg-white text-stone-600"
                  }`}
                >
                  <span>Cabinas en uso:</span>
                  <span>
                    {rooms().total > 0 ? `${rooms().inUse} / ${rooms().total}` : rooms().inUse}
                  </span>
                </span>
              );
            }}
          </Show>
        </div>
        <For each={props.bookings}>
          {(booking) => (
            <TodayBookingCard
              booking={booking}
              showCenterTag={props.showCenterTag}
              nowMs={props.nowMs}
              isWorker={props.isWorker}
              payingBookingId={props.payingBookingId}
              onEditBooking={props.onEditBooking}
              onOpenClient={props.onOpenClient}
              onLinkClient={props.onLinkClient}
              onPayBooking={props.onPayBooking}
            />
          )}
        </For>
      </div>
    </Show>
  );
}

function EmptyBookingsState(props: { hasAnyBookings: boolean }) {
  return (
    <div class="flex h-full flex-col items-center justify-center gap-1.5 text-center text-stone-500">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        aria-hidden="true"
        class="h-7 w-7 text-stone-300"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
        />
      </svg>
      <p class="text-sm font-medium text-stone-600">
        {props.hasAnyBookings
          ? "Ninguna cita coincide con los filtros actuales."
          : "No hay citas pendientes para hoy."}
      </p>
    </div>
  );
}

function TodayBookingsHeader(props: {
  centerTitles: string;
  count: number;
  loading: boolean;
  onRefresh: () => void;
}) {
  return (
    <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
      <h1 class="text-xs font-bold tracking-wider text-stone-700 uppercase">
        CLIENTES CON CITAS HOY en {props.centerTitles || "..."}:
      </h1>
      <div class="flex items-center gap-2">
        <button
          type="button"
          disabled={props.loading}
          onClick={() => props.onRefresh()}
          title="Actualizar citas de hoy"
          class="inline-flex cursor-pointer items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-stone-600 transition hover:border-stone-300 hover:text-stone-900 disabled:opacity-50"
        >
          <span>↻</span>
          <span>Actualizar</span>
        </button>
        <span class="rounded-full border border-stone-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-stone-700 tabular-nums">
          {props.count} {props.count === 1 ? "cita" : "citas"}
        </span>
      </div>
    </div>
  );
}

export function TodayBookingsPanel(props: TodayBookingsPanelProps) {
  const visibleWindowBookings = createMemo(() =>
    props.bookings.filter((b) => classifyBookingBucket(b, props.nowMs) !== "expired"),
  );

  const effectiveCenterFilter = createMemo(() =>
    props.centerFilter === "all" || props.centers.some((c) => c.id === props.centerFilter)
      ? props.centerFilter
      : "all",
  );

  const centerCounts = createMemo(() => {
    const map = new Map<string, number>();
    for (const b of visibleWindowBookings()) {
      map.set(b.centerId, (map.get(b.centerId) ?? 0) + 1);
    }
    return map;
  });

  const bucketCounts = createMemo(() => {
    let recent = 0;
    let now = 0;
    let upcoming = 0;
    for (const b of visibleWindowBookings()) {
      const bucket = classifyBookingBucket(b, props.nowMs);
      if (bucket === "recent") recent += 1;
      else if (bucket === "now") now += 1;
      else if (bucket === "upcoming") upcoming += 1;
    }
    return { recent, now, upcoming };
  });

  const filteredBookings = createMemo(() => {
    const q = props.query.trim();
    const center = effectiveCenterFilter();
    const status = props.statusFilter;
    return visibleWindowBookings().filter((b) => {
      if (center !== "all" && b.centerId !== center) return false;
      const bucket = classifyBookingBucket(b, props.nowMs);
      if (status !== "all" && bucket !== status) return false;
      return matchesBookingQuery(b, q);
    });
  });

  const recentBookings = createMemo(() =>
    filteredBookings().filter((b) => classifyBookingBucket(b, props.nowMs) === "recent"),
  );
  const activeBookings = createMemo(() =>
    filteredBookings().filter((b) => classifyBookingBucket(b, props.nowMs) === "now"),
  );
  const upcomingBookings = createMemo(() =>
    filteredBookings().filter((b) => classifyBookingBucket(b, props.nowMs) === "upcoming"),
  );
  const activeRoomsSummary = createMemo(() =>
    computeActiveRoomsSummary(activeBookings(), props.centers, effectiveCenterFilter()),
  );
  const showCenterTag = () => props.centers.length > 1 && effectiveCenterFilter() === "all";

  return (
    <>
      <TodayBookingsHeader
        centerTitles={props.centerTitles}
        count={visibleWindowBookings().length}
        loading={props.loading}
        onRefresh={props.onRefresh}
      />

      <Show when={!props.loading && visibleWindowBookings().length > 0}>
        <TodayBookingsToolbar
          centers={props.centers}
          centerCounts={centerCounts()}
          totalCount={visibleWindowBookings().length}
          recentCount={bucketCounts().recent}
          nowCount={bucketCounts().now}
          upcomingCount={bucketCounts().upcoming}
          statusFilter={props.statusFilter}
          centerFilter={effectiveCenterFilter()}
          query={props.query}
          onStatusChange={props.onStatusChange}
          onCenterChange={props.onCenterChange}
          onQueryChange={props.onQueryChange}
        />
      </Show>

      <div class="min-h-0 flex-1 overflow-y-auto rounded-xl border border-stone-200/80 bg-stone-50/70 p-2.5 shadow-xs">
        <Show
          when={!props.loading}
          fallback={
            <div class="flex h-full items-center justify-center text-sm text-stone-500">
              Cargando citas de hoy...
            </div>
          }
        >
          <Show
            when={filteredBookings().length > 0}
            fallback={<EmptyBookingsState hasAnyBookings={visibleWindowBookings().length > 0} />}
          >
            <div class="space-y-4">
              <BookingSectionGroup
                title="Finalizadas sin pagar (última hora)"
                count={recentBookings().length}
                bookings={recentBookings()}
                showCenterTag={showCenterTag()}
                nowMs={props.nowMs}
                isWorker={props.isWorker}
                payingBookingId={props.payingBookingId}
                onEditBooking={props.onEditBooking}
                onOpenClient={props.onOpenClient}
                onLinkClient={props.onLinkClient}
                onPayBooking={props.onPayBooking}
              />
              <BookingSectionGroup
                title="En curso ahora"
                count={activeBookings().length}
                live
                roomsSummary={activeRoomsSummary()}
                bookings={activeBookings()}
                showCenterTag={showCenterTag()}
                nowMs={props.nowMs}
                isWorker={props.isWorker}
                payingBookingId={props.payingBookingId}
                onEditBooking={props.onEditBooking}
                onOpenClient={props.onOpenClient}
                onLinkClient={props.onLinkClient}
                onPayBooking={props.onPayBooking}
              />
              <BookingSectionGroup
                title="Próximas citas"
                count={upcomingBookings().length}
                bookings={upcomingBookings()}
                showCenterTag={showCenterTag()}
                nowMs={props.nowMs}
                isWorker={props.isWorker}
                payingBookingId={props.payingBookingId}
                onEditBooking={props.onEditBooking}
                onOpenClient={props.onOpenClient}
                onLinkClient={props.onLinkClient}
                onPayBooking={props.onPayBooking}
              />
            </div>
          </Show>
        </Show>
      </div>
    </>
  );
}
