export type BookingLogsActionFilter = "all" | "insert" | "update" | "delete";
export type BookingLogsDateField = "timestamp" | "bookingStart";

export interface BookingLogsFilterBarProps {
  bookingId: string;
  clientId: string;
  fromDate: string;
  toDate: string;
  dateField: BookingLogsDateField;
  action: BookingLogsActionFilter;
  loading: boolean;
  onBookingIdChange: (value: string) => void;
  onClientIdChange: (value: string) => void;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  onDateFieldChange: (value: BookingLogsDateField) => void;
  onActionChange: (value: BookingLogsActionFilter) => void;
  onSubmit: (e: SubmitEvent) => void;
  onReset: () => void;
}

export function BookingLogsFilterBar(props: BookingLogsFilterBarProps) {
  return (
    <form
      onSubmit={(e) => props.onSubmit(e)}
      class="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs"
    >
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <label class="flex flex-col gap-1 lg:col-span-2">
          <span class="text-[11px] font-semibold text-stone-600">Booking ID</span>
          <input
            type="text"
            value={props.bookingId}
            onInput={(e) => props.onBookingIdChange(e.currentTarget.value)}
            placeholder="Ej. 66a96a33eb989f0027a61c27"
            class="rounded-xl border border-stone-300 bg-white px-3 py-2 font-mono text-xs text-stone-900 placeholder:font-sans placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
          />
        </label>

        <label class="flex flex-col gap-1 lg:col-span-2">
          <span class="text-[11px] font-semibold text-stone-600">Client ID</span>
          <input
            type="text"
            value={props.clientId}
            onInput={(e) => props.onClientIdChange(e.currentTarget.value)}
            placeholder="Ej. 5b0c0e0363af7300291f61a4"
            class="rounded-xl border border-stone-300 bg-white px-3 py-2 font-mono text-xs text-stone-900 placeholder:font-sans placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
          />
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-[11px] font-semibold text-stone-600">Acción</span>
          <select
            value={props.action}
            onChange={(e) => props.onActionChange(e.currentTarget.value as BookingLogsActionFilter)}
            class="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-900 focus:border-stone-900 focus:outline-none"
          >
            <option value="all">Todas</option>
            <option value="insert">Alta (insert)</option>
            <option value="update">Edición (update)</option>
            <option value="delete">Eliminación (delete)</option>
          </select>
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-[11px] font-semibold text-stone-600">Filtrar fecha por</span>
          <select
            value={props.dateField}
            onChange={(e) => props.onDateFieldChange(e.currentTarget.value as BookingLogsDateField)}
            class="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-900 focus:border-stone-900 focus:outline-none"
          >
            <option value="timestamp">Fecha del log</option>
            <option value="bookingStart">Fecha de la cita</option>
          </select>
        </label>

        <label class="flex flex-col gap-1 sm:col-span-1 lg:col-span-2">
          <span class="text-[11px] font-semibold text-stone-600">Desde</span>
          <input
            type="date"
            value={props.fromDate}
            onInput={(e) => props.onFromDateChange(e.currentTarget.value)}
            class="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 focus:border-stone-900 focus:outline-none"
          />
        </label>

        <label class="flex flex-col gap-1 sm:col-span-1 lg:col-span-2">
          <span class="text-[11px] font-semibold text-stone-600">Hasta</span>
          <input
            type="date"
            value={props.toDate}
            onInput={(e) => props.onToDateChange(e.currentTarget.value)}
            class="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 focus:border-stone-900 focus:outline-none"
          />
        </label>

        <div class="flex items-end gap-2 sm:col-span-2 lg:col-span-2">
          <button
            type="submit"
            disabled={props.loading}
            class="flex-1 cursor-pointer rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.loading ? "Buscando..." : "Buscar"}
          </button>
          <button
            type="button"
            disabled={props.loading}
            onClick={() => props.onReset()}
            class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Limpiar
          </button>
        </div>
      </div>
    </form>
  );
}
