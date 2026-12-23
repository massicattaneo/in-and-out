import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import type { CareerApplicationState } from "./createCareerApplicationState";
import { formatCvFileSize } from "./cvFileValidation";

export interface CareerCvDropzoneProps {
  state: CareerApplicationState;
}

export function CareerCvDropzone(props: CareerCvDropzoneProps) {
  const { t } = useLocale();

  return (
    <div class="sm:col-span-2">
      <label
        for="careers-cv"
        class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
      >
        {t(COPY.careers.cvLabel)} *
      </label>

      <input
        ref={(el) => props.state.bindFileInput(el)}
        id="careers-cv"
        type="file"
        accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={(e) => {
          props.state.validateAndSetFile(e.currentTarget.files?.[0] ?? null);
        }}
        class="sr-only"
      />

      <Show
        when={props.state.selectedFile()}
        fallback={
          <label
            for="careers-cv"
            onDragOver={(e) => {
              e.preventDefault();
              props.state.setDragActive(true);
            }}
            onDragLeave={() => props.state.setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              props.state.setDragActive(false);
              props.state.validateAndSetFile(e.dataTransfer?.files?.[0] ?? null);
            }}
            class={`mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-7 text-center transition-colors ${
              props.state.dragActive()
                ? "border-[#56ab29] bg-[#f5f9f2]"
                : "border-stone-300 bg-[#fafafa] hover:border-[#56ab29] hover:bg-white"
            }`}
          >
            <svg
              class="h-7 w-7 text-[#56ab29]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path d="M12 16V4" />
              <path d="m7 9 5-5 5 5" />
              <path d="M20 16v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2" />
            </svg>
            <span class="mt-2.5 text-sm font-semibold text-[#111111]">
              {t(COPY.careers.cvDropTitle)}
            </span>
            <span class="mt-1 text-xs text-[#7d7d7d]">{t(COPY.careers.cvDropHint)}</span>
          </label>
        }
      >
        {(file) => (
          <div class="mt-1.5 flex items-center justify-between gap-3 rounded-2xl border border-[#56ab29]/40 bg-[#f5f9f2] px-4 py-3">
            <div class="min-w-0">
              <div class="truncate text-sm font-semibold text-[#111111]">{file().name}</div>
              <div class="text-xs text-[#36671b] tabular-nums">{formatCvFileSize(file().size)}</div>
            </div>
            <button
              type="button"
              onClick={() => props.state.clearSelectedFile()}
              class="shrink-0 cursor-pointer rounded-full border border-stone-300 bg-white px-3 py-1 text-xs font-semibold text-[#111111] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
            >
              {t(COPY.careers.cvRemove)}
            </button>
          </div>
        )}
      </Show>
    </div>
  );
}
