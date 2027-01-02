import type { AdminPromotionDetail, AdminPromotionTargetOption } from "@in-and-out/domain";
import { Show } from "solid-js";
import { LocaleTabs, type AdminEditorLocale } from "../../components/shared/LocaleTabs";
import { MediaImageUploader } from "../../components/shared/MediaImageUploader";
import { RichTextEditor } from "../../components/shared/RichTextEditor";
import { PromotionDiscountsSection } from "./PromotionDiscountsSection";
import type {
  EstimatedPromotionDiscount,
  PromotionDiscountRule,
  PromotionOperator,
} from "./createPromocionesState";

export interface PromotionDetailPanelProps {
  apiBaseUrl: string;
  isCreating: boolean;
  selectedPromo: AdminPromotionDetail | null;
  locale: AdminEditorLocale;
  onLocaleChange: (locale: AdminEditorLocale) => void;
  hasEnglishContent: boolean;
  confirmDelete: boolean;
  deleting: boolean;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onSubmit: (event: SubmitEvent) => void;
  title: string;
  onTitleChange: (value: string) => void;
  fromDate: string;
  onFromDateChange: (value: string) => void;
  toDate: string;
  onToDateChange: (value: string) => void;
  description: string;
  onDescriptionChange: (value: string) => void;
  photo: string;
  onPhotoChange: (value: string) => void;
  enTitle: string;
  onEnTitleChange: (value: string) => void;
  enDescription: string;
  onEnDescriptionChange: (value: string) => void;
  operator: PromotionOperator;
  onOperatorChange: (operator: PromotionOperator) => void;
  targetSearch: string;
  onTargetSearchChange: (value: string) => void;
  filteredTargetOptions: AdminPromotionTargetOption[];
  targets: AdminPromotionTargetOption[];
  discounts: PromotionDiscountRule[];
  estimatedDiscount: EstimatedPromotionDiscount;
  onAddTarget: (id: string) => void;
  onUpdateMultiplier: (id: string, percentValue: number) => void;
  onUpdatePrice: (id: string, discountedPrice: number, basePrice: number) => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemoveDiscount: (id: string) => void;
}

function PromotionDetailHeader(props: {
  isCreating: boolean;
  selectedPromo: AdminPromotionDetail | null;
  locale: AdminEditorLocale;
  onLocaleChange: (locale: AdminEditorLocale) => void;
  hasEnglishContent: boolean;
  confirmDelete: boolean;
  deleting: boolean;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
      <div>
        <h2 class="text-lg font-bold text-stone-900">
          {props.isCreating ? "Nueva promoción" : props.selectedPromo?.title}
        </h2>
        <Show when={!props.isCreating && props.selectedPromo}>
          {(promo) => (
            <p class="text-xs text-stone-500">
              Identificador: <span class="font-mono">{promo().id}</span>
            </p>
          )}
        </Show>
      </div>

      <div class="flex items-center gap-2">
        <LocaleTabs
          value={props.locale}
          onChange={props.onLocaleChange}
          hasEnglishContent={props.hasEnglishContent}
        />
        <Show when={!props.isCreating && props.selectedPromo}>
          <Show
            when={props.confirmDelete}
            fallback={
              <button
                type="button"
                onClick={() => props.onRequestDelete()}
                class="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                Eliminar
              </button>
            }
          >
            <button
              type="button"
              disabled={props.deleting}
              onClick={() => props.onConfirmDelete()}
              class="cursor-pointer rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {props.deleting ? "Eliminando..." : "Confirmar"}
            </button>
            <button
              type="button"
              onClick={() => props.onCancelDelete()}
              class="cursor-pointer rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-700"
            >
              Cancelar
            </button>
          </Show>
        </Show>
      </div>
    </div>
  );
}

