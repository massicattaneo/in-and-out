import { For } from "solid-js";
import { DURATION_OPTIONS, POSITION_OPTIONS } from "./treatmentFormDraft";

export interface TreatmentCoreFieldsSectionProps {
  types: string[];
  type: string;
  title: string;
  price: number;
  averageDuration: number;
  position: number;
  active: boolean;
  canBookOnline: boolean;
  needRoom: boolean;
  onTypeChange: (value: string) => void;
  onTitleChange: (value: string) => void;
  onPriceChange: (value: number) => void;
  onAverageDurationChange: (value: number) => void;
  onPositionChange: (value: number) => void;
  onActiveChange: (checked: boolean) => void;
  onCanBookOnlineChange: (checked: boolean) => void;
  onNeedRoomChange: (checked: boolean) => void;
}

export function TreatmentCoreFieldsSection(props: TreatmentCoreFieldsSectionProps) {
  return (
    <section class="grid grid-cols-1 gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs sm:grid-cols-2">
      <div>
        <label
          for="trt-type"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Tipo / Categoría *
        </label>
        <input
          id="trt-type"
          type="text"
          required
          list="trt-types-datalist"
          value={props.type}
          onInput={(e) => props.onTypeChange(e.currentTarget.value)}
          placeholder="Ej. Facial, Corporal, Manicura..."
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
        <datalist id="trt-types-datalist">
          <For each={props.types}>{(t) => <option value={t} />}</For>
        </datalist>
      </div>

      <div>
        <label
          for="trt-title"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Título *
        </label>
        <input
          id="trt-title"
          type="text"
          required
          value={props.title}
          onInput={(e) => props.onTitleChange(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
      </div>

      <div>
        <label
          for="trt-price"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Precio (€) *
        </label>
        <input
          id="trt-price"
          type="number"
          min="0"
          step="0.01"
          required
          value={props.price}
          onInput={(e) => {
            const n = Number(e.currentTarget.value);
            props.onPriceChange(Number.isFinite(n) ? n : 0);
          }}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
      </div>

      <div>
        <label
          for="trt-duration"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Tiempo medio *
        </label>
        <select
          id="trt-duration"
          value={props.averageDuration}
          onChange={(e) => props.onAverageDurationChange(Number(e.currentTarget.value))}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        >
          <For each={DURATION_OPTIONS}>
            {(mins) => <option value={mins}>{mins} minutos</option>}
          </For>
        </select>
      </div>

      <div>
        <label
          for="trt-position"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Posición Online
        </label>
        <select
          id="trt-position"
          value={props.position}
          onChange={(e) => props.onPositionChange(Number(e.currentTarget.value))}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        >
          <For each={POSITION_OPTIONS}>{(pos) => <option value={pos}>{pos}ª posición</option>}</For>
        </select>
      </div>

      <div class="flex flex-wrap items-center gap-4 pt-5">
        <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-800">
          <input
            type="checkbox"
            checked={props.active}
            onChange={(e) => props.onActiveChange(e.currentTarget.checked)}
            class="h-4 w-4 accent-[#56ab29]"
          />
          Visible Online
        </label>
        <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-800">
          <input
            type="checkbox"
            checked={props.canBookOnline}
            onChange={(e) => props.onCanBookOnlineChange(e.currentTarget.checked)}
            class="h-4 w-4 accent-[#56ab29]"
          />
          Reserva Online
        </label>
        <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-800">
          <input
            type="checkbox"
            checked={props.needRoom}
            onChange={(e) => props.onNeedRoomChange(e.currentTarget.checked)}
            class="h-4 w-4 accent-[#56ab29]"
          />
          Necesita cabina
        </label>
      </div>
    </section>
  );
}
