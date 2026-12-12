import { createMemo, createSignal, Show } from "solid-js";

export interface AdminSaveBarProps {
  formId: string;
  saving: boolean;
  disabled?: boolean;
  label: string;
  savingLabel?: string;
  onReset?: () => void;
  resetLabel?: string;
  error?: string | null;
  success?: string | null;
  maxWidthClass?: string;
}

/**
 * Tracks whether a form's serialized state differs from its last hydrated/saved snapshot.
 */
export function createDirtyTracker(getSnapshot: () => string) {
  const [savedSnapshot, setSavedSnapshot] = createSignal("");
  const isDirty = createMemo(() => getSnapshot() !== savedSnapshot());
  const markClean = () => {
    setSavedSnapshot(getSnapshot());
  };
  return { isDirty, markClean };
}

/**
 * White bottom bar pinned to the bottom of an admin detail pane or page,
 * keeping the primary submit button and save feedback always visible.
 */
export function AdminSaveBar(props: AdminSaveBarProps) {
  return (
    <div class="shrink-0 border-t border-stone-200 bg-white px-4 py-3 shadow-[0_-2px_10px_rgba(0,0,0,0.04)] md:px-6">
      <div
        class={`mx-auto flex flex-wrap items-center justify-between gap-3 ${
          props.maxWidthClass ?? "max-w-3xl"
        }`}
      >
        <div class="min-w-0 flex-1">
          <Show when={props.error}>
            {(err) => (
              <p
                role="alert"
                class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700"
              >
                {err()}
              </p>
            )}
          </Show>
          <Show when={!props.error && props.success}>
            {(msg) => (
              <p
                role="status"
                class="rounded-xl border border-[#56ab29]/30 bg-[#f2f9ee] px-3 py-1.5 text-xs font-medium text-[#36671b]"
              >
                {msg()}
              </p>
            )}
          </Show>
        </div>

        <div class="flex shrink-0 items-center gap-2">
          <Show when={props.onReset}>
            {(onReset) => (
              <button
                type="button"
                disabled={props.saving || props.disabled}
                onClick={() => onReset()()}
                class="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-semibold tracking-wider text-stone-700 uppercase transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {props.resetLabel ?? "Deshacer cambios"}
              </button>
            )}
          </Show>

          <button
            type="submit"
            form={props.formId}
            disabled={props.saving || props.disabled}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.saving ? (props.savingLabel ?? "Guardando...") : props.label}
          </button>
        </div>
      </div>
    </div>
  );
}
