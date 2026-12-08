import { type JSX, onCleanup, onMount, Show } from "solid-js";

export interface DesktopModalProps {
  open: boolean;
  titleId: string;
  title: string;
  subtitle?: string;
  busy?: boolean;
  maxWidthClass?: string;
  onClose: () => void;
  children: JSX.Element;
}

/** Shared accessible dialog shell for desktop modals with dark header and Escape/backdrop dismiss. */
export function DesktopModal(props: DesktopModalProps) {
  const handleClose = () => {
    if (props.busy) return;
    props.onClose();
  };

  onMount(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && props.open && !props.busy) {
        handleClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    onCleanup(() => document.removeEventListener("keydown", handleKeyDown));
  });

  return (
    <Show when={props.open}>
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby={props.titleId}
      >
        <div
          class="desktop-modal-backdrop fixed inset-0 bg-black/55 backdrop-blur-[1px]"
          aria-hidden="true"
          onClick={handleClose}
        />

        <div
          class={`desktop-modal-panel relative z-10 flex max-h-[90dvh] w-full ${props.maxWidthClass ?? "max-w-lg"} flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl`}
        >
          <div class="flex items-center justify-between gap-3 bg-[#111111] px-5 py-3.5 text-white">
            <div class="min-w-0">
              <h2 id={props.titleId} class="text-sm font-semibold tracking-wide">
                {props.title}
              </h2>
              <Show when={props.subtitle}>
                {(sub) => <p class="truncate text-xs text-stone-400">{sub()}</p>}
              </Show>
            </div>
            <button
              type="button"
              aria-label="Cerrar"
              disabled={props.busy}
              onClick={handleClose}
              class="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-stone-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
            >
              ✕
            </button>
          </div>

          {props.children}
        </div>
      </div>
    </Show>
  );
}
