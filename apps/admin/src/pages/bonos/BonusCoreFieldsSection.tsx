import { For } from "solid-js";
import { BONUS_POSITION_OPTIONS } from "./bonusFormDraft";

export interface BonusCoreFieldsSectionProps {
  title: string;
  fromDate: string;
  toDate: string;
  price: number;
  credit: number;
  position: number;
  onTitleChange: (value: string) => void;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  onPriceChange: (value: number) => void;
  onCreditChange: (value: number) => void;
  onPositionChange: (value: number) => void;
}

function parseFiniteNumber(raw: string): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function BonusCoreFieldsSection(props: BonusCoreFieldsSectionProps) {
  return (
    <section class="grid grid-cols-1 gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs sm:grid-cols-2">
      <div class="sm:col-span-2">
        <label
          for="bonus-title"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Título *
        </label>
        <input
          id="bonus-title"
          type="text"
          required
          value={props.title}
          onInput={(e) => props.onTitleChange(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
      </div>

      <div>
        <label
          for="bonus-from"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Válido desde *
        </label>
        <input
          id="bonus-from"
          type="date"
          required
          value={props.fromDate}
          onInput={(e) => props.onFromDateChange(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label
          for="bonus-to"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Válido hasta *
        </label>
        <input
          id="bonus-to"
          type="date"
          required
          value={props.toDate}
          onInput={(e) => props.onToDateChange(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label
          for="bonus-price"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Precio (€) *
        </label>
        <input
          id="bonus-price"
          type="number"
          min="0"
          step="0.01"
          required
          value={props.price}
          onInput={(e) => props.onPriceChange(parseFiniteNumber(e.currentTarget.value))}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label
          for="bonus-credit"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Crédito (€) *
        </label>
        <input
          id="bonus-credit"
          type="number"
          min="0"
          step="0.01"
          required
          value={props.credit}
          onInput={(e) => props.onCreditChange(parseFiniteNumber(e.currentTarget.value))}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label
          for="bonus-position"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Posición Online
        </label>
        <select
          id="bonus-position"
          value={props.position}
          onChange={(e) => props.onPositionChange(Number(e.currentTarget.value))}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
        >
          <For each={BONUS_POSITION_OPTIONS}>
            {(pos) => <option value={pos}>{pos}ª posición</option>}
          </For>
        </select>
      </div>
    </section>
  );
}
