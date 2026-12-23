import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopResolveQrResponse } from "@in-and-out/domain";
import { createEffect, createSignal, Show } from "solid-js";
import { DesktopModal } from "./DesktopModal";
import { createQrCameraScanner, type QrCameraStatus } from "./qrScanner/createQrCameraScanner";

type ResolvedQrTarget = Extract<DesktopResolveQrResponse, { kind: "gift" | "client" }>;

export interface QrScannerModalProps {
  open: boolean;
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onResolved: (result: ResolvedQrTarget) => void;
}

interface QrCameraViewportProps {
  cameraStatus: QrCameraStatus;
  cameraError: string | null;
  onVideoRef: (el: HTMLVideoElement) => void;
  onRetryCamera: () => void;
}

function QrCameraViewport(props: QrCameraViewportProps) {
  return (
    <div class="relative aspect-4/3 w-full overflow-hidden rounded-xl border border-stone-200 bg-stone-950">
      <video
        ref={(el) => props.onVideoRef(el)}
        autoplay
        playsinline
        muted
        class={`h-full w-full object-cover ${props.cameraStatus === "active" ? "opacity-100" : "opacity-0"}`}
      />

      <Show when={props.cameraStatus === "active"}>
        <div class="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div class="h-44 w-44 rounded-2xl border-2 border-[#56ab29]/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.32)]" />
        </div>
      </Show>

      <Show when={props.cameraStatus === "starting"}>
        <div class="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center text-xs text-stone-300">
          <span>Activando cámara...</span>
        </div>
      </Show>

      <Show when={props.cameraStatus === "error" && props.cameraError}>
        {(err) => (
          <div class="absolute inset-0 flex flex-col items-center justify-center gap-2 px-5 text-center">
            <p class="text-xs font-medium text-stone-200">{err()}</p>
            <button
              type="button"
              onClick={() => props.onRetryCamera()}
              class="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20"
            >
              Reintentar cámara
            </button>
          </div>
        )}
      </Show>
    </div>
  );
}

interface QrManualCodeFormProps {
  manualCode: string;
  resolving: boolean;
  onInputRef: (el: HTMLInputElement) => void;
  onInput: (value: string) => void;
  onSubmit: () => void;
}

function QrManualCodeForm(props: QrManualCodeFormProps) {
  return (
    <form
      class="space-y-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        props.onSubmit();
      }}
    >
      <label
        for="qr-manual-code-input"
        class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
      >
        O pega / escanea el código aquí
      </label>
      <div class="flex gap-2">
        <input
          ref={(el) => props.onInputRef(el)}
          id="qr-manual-code-input"
          type="text"
          value={props.manualCode}
          onInput={(e) => props.onInput(e.currentTarget.value)}
          disabled={props.resolving}
          placeholder="URL de regalo, ID de pedido o cliente..."
          class="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={props.resolving || !props.manualCode.trim()}
          class="shrink-0 cursor-pointer rounded-lg bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {props.resolving ? "Buscando..." : "Buscar"}
        </button>
      </div>
    </form>
  );
}

/**
 * Header QR scanner modal supporting camera scanning (`BarcodeDetector` with `jsqr` canvas fallback)
 * and a manual / USB scanner text input fallback.
 */
export function QrScannerModal(props: QrScannerModalProps) {
  const [manualCode, setManualCode] = createSignal("");
  const [resolving, setResolving] = createSignal(false);
  const [resolveError, setResolveError] = createSignal<string | null>(null);

  let manualInputEl: HTMLInputElement | undefined;
  let lastFailedCameraCode = "";

  const resolveCode = async (rawCode: string, source: "camera" | "manual") => {
    const code = rawCode.trim();
    if (!code || resolving()) return;

    setResolving(true);
    setResolveError(null);
    try {
      const result = await props.desktopClient.orders.resolveQr.query({ code });
      if (result.kind === "gift" || result.kind === "client") {
        camera.stopCamera();
        props.onClose();
        props.onResolved(result);
        return;
      }

      if (source === "camera") {
        lastFailedCameraCode = code;
      }
      setResolveError("Código QR no reconocido");
    } catch (err) {
      if (source === "camera") {
        lastFailedCameraCode = code;
      }
      setResolveError(err instanceof Error ? err.message : "No se pudo verificar el código QR.");
    } finally {
      setResolving(false);
    }
  };

  const camera = createQrCameraScanner({
    isResolving: resolving,
    shouldIgnoreCode: (code) => code === lastFailedCameraCode,
    onDetectedCode: (code) => {
      void resolveCode(code, "camera");
    },
  });

  createEffect(() => {
    if (props.open) {
      setManualCode("");
      setResolveError(null);
      camera.clearCameraError();
      lastFailedCameraCode = "";
      void camera.startCamera();
      setTimeout(() => manualInputEl?.focus(), 0);
    } else {
      camera.resetCamera();
    }
  });

  const handleClose = () => {
    if (resolving()) return;
    camera.stopCamera();
    props.onClose();
  };

  return (
    <DesktopModal
      open={props.open}
      titleId="qr-scanner-modal-title"
      title="Escanear código QR"
      subtitle="Tarjetas regalo, recibos de pedido o fichas de cliente"
      busy={resolving()}
      maxWidthClass="max-w-md"
      onClose={handleClose}
    >
      <div class="space-y-4 p-5">
        <QrCameraViewport
          cameraStatus={camera.cameraStatus()}
          cameraError={camera.cameraError()}
          onVideoRef={camera.setVideoElement}
          onRetryCamera={() => void camera.startCamera()}
        />

        <QrManualCodeForm
          manualCode={manualCode()}
          resolving={resolving()}
          onInputRef={(el) => {
            manualInputEl = el;
          }}
          onInput={(value) => {
            setManualCode(value);
            if (resolveError()) setResolveError(null);
          }}
          onSubmit={() => void resolveCode(manualCode(), "manual")}
        />

        <Show when={resolveError()}>
          {(err) => (
            <p
              role="alert"
              class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {err()}
            </p>
          )}
        </Show>
      </div>
    </DesktopModal>
  );
}
