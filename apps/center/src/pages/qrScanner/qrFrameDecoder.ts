import jsQR from "jsqr";

export interface NativeBarcodeDetector {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue?: string }>>;
}

interface NativeBarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
}

export function getNativeBarcodeDetector(): NativeBarcodeDetector | null {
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

export function mapCameraErrorMessage(error: unknown): string {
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

async function detectWithNativeDetector(
  video: HTMLVideoElement,
  detector: NativeBarcodeDetector,
): Promise<string | null> {
  try {
    const codes = await detector.detect(video);
    const match = codes.find((item) => typeof item.rawValue === "string" && item.rawValue.trim());
    return match?.rawValue ? match.rawValue.trim() : null;
  } catch {
    // Fall through to canvas decoding if native detector throws on a frame.
    return null;
  }
}

function decodeCanvasFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement): string | null {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: "dontInvert",
  });
  return decoded?.data?.trim() || null;
}

export interface DetectQrFrameParams {
  video: HTMLVideoElement;
  detector: NativeBarcodeDetector | null;
  getCanvas: () => HTMLCanvasElement;
}

export async function detectQrFromVideoFrame(params: DetectQrFrameParams): Promise<string | null> {
  const { video, detector, getCanvas } = params;
  if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
    return null;
  }

  if (detector) {
    const nativeMatch = await detectWithNativeDetector(video, detector);
    if (nativeMatch) return nativeMatch;
  }

  return decodeCanvasFrame(video, getCanvas());
}
