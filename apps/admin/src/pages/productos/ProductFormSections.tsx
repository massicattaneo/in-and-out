import { For } from "solid-js";
import { MediaImageUploader } from "../../components/shared/MediaImageUploader";
import { RichTextEditor } from "../../components/shared/RichTextEditor";
import {
  PRODUCT_POSITION_OPTIONS,
  type EnglishProductSignals,
  type SpanishProductSignals,
} from "./productDraft";

export interface ProductSpanishFieldsSectionProps {
  spanish: SpanishProductSignals;
  brands: string[];
  categories: string[];
}

export interface ProductSpanishMediaSectionProps {
  spanish: SpanishProductSignals;
  apiBaseUrl: string;
}

export interface ProductEnglishFormSectionProps {
  english: EnglishProductSignals;
}

function parsePriceInput(rawValue: string): number {
  const parsed = Number(rawValue);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function ProductSpanishFieldsSection(props: ProductSpanishFieldsSectionProps) {
  return (
    <section class="grid grid-cols-1 gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs sm:grid-cols-2">
      <div>
        <label
          for="prd-brand"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Marca *
        </label>
        <input
          id="prd-brand"
          type="text"
          required
          list="prd-brands-datalist"
          value={props.spanish.brand()}
          onInput={(e) => props.spanish.setBrand(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
        <datalist id="prd-brands-datalist">
          <For each={props.brands}>{(b) => <option value={b} />}</For>
        </datalist>
      </div>

      <div>
        <label
          for="prd-category"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Categoría *
        </label>
        <input
          id="prd-category"
          type="text"
          required
          list="prd-categories-datalist"
          value={props.spanish.category()}
          onInput={(e) => props.spanish.setCategory(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
        <datalist id="prd-categories-datalist">
          <For each={props.categories}>{(c) => <option value={c} />}</For>
        </datalist>
      </div>

      <div class="sm:col-span-2">
        <label
          for="prd-title"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Título *
        </label>
        <input
          id="prd-title"
          type="text"
          required
          value={props.spanish.title()}
          onInput={(e) => props.spanish.setTitle(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
      </div>

      <div>
        <label
          for="prd-quantity"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Cantidad / Formato
        </label>
        <input
          id="prd-quantity"
          type="text"
          value={props.spanish.quantity()}
          onInput={(e) => props.spanish.setQuantity(e.currentTarget.value)}
          placeholder="Ej. 50 ml"
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
      </div>

      <div>
        <label
          for="prd-price"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Precio (€) *
        </label>
        <input
          id="prd-price"
          type="number"
          min="0"
          step="0.01"
          required
          value={props.spanish.price()}
          onInput={(e) => props.spanish.setPrice(parsePriceInput(e.currentTarget.value))}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
      </div>

      <div>
        <label
          for="prd-position"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Posición Online
        </label>
        <select
          id="prd-position"
          value={props.spanish.position()}
          onChange={(e) => props.spanish.setPosition(Number(e.currentTarget.value))}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        >
          <For each={PRODUCT_POSITION_OPTIONS}>
            {(pos) => <option value={pos}>{pos}ª posición</option>}
          </For>
        </select>
      </div>

      <div class="flex flex-wrap items-center gap-4 pt-5">
        <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-800">
          <input
            type="checkbox"
            checked={props.spanish.online()}
            onChange={(e) => props.spanish.setOnline(e.currentTarget.checked)}
            class="h-4 w-4 accent-[#56ab29]"
          />
          Visible Online
        </label>
        <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-800">
          <input
            type="checkbox"
            checked={props.spanish.available()}
            onChange={(e) => props.spanish.setAvailable(e.currentTarget.checked)}
            class="h-4 w-4 accent-[#56ab29]"
          />
          Disponible
        </label>
      </div>
    </section>
  );
}

export function ProductSpanishMediaSection(props: ProductSpanishMediaSectionProps) {
  return (
    <section class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <RichTextEditor
        id="prd-description"
        label="Descripción"
        value={props.spanish.description()}
        onChange={props.spanish.setDescription}
      />

      <MediaImageUploader
        label="Foto del producto"
        folder="products"
        value={props.spanish.photo()}
        apiBaseUrl={props.apiBaseUrl}
        onChange={props.spanish.setPhoto}
      />
    </section>
  );
}

export function ProductEnglishFormSection(props: ProductEnglishFormSectionProps) {
  return (
    <section class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <p class="text-xs text-stone-500">Traducción opcional al inglés para la tienda online.</p>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            for="prd-en-brand"
            class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
          >
            Brand (EN)
          </label>
          <input
            id="prd-en-brand"
            type="text"
            value={props.english.brand()}
            onInput={(e) => props.english.setBrand(e.currentTarget.value)}
            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
          />
        </div>
        <div>
          <label
            for="prd-en-category"
            class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
          >
            Category (EN)
          </label>
          <input
            id="prd-en-category"
            type="text"
            value={props.english.category()}
            onInput={(e) => props.english.setCategory(e.currentTarget.value)}
            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
          />
        </div>
        <div>
          <label
            for="prd-en-title"
            class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
          >
            Title (EN)
          </label>
          <input
            id="prd-en-title"
            type="text"
            value={props.english.title()}
            onInput={(e) => props.english.setTitle(e.currentTarget.value)}
            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
          />
        </div>
        <div>
          <label
            for="prd-en-quantity"
            class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
          >
            Quantity (EN)
          </label>
          <input
            id="prd-en-quantity"
            type="text"
            value={props.english.quantity()}
            onInput={(e) => props.english.setQuantity(e.currentTarget.value)}
            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
          />
        </div>
      </div>
      <RichTextEditor
        id="prd-en-description"
        label="Description (EN)"
        value={props.english.description()}
        onChange={props.english.setDescription}
      />
    </section>
  );
}
