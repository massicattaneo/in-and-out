import type {
  CancelBookingInput,
  CancelBookingResponse,
  CustomerBookingSummary,
} from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { createSignal, onCleanup, onMount, Show, type Accessor } from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { COPY, useLocale } from "../i18n";
import { formatDateTime } from "./accountFormatting";

export interface CancelBookingModalProps {
  booking: Accessor<CustomerBookingSummary | null>;
  cancelBooking?: (input: CancelBookingInput) => Promise<CancelBookingResponse>;
  onClose: () => void;
  onBookingCancelled: (bookingId: string) => void;
}

interface CancelBookingDialogProps {
  target: Accessor<CustomerBookingSummary>;
  cancelBooking?: (input: CancelBookingInput) => Promise<CancelBookingResponse>;
  onClose: () => void;
  onBookingCancelled: (bookingId: string) => void;
}

function CancelBookingDialog(props: CancelBookingDialogProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();

  const [cancelReason, setCancelReason] = createSignal("");
  const [cancellingBooking, setCancellingBooking] = createSignal(false);
  const [cancelError, setCancelError] = createSignal<string | null>(null);

  const handleClose = () => {
    if (cancellingBooking()) return;
    props.onClose();
  };

  onMount(() => {
    if (isServer) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !cancellingBooking()) {
        props.onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    onCleanup(() => document.removeEventListener("keydown", handleKeyDown));
  });

  const confirmCancelBooking = async (event: SubmitEvent) => {
    event.preventDefault();
    if (cancellingBooking()) return;

    const cancelMutate = props.cancelBooking ?? platform().apiClient?.booking?.cancel?.mutate;
    if (!cancelMutate) {
      setCancelError(t(COPY.account.cancelErrorNotice));
      return;
    }

    setCancellingBooking(true);
    setCancelError(null);

    try {
      const target = props.target();
      const trimmedReason = cancelReason().trim();
      await cancelMutate({
        bookingId: target.id,
        ...(trimmedReason ? { motivation: trimmedReason } : {}),
      });
      props.onBookingCancelled(target.id);
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : t(COPY.account.cancelErrorNotice));
    } finally {
      setCancellingBooking(false);
    }
  };

  return (
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-booking-modal-title"
    >
      <button
        type="button"
        aria-label={t(COPY.account.cancelKeepButton)}
        onClick={handleClose}
        class="animate-backdrop-in fixed inset-0 cursor-pointer bg-black/60 backdrop-blur-xs"
      />

      <form
        onSubmit={confirmCancelBooking}
        class="animate-fade-up relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl"
      >
        <div class="bg-[#111111] px-6 py-5 text-[#eeeeee]">
          <h3
            id="cancel-booking-modal-title"
            class="font-serif text-xl leading-tight font-normal text-white"
          >
            {t(COPY.account.cancelModalTitle)}
          </h3>
          <p class="mt-1.5 text-xs leading-relaxed text-[#eeeeee]/75">
            {t(COPY.account.cancelModalSubtitle)}
          </p>
        </div>

        <div class="space-y-4 p-6">
          <div class="rounded-2xl border border-stone-200 bg-[#eeeeee]/45 p-3.5">
            <div class="text-sm font-semibold text-[#111111]">
              {props.target().summary || props.target().treatments.join(", ")}
            </div>
            <div class="mt-1 text-xs text-[#555555]">
              {formatDateTime(props.target().start, locale())}
              <Show when={props.target().centerLabel}>{(center) => ` · ${center()}`}</Show>
            </div>
          </div>

          <div>
            <label
              for="cancel-booking-reason"
              class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
            >
              {t(COPY.account.cancelReasonLabel)}
            </label>
            <textarea
              id="cancel-booking-reason"
              rows={3}
              maxLength={500}
              value={cancelReason()}
              onInput={(e) => setCancelReason(e.currentTarget.value)}
              placeholder={t(COPY.account.cancelReasonPlaceholder)}
              disabled={cancellingBooking()}
              class="mt-1.5 w-full resize-none rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm text-[#111111] placeholder:text-[#7d7d7d]/70 focus:border-[#56ab29] focus:outline-none disabled:opacity-60"
            />
          </div>

          <Show when={cancelError()}>
            {(err) => (
              <div class="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {err()}
              </div>
            )}
          </Show>

          <div class="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={cancellingBooking()}
              onClick={handleClose}
              class="px-4 py-2 text-xs font-semibold sm:text-sm"
            >
              {t(COPY.account.cancelKeepButton)}
            </Button>
            <button
              type="submit"
              disabled={cancellingBooking()}
              class="inline-flex cursor-pointer items-center justify-center rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
            >
              {cancellingBooking()
                ? t(COPY.account.cancelCancellingButton)
                : t(COPY.account.cancelConfirmButton)}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function CancelBookingModal(props: CancelBookingModalProps) {
  return (
    <Show when={props.booking()}>
      {(target) => (
        <CancelBookingDialog
          target={target}
          cancelBooking={props.cancelBooking}
          onClose={props.onClose}
          onBookingCancelled={props.onBookingCancelled}
        />
      )}
    </Show>
  );
}
