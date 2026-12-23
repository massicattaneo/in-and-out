import type { DeleteCustomerAccountInput, DeleteCustomerAccountResponse } from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { createSignal, onCleanup, onMount, Show, type Accessor } from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { useAuth } from "../authStore";
import { COPY, useLocale } from "../i18n";

export interface DeleteAccountModalProps {
  open: Accessor<boolean>;
  hasUpcomingBookings: Accessor<boolean>;
  deleteAccount?: (input: DeleteCustomerAccountInput) => Promise<DeleteCustomerAccountResponse>;
  onClose: () => void;
  onAccountDeleted: () => void;
  onRefetchOverview: () => void;
}

interface DeleteAccountDialogProps {
  hasUpcomingBookings: Accessor<boolean>;
  deleteAccount?: (input: DeleteCustomerAccountInput) => Promise<DeleteCustomerAccountResponse>;
  onClose: () => void;
  onAccountDeleted: () => void;
  onRefetchOverview: () => void;
}

function DeleteAccountDialog(props: DeleteAccountDialogProps) {
  const { t } = useLocale();
  const auth = useAuth();
  const platform = useCustomerPlatform();

  const [deleteAcknowledged, setDeleteAcknowledged] = createSignal(false);
  const [deletingAccount, setDeletingAccount] = createSignal(false);
  const [deleteError, setDeleteError] = createSignal<string | null>(null);

  const handleClose = () => {
    if (deletingAccount()) return;
    props.onClose();
  };

  onMount(() => {
    if (isServer) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !deletingAccount()) {
        props.onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    onCleanup(() => document.removeEventListener("keydown", handleKeyDown));
  });

  const confirmDeleteAccount = async (event: SubmitEvent) => {
    event.preventDefault();
    if (deletingAccount() || !deleteAcknowledged()) return;

    if (props.hasUpcomingBookings()) {
      setDeleteError(t(COPY.account.deleteBlockedUpcomingDesc));
      return;
    }

    const deleteMutate =
      props.deleteAccount ?? platform().apiClient?.account?.deleteAccount?.mutate;
    if (!deleteMutate) {
      setDeleteError(t(COPY.account.deleteGenericError));
      return;
    }

    setDeletingAccount(true);
    setDeleteError(null);

    try {
      await deleteMutate({ confirm: true });
      props.onClose();
      props.onAccountDeleted();
      await auth.signOut().catch(() => {});
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("future")) {
        setDeleteError(t(COPY.account.deleteBlockedUpcomingDesc));
        props.onRefetchOverview();
      } else {
        setDeleteError(msg || t(COPY.account.deleteGenericError));
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-account-modal-title"
    >
      <button
        type="button"
        aria-label={t(COPY.account.deleteKeepButton)}
        onClick={handleClose}
        class="animate-backdrop-in fixed inset-0 cursor-pointer bg-black/60 backdrop-blur-xs"
      />

      <form
        onSubmit={confirmDeleteAccount}
        class="animate-fade-up relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl"
      >
        <div class="bg-[#111111] px-6 py-5 text-[#eeeeee]">
          <h3
            id="delete-account-modal-title"
            class="font-serif text-xl leading-tight font-normal text-white"
          >
            {t(COPY.account.deleteModalTitle)}
          </h3>
          <p class="mt-1.5 text-xs leading-relaxed text-[#eeeeee]/75">
            {t(COPY.account.deleteModalSubtitle)}
          </p>
        </div>

        <div class="space-y-4 p-6">
          <p class="text-sm leading-relaxed text-[#444444]">{t(COPY.account.deleteModalBody)}</p>

          <label class="flex cursor-pointer items-start gap-3 rounded-2xl border border-stone-200 bg-stone-50 p-3.5 text-xs leading-relaxed text-[#222222]">
            <input
              type="checkbox"
              checked={deleteAcknowledged()}
              disabled={deletingAccount()}
              onChange={(e) => setDeleteAcknowledged(e.currentTarget.checked)}
              class="mt-0.5 h-4 w-4 shrink-0 rounded border-stone-300 accent-rose-600"
            />
            <span>{t(COPY.account.deleteConfirmCheckbox)}</span>
          </label>

          <Show when={deleteError()}>
            {(err) => (
              <div
                role="alert"
                class="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
              >
                {err()}
              </div>
            )}
          </Show>

          <div class="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={deletingAccount()}
              onClick={handleClose}
              class="px-4 py-2 text-xs font-semibold sm:text-sm"
            >
              {t(COPY.account.deleteKeepButton)}
            </Button>
            <button
              type="submit"
              disabled={!deleteAcknowledged() || deletingAccount()}
              class="inline-flex cursor-pointer items-center justify-center rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-55 sm:text-sm"
            >
              {deletingAccount()
                ? t(COPY.account.deleteDeletingButton)
                : t(COPY.account.deleteConfirmButton)}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function DeleteAccountModal(props: DeleteAccountModalProps) {
  return (
    <Show when={props.open()}>
      <DeleteAccountDialog
        hasUpcomingBookings={props.hasUpcomingBookings}
        deleteAccount={props.deleteAccount}
        onClose={props.onClose}
        onAccountDeleted={props.onAccountDeleted}
        onRefetchOverview={props.onRefetchOverview}
      />
    </Show>
  );
}
