import { createEffect, createSignal, Show } from "solid-js";
import { DesktopModal } from "./DesktopModal";

export {
  CompletePayBonusModal,
  UseCreditBonusModal,
  type CompletePayBonusModalProps,
  type UseCreditBonusModalProps,
} from "./ClientBonusActionModals";
export { GiftOrderToClientModal, type GiftOrderToClientModalProps } from "./GiftOrderToClientModal";

export interface ConfirmActionDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmActionDialog(props: ConfirmActionDialogProps) {
  return (
    <DesktopModal
      open={props.open}
      titleId="confirm-action-dialog-title"
      title={props.title}
      busy={props.busy}
      maxWidthClass="max-w-sm"
      onClose={() => props.onClose()}
    >
      <div class="p-5">
        <p class="text-sm text-stone-700">{props.message}</p>
        <Show when={props.error}>
          {(err) => (
            <p
              role="alert"
              class="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {err()}
            </p>
          )}
        </Show>
        <div class="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={props.busy}
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={props.busy}
            onClick={() => props.onConfirm()}
            class={`cursor-pointer rounded-lg px-4 py-1.5 text-xs font-semibold text-white transition disabled:opacity-50 ${
              props.danger ? "bg-rose-600 hover:bg-rose-700" : "bg-[#56ab29] hover:bg-[#499322]"
            }`}
          >
            {props.busy ? "Procesando..." : (props.confirmLabel ?? "Confirmar")}
          </button>
        </div>
      </div>
    </DesktopModal>
  );
}

export interface PromptCodeDialogProps {
  open: boolean;
  title: string;
  message: string;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (code: string) => void;
}

export function PromptCodeDialog(props: PromptCodeDialogProps) {
  const [code, setCode] = createSignal("");

  createEffect(() => {
    if (props.open) setCode("");
  });

  return (
    <DesktopModal
      open={props.open}
      titleId="prompt-code-dialog-title"
      title={props.title}
      busy={props.busy}
      maxWidthClass="max-w-sm"
      onClose={() => props.onClose()}
    >
      <form
        class="p-5"
        onSubmit={(e) => {
          e.preventDefault();
          props.onSubmit(code().trim());
        }}
      >
        <p class="text-sm text-stone-700">{props.message}</p>
        <input
          type="password"
          aria-label="Código"
          value={code()}
          onInput={(e) => setCode(e.currentTarget.value)}
          disabled={props.busy}
          autofocus
          class="mt-3 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
        <Show when={props.error}>
          {(err) => (
            <p
              role="alert"
              class="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {err()}
            </p>
          )}
        </Show>
        <div class="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={props.busy}
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={props.busy}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:opacity-50"
          >
            {props.busy ? "Verificando..." : "Confirmar"}
          </button>
        </div>
      </form>
    </DesktopModal>
  );
}
