import type { AdminBeautyPartyDetail } from "@in-and-out/domain";
import { Show } from "solid-js";
import { LocaleTabs, type AdminEditorLocale } from "../../components/shared/LocaleTabs";
import { MediaImageUploader } from "../../components/shared/MediaImageUploader";
import { RichTextEditor } from "../../components/shared/RichTextEditor";

export interface BeautyPartyDetailPanelProps {
  apiBaseUrl: string;
  isCreating: boolean;
  selectedItem: AdminBeautyPartyDetail | null;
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
  price: number;
  onPriceChange: (value: number) => void;
  description: string;
  onDescriptionChange: (value: string) => void;
  photo: string;
  onPhotoChange: (value: string) => void;
  enTitle: string;
  onEnTitleChange: (value: string) => void;
  enDescription: string;
  onEnDescriptionChange: (value: string) => void;
}

function BeautyPartyDetailHeader(props: {
  isCreating: boolean;
  selectedItem: AdminBeautyPartyDetail | null;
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
          {props.isCreating ? "Nueva Beauty Party" : props.selectedItem?.title}
        </h2>
        <Show when={!props.isCreating && props.selectedItem}>
          {(item) => (
            <p class="text-xs text-stone-500">
              Identificador: <span class="font-mono">{item().id}</span>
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
        <Show when={!props.isCreating && props.selectedItem}>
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

function BeautyPartyEnglishFields(props: {
  enTitle: string;
  onEnTitleChange: (value: string) => void;
  enDescription: string;
  onEnDescriptionChange: (value: string) => void;
}) {
  return (
    <section class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <div>
        <label
          for="bp-en-title"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Title (EN)
        </label>
        <input
          id="bp-en-title"
          type="text"
          value={props.enTitle}
          onInput={(e) => props.onEnTitleChange(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
        />
      </div>
      <RichTextEditor
        id="bp-en-description"
        label="Description (EN)"
        value={props.enDescription}
        onChange={props.onEnDescriptionChange}
      />
    </section>
  );
}

function BeautyPartySpanishFields(props: {
  apiBaseUrl: string;
  title: string;
  onTitleChange: (value: string) => void;
  price: number;
  onPriceChange: (value: number) => void;
  description: string;
  onDescriptionChange: (value: string) => void;
  photo: string;
  onPhotoChange: (value: string) => void;
}) {
  return (
    <>
      <section class="grid grid-cols-1 gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs sm:grid-cols-3">
        <div class="sm:col-span-2">
          <label
            for="bp-title"
            class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
          >
            Título *
          </label>
          <input
            id="bp-title"
            type="text"
            required
            value={props.title}
            onInput={(e) => props.onTitleChange(e.currentTarget.value)}
            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label
            for="bp-price"
            class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
          >
            Precio (€) *
          </label>
          <input
            id="bp-price"
            type="number"
            min="0"
            step="0.01"
            required
            value={props.price}
            onInput={(e) => {
              const parsed = Number(e.currentTarget.value);
              props.onPriceChange(Number.isFinite(parsed) ? parsed : 0);
            }}
            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
          />
        </div>
      </section>

      <section class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
        <RichTextEditor
          id="bp-description"
          label="Descripción"
          value={props.description}
          onChange={props.onDescriptionChange}
        />
        <MediaImageUploader
          label="Foto"
          folder="beauty-parties"
          value={props.photo}
          apiBaseUrl={props.apiBaseUrl}
          onChange={props.onPhotoChange}
        />
      </section>
    </>
  );
}

export function BeautyPartyDetailPanel(props: BeautyPartyDetailPanelProps) {
  return (
    <div class="mx-auto max-w-3xl p-4 md:p-6">
      <BeautyPartyDetailHeader
        isCreating={props.isCreating}
        selectedItem={props.selectedItem}
        locale={props.locale}
        onLocaleChange={props.onLocaleChange}
        hasEnglishContent={props.hasEnglishContent}
        confirmDelete={props.confirmDelete}
        deleting={props.deleting}
        onRequestDelete={props.onRequestDelete}
        onCancelDelete={props.onCancelDelete}
        onConfirmDelete={props.onConfirmDelete}
      />

      <form id="admin-beauty-party-form" onSubmit={(e) => props.onSubmit(e)} class="mt-5 space-y-5">
        <Show
          when={props.locale === "es"}
          fallback={
            <BeautyPartyEnglishFields
              enTitle={props.enTitle}
              onEnTitleChange={props.onEnTitleChange}
              enDescription={props.enDescription}
              onEnDescriptionChange={props.onEnDescriptionChange}
            />
          }
        >
          <BeautyPartySpanishFields
            apiBaseUrl={props.apiBaseUrl}
            title={props.title}
            onTitleChange={props.onTitleChange}
            price={props.price}
            onPriceChange={props.onPriceChange}
            description={props.description}
            onDescriptionChange={props.onDescriptionChange}
            photo={props.photo}
            onPhotoChange={props.onPhotoChange}
          />
        </Show>
      </form>
    </div>
  );
}
