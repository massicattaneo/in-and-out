import type { AuthSessionUser } from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { onCleanup, onMount, Show, type Accessor } from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { COPY, useLocale } from "../i18n";
import { buildQrCodeUrl } from "../treatmentHelpers";

export interface QrCodeModalProps {
  open: Accessor<boolean>;
  user: Accessor<AuthSessionUser>;
  qrToken: Accessor<string | undefined>;
  onClose: () => void;
}

interface QrCodeDialogProps {
  user: Accessor<AuthSessionUser>;
  qrToken: Accessor<string | undefined>;
  onClose: () => void;
}

function QrCodeDialog(props: QrCodeDialogProps) {
  const { t } = useLocale();
  const platform = useCustomerPlatform();

  onMount(() => {
    if (isServer) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        props.onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    onCleanup(() => document.removeEventListener("keydown", handleKeyDown));
  });

  return (
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-qr-modal-title"
    >
      <button
        type="button"
        aria-label={t(COPY.account.qrCloseButton)}
        onClick={() => props.onClose()}
        class="animate-backdrop-in fixed inset-0 cursor-pointer bg-black/60 backdrop-blur-xs"
      />

      <div class="animate-fade-up relative z-10 w-full max-w-sm overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl">
        <div class="bg-[#111111] px-6 py-5 text-white">
          <h3 id="client-qr-modal-title" class="font-serif text-xl font-normal text-white">
            {t(COPY.account.qrModalTitle)}
          </h3>
          <p class="mt-1.5 text-xs leading-relaxed text-white/75">{t(COPY.account.qrModalDesc)}</p>
        </div>
        <div class="flex flex-col items-center p-6 text-center">
          <div class="rounded-2xl border border-stone-200 bg-[#f7f7f6] p-3">
            <img
              src={buildQrCodeUrl(
                platform().apiBaseUrl,
                props.user().legacyUserId ?? props.user().id,
                props.qrToken(),
              )}
              alt={t(COPY.account.qrModalTitle)}
              width={180}
              height={180}
              class="h-44 w-44 rounded-xl bg-white object-contain"
            />
          </div>
          <p class="mt-3 text-xs font-semibold text-[#111111]">
            {props.user().name} {props.user().surname ?? ""}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => props.onClose()}
            class="mt-5 px-5 py-2 text-xs font-semibold"
          >
            {t(COPY.account.qrCloseButton)}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function QrCodeModal(props: QrCodeModalProps) {
  return (
    <Show when={props.open()}>
      <QrCodeDialog user={props.user} qrToken={props.qrToken} onClose={props.onClose} />
    </Show>
  );
}
