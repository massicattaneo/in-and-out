import { createSignal, onCleanup, type Accessor, type Setter } from "solid-js";
import {
  detectQrFromVideoFrame,
  getNativeBarcodeDetector,
  mapCameraErrorMessage,
  type NativeBarcodeDetector,
} from "./qrFrameDecoder";

export type QrCameraStatus = "idle" | "starting" | "active" | "error";

export interface QrCameraScannerParams {
  isResolving: Accessor<boolean>;
  shouldIgnoreCode: (code: string) => boolean;
  onDetectedCode: (code: string) => void;
}

interface CameraSessionState {
  videoEl: HTMLVideoElement | undefined;
  canvasEl: HTMLCanvasElement | null;
  activeStream: MediaStream | null;
  rafId: number | null;
  token: number;
  lastScanAt: number;
}

interface FrameLoopParams {
  session: CameraSessionState;
  expectedToken: number;
  detector: NativeBarcodeDetector | null;
  scanner: QrCameraScannerParams;
}

const SCAN_INTERVAL_MS = 220;
const CAMERA_UNAVAILABLE_MESSAGE =
  "La cámara no está disponible en este navegador. Puedes pegar o escanear el código abajo.";

function stopMediaStream(stream: MediaStream | null) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

function stopCameraSession(session: CameraSessionState) {
  session.token += 1;
  if (session.rafId !== null) {
    cancelAnimationFrame(session.rafId);
    session.rafId = null;
  }
  stopMediaStream(session.activeStream);
  session.activeStream = null;
  if (session.videoEl) {
    session.videoEl.srcObject = null;
  }
}

function getOrCreateCanvas(session: CameraSessionState): HTMLCanvasElement {
  if (!session.canvasEl) {
    session.canvasEl = document.createElement("canvas");
  }
  return session.canvasEl;
}

function startFrameScanLoop(params: FrameLoopParams) {
  const { session, expectedToken, detector, scanner } = params;
  let scanningFrame = false;

  const handleDetected = (detected: string | null) => {
    if (expectedToken !== session.token) return;
    if (detected && !scanner.shouldIgnoreCode(detected)) {
      scanner.onDetectedCode(detected);
    }
  };

  const tick = (now: number) => {
    if (expectedToken !== session.token) return;

    const readyToScan =
      !scanningFrame &&
      !scanner.isResolving() &&
      session.videoEl &&
      now - session.lastScanAt >= SCAN_INTERVAL_MS;

    if (readyToScan && session.videoEl) {
      session.lastScanAt = now;
      scanningFrame = true;
      void detectQrFromVideoFrame({
        video: session.videoEl,
        detector,
        getCanvas: () => getOrCreateCanvas(session),
      })
        .then(handleDetected)
        .finally(() => {
          scanningFrame = false;
        });
    }

    session.rafId = requestAnimationFrame(tick);
  };

  session.rafId = requestAnimationFrame(tick);
}

interface BeginCameraSessionParams {
  session: CameraSessionState;
  scanner: QrCameraScannerParams;
  setCameraStatus: Setter<QrCameraStatus>;
  setCameraError: Setter<string | null>;
}

async function beginCameraSession(params: BeginCameraSessionParams) {
  const { session, scanner, setCameraStatus, setCameraError } = params;
  stopCameraSession(session);
  const currentToken = session.token;

  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    setCameraStatus("error");
    setCameraError(CAMERA_UNAVAILABLE_MESSAGE);
    return;
  }

  setCameraStatus("starting");
  setCameraError(null);

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: false,
    });

    if (currentToken !== session.token) {
      stopMediaStream(stream);
      return;
    }

    session.activeStream = stream;
    if (session.videoEl) {
      session.videoEl.srcObject = stream;
      await session.videoEl.play().catch(() => undefined);
    }

    setCameraStatus("active");
    startFrameScanLoop({
      session,
      expectedToken: currentToken,
      detector: getNativeBarcodeDetector(),
      scanner,
    });
  } catch (err) {
    if (currentToken !== session.token) return;
    setCameraStatus("error");
    setCameraError(mapCameraErrorMessage(err));
  }
}

export function createQrCameraScanner(params: QrCameraScannerParams) {
  const [cameraStatus, setCameraStatus] = createSignal<QrCameraStatus>("idle");
  const [cameraError, setCameraError] = createSignal<string | null>(null);

  const session: CameraSessionState = {
    videoEl: undefined,
    canvasEl: null,
    activeStream: null,
    rafId: null,
    token: 0,
    lastScanAt: 0,
  };

  const stopCamera = () => stopCameraSession(session);

  const startCamera = () =>
    beginCameraSession({
      session,
      scanner: params,
      setCameraStatus,
      setCameraError,
    });

  const resetCamera = () => {
    stopCameraSession(session);
    setCameraStatus("idle");
  };

  const clearCameraError = () => setCameraError(null);

  const setVideoElement = (el: HTMLVideoElement) => {
    session.videoEl = el;
  };

  onCleanup(stopCamera);

  return {
    cameraStatus,
    cameraError,
    startCamera,
    stopCamera,
    resetCamera,
    clearCameraError,
    setVideoElement,
  };
}
