export type AdminEditorLocale = "es" | "en";

export interface LocaleTabsProps {
  value: AdminEditorLocale;
  onChange: (next: AdminEditorLocale) => void;
  hasEnglishContent?: boolean;
}

export function LocaleTabs(props: LocaleTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Idioma del contenido"
      class="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-100 p-1"
    >
      <button
        type="button"
        role="tab"
        aria-selected={props.value === "es"}
        onClick={() => props.onChange("es")}
        class={`cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold transition ${
          props.value === "es"
            ? "bg-white text-stone-900 shadow-2xs"
            : "text-stone-600 hover:text-stone-900"
        }`}
      >
        ES · Español
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={props.value === "en"}
        onClick={() => props.onChange("en")}
        class={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition ${
          props.value === "en"
            ? "bg-white text-stone-900 shadow-2xs"
            : "text-stone-600 hover:text-stone-900"
        }`}
      >
        <span>EN · English</span>
        <span
          class={`h-1.5 w-1.5 rounded-full ${
            props.hasEnglishContent ? "bg-[#56ab29]" : "bg-stone-300"
          }`}
          title={props.hasEnglishContent ? "Traducción rellena" : "Opcional"}
        />
      </button>
    </div>
  );
}
