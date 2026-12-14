import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopResolveQrResponse } from "@in-and-out/domain";
import jsQR from "jsqr";
import { createEffect, createSignal, onCleanup, Show } from "solid-js";
import { DesktopModal } from "./DesktopModal";

type ResolvedQrTarget = Extract<DesktopResolveQrResponse, { kind: "gift" | "client" }>;

interface NativeBarcodeDetector {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue?: string }>>;
}

interface NativeBarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
}

function getNativeBarcodeDetector(): NativeBarcodeDetector | null {
  if (typeof window === "undefined") return null;
  const ctor = (window as unknown as { BarcodeDetector?: NativeBarcodeDetectorConstructor })
    .BarcodeDetector;
  if (!ctor) return null;
  try {
    return new ctor({ formats: ["qr_code"] });
  } catch {
    return null;
  }
}

function mapCameraErrorMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Permiso de cámara denegado. Permite el acceso en el navegador o introduce el código manualmente.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No se encontró ninguna cámara disponible. Puedes pegar o escanear el código abajo.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "La cámara está siendo usada por otra aplicación. Puedes introducir el código manualmente.";
  }
  return "No se pudo iniciar la cámara. Puedes pegar o escanear el código manualmente.";
}

export interface QrScannerModalProps {
  open: boolean;
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onResolved: (result: ResolvedQrTarget) => void;
}

const SCAN_INTERVAL_MS = 220;

/**
 * Header QR scanner modal supporting camera scanning (`BarcodeDetector` with `jsqr` canvas fallback)
 * and a manual / USB scanner text input fallback.
 */
export function QrScannerModal(props: QrScannerModalProps) {
  const [manualCode, setManualCode] = createSignal("");
  const [cameraStatus, setCameraStatus] = createSignal<"idle" | "starting" | "active" | "error">(
    "idle",
  );
  const [cameraError, setCameraError] = createSignal<string | null>(null);
  const [resolving, setResolving] = createSignal(false);
  const [resolveError, setResolveError] = createSignal<string | null>(null);

  let videoEl: HTMLVideoElement | undefined;
  let manualInputEl: HTMLInputElement | undefined;
  let canvasEl: HTMLCanvasElement | null = null;
  let activeStream: MediaStream | null = null;
  let rafId: number | null = null;
  let sessionToken = 0;
  let lastScanAt = 0;
  let lastFailedCameraCode = "";

  const stopCamera = () => {
    sessionToken += 1;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (activeStream) {
      for (const track of activeStream.getTracks()) {
        track.stop();
      }
      activeStream = null;
    }
    if (videoEl) {
      videoEl.srcObject = null;
    }
  };

  const resolveCode = async (rawCode: string, source: "camera" | "manual") => {
    const code = rawCode.trim();
    if (!code || resolving()) return;

    setResolving(true);
    setResolveError(null);
    try {
      const result = await props.desktopClient.orders.resolveQr.query({ code });
      if (result.kind === "gift" || result.kind === "client") {
        stopCamera();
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

  const detectFromVideoFrame = async (
    video: HTMLVideoElement,
    detector: NativeBarcodeDetector | null,
  ): Promise<string | null> => {
    if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
      return null;
    }

    if (detector) {
      try {
        const codes = await detector.detect(video);
        const match = codes.find(
          (item) => typeof item.rawValue === "string" && item.rawValue.trim(),
        );
        if (match?.rawValue) {
          return match.rawValue.trim();
        }
      } catch {
        // Fall through to canvas decoding if native detector throws on a frame.
      }
    }

    if (!canvasEl) {
      canvasEl = document.createElement("canvas");
    }
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (canvasEl.width !== width) canvasEl.width = width;
    if (canvasEl.height !== height) canvasEl.height = height;

    const ctx = canvasEl.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: "dontInvert",
    });
    return decoded?.data?.trim() || null;
  };

  const startCamera = async () => {
    stopCamera();
    const currentToken = sessionToken;

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus("error");
      setCameraError(
        "La cámara no está disponible en este navegador. Puedes pegar o escanear el código abajo.",
      );
      return;
    }

    setCameraStatus("starting");
    setCameraError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });

      if (currentToken !== sessionToken) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        return;
      }

      activeStream = stream;
      if (videoEl) {
        videoEl.srcObject = stream;
        await videoEl.play().catch(() => undefined);
      }

      setCameraStatus("active");

      const detector = getNativeBarcodeDetector();
      let scanningFrame = false;

      const tick = (now: number) => {
        if (currentToken !== sessionToken) return;

        if (!scanningFrame && !resolving() && videoEl && now - lastScanAt >= SCAN_INTERVAL_MS) {
          lastScanAt = now;
          scanningFrame = true;
          void detectFromVideoFrame(videoEl, detector)
            .then((detected) => {
              if (currentToken !== sessionToken) return;
              if (detected && detected !== lastFailedCameraCode) {
                void resolveCode(detected, "camera");
              }
            })
            .finally(() => {
              scanningFrame = false;
            });
        }

        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
    } catch (err) {
      if (currentToken !== sessionToken) return;
      setCameraStatus("error");
      setCameraError(mapCameraErrorMessage(err));
    }
  };

  createEffect(() => {
    if (props.open) {
      setManualCode("");
      setResolveError(null);
      setCameraError(null);
      lastFailedCameraCode = "";
      void startCamera();
      setTimeout(() => manualInputEl?.focus(), 0);
    } else {
      stopCamera();
      setCameraStatus("idle");
    }
  });

  onCleanup(() => {
    stopCamera();
  });

  const handleClose = () => {
    if (resolving()) return;
    stopCamera();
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
        <div class="relative aspect-4/3 w-full overflow-hidden rounded-xl border border-stone-200 bg-stone-950">
          <video
            ref={videoEl}
            autoplay
            playsinline
            muted
            class={`h-full w-full object-cover ${cameraStatus() === "active" ? "opacity-100" : "opacity-0"}`}
          />

          <Show when={cameraStatus() === "active"}>
            <div class="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div class="h-44 w-44 rounded-2xl border-2 border-[#56ab29]/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.32)]" />
            </div>
          </Show>

          <Show when={cameraStatus() === "starting"}>
            <div class="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center text-xs text-stone-300">
              <span>Activando cámara...</span>
            </div>
          </Show>

          <Show when={cameraStatus() === "error" && cameraError()}>
            {(err) => (
              <div class="absolute inset-0 flex flex-col items-center justify-center gap-2 px-5 text-center">
                <p class="text-xs font-medium text-stone-200">{err()}</p>
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  class="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20"
                >
                  Reintentar cámara
                </button>
              </div>
            )}
          </Show>
        </div>

        <form
          class="space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            void resolveCode(manualCode(), "manual");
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
              ref={manualInputEl}
              id="qr-manual-code-input"
              type="text"
              value={manualCode()}
              onInput={(e) => {
                setManualCode(e.currentTarget.value);
                if (resolveError()) setResolveError(null);
              }}
              disabled={resolving()}
              placeholder="URL de regalo, ID de pedido o cliente..."
              class="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={resolving() || !manualCode().trim()}
              class="shrink-0 cursor-pointer rounded-lg bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {resolving() ? "Buscando..." : "Buscar"}
            </button>
          </div>
        </form>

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
