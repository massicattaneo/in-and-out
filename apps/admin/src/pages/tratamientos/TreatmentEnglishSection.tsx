import { RichTextEditor } from "../../components/shared/RichTextEditor";

export interface TreatmentEnglishSectionProps {
  enType: string;
  enTitle: string;
  enDescription: string;
  onEnTypeChange: (value: string) => void;
  onEnTitleChange: (value: string) => void;
  onEnDescriptionChange: (value: string) => void;
}

export function TreatmentEnglishSection(props: TreatmentEnglishSectionProps) {
  return (
    <section class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <p class="text-xs text-stone-500">
        Traducción opcional al inglés para la web pública. Si se deja vacía, se mostrará el
        contenido en español.
      </p>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            for="trt-en-type"
            class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
          >
            Type (EN)
          </label>
          <input
            id="trt-en-type"
            type="text"
            value={props.enType}
            onInput={(e) => props.onEnTypeChange(e.currentTarget.value)}
            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
          />
        </div>
        <div>
          <label
            for="trt-en-title"
            class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
          >
            Title (EN)
          </label>
          <input
            id="trt-en-title"
            type="text"
            value={props.enTitle}
            onInput={(e) => props.onEnTitleChange(e.currentTarget.value)}
            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
          />
        </div>
      </div>
      <RichTextEditor
        id="trt-en-description"
        label="Description (EN)"
        value={props.enDescription}
        onChange={(value) => props.onEnDescriptionChange(value)}
      />
    </section>
  );
}