function PromotionEnglishFields(props: {
  enTitle: string;
  onEnTitleChange: (value: string) => void;
  enDescription: string;
  onEnDescriptionChange: (value: string) => void;
}) {
  return (
    <section class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <div>
        <label
          for="promo-en-title"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Title (EN)
        </label>
        <input
          id="promo-en-title"
          type="text"
          value={props.enTitle}
          onInput={(e) => props.onEnTitleChange(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
        />
      </div>
      <RichTextEditor
        id="promo-en-description"
        label="Description (EN)"
        value={props.enDescription}
        onChange={props.onEnDescriptionChange}
      />
    </section>
  );
}

function PromotionScheduleFields(props: {
  title: string;
  onTitleChange: (value: string) => void;
  fromDate: string;
  onFromDateChange: (value: string) => void;
  toDate: string;
  onToDateChange: (value: string) => void;
}) {
  return (
    <section class="grid grid-cols-1 gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs sm:grid-cols-2">
      <div class="sm:col-span-2">
        <label
          for="promo-title"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Título *
        </label>
        <input
          id="promo-title"
          type="text"
          required
          value={props.title}
          onInput={(e) => props.onTitleChange(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label
          for="promo-from"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Válida desde *
        </label>
        <input
          id="promo-from"
          type="date"
          required
          value={props.fromDate}
          onInput={(e) => props.onFromDateChange(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label
          for="promo-to"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Válida hasta *
        </label>
        <input
          id="promo-to"
          type="date"
          required
          value={props.toDate}
          onInput={(e) => props.onToDateChange(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
        />
      </div>
    </section>
  );
}

export function PromotionDetailPanel(props: PromotionDetailPanelProps) {
  return (
    <div class="mx-auto max-w-3xl p-4 md:p-6">
      <PromotionDetailHeader
        isCreating={props.isCreating}
        selectedPromo={props.selectedPromo}
        locale={props.locale}
        onLocaleChange={props.onLocaleChange}
        hasEnglishContent={props.hasEnglishContent}
        confirmDelete={props.confirmDelete}
        deleting={props.deleting}
        onRequestDelete={props.onRequestDelete}
        onCancelDelete={props.onCancelDelete}
        onConfirmDelete={props.onConfirmDelete}
      />

      <form id="admin-promocion-form" onSubmit={(e) => props.onSubmit(e)} class="mt-5 space-y-5">
        <Show
          when={props.locale === "es"}
          fallback={
            <PromotionEnglishFields
              enTitle={props.enTitle}
              onEnTitleChange={props.onEnTitleChange}
              enDescription={props.enDescription}
              onEnDescriptionChange={props.onEnDescriptionChange}
            />
          }
        >
          <PromotionScheduleFields
            title={props.title}
            onTitleChange={props.onTitleChange}
            fromDate={props.fromDate}
            onFromDateChange={props.onFromDateChange}
            toDate={props.toDate}
            onToDateChange={props.onToDateChange}
          />

          <PromotionDiscountsSection
            operator={props.operator}
            onOperatorChange={props.onOperatorChange}
            targetSearch={props.targetSearch}
            onTargetSearchChange={props.onTargetSearchChange}
            filteredTargetOptions={props.filteredTargetOptions}
            targets={props.targets}
            discounts={props.discounts}
            estimatedDiscount={props.estimatedDiscount}
            onAddTarget={props.onAddTarget}
            onUpdateMultiplier={props.onUpdateMultiplier}
            onUpdatePrice={props.onUpdatePrice}
            onUpdateQty={props.onUpdateQty}
            onRemoveDiscount={props.onRemoveDiscount}
          />

          <section class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
            <RichTextEditor
              id="promo-description"
              label="Descripción"
              value={props.description}
              onChange={props.onDescriptionChange}
            />
            <MediaImageUploader
              label="Foto de la promoción"
              folder="promotions"
              value={props.photo}
              apiBaseUrl={props.apiBaseUrl}
              onChange={props.onPhotoChange}
            />
          </section>
        </Show>
      </form>
    </div>
  );
}
