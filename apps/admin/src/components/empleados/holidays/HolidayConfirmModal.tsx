import { describeConfirmAction, type HolidayConfirmAction } from "./holidayBalanceFormat";

export interface HolidayConfirmModalProps {
  action: HolidayConfirmAction;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function HolidayConfirmModal(props: HolidayConfirmModalProps) {
  const details = () => describeConfirmAction(props.action);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirmar acción"
      class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div class="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-5 shadow-xl">
        <h3 class="text-base font-semibold text-stone-900">{details().title}</h3>
        <p class="mt-2 text-xs text-stone-600">{details().message}</p>

        <div class="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={props.busy}
            onClick={() => props.onConfirm()}
            class={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
              details().confirmTone === "approve"
                ? "bg-[#56ab29] hover:bg-[#499522]"
                : "bg-rose-600 hover:bg-rose-700"
            }`}
          >
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
}
