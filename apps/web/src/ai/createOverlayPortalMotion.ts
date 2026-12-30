import { createEffect, createSignal, onCleanup, onMount, type Accessor, type JSX } from "solid-js";

export interface PortalOrigin {
  x: string;
  y: string;
}

export interface CreateOverlayPortalMotionParams {
  isOpen: Accessor<boolean>;
  pathname: Accessor<string>;
  onClose: () => void;
  onExited: () => void;
  onEntered: () => void;
}

const DEFAULT_PORTAL_ORIGIN: PortalOrigin = { x: "82%", y: "2.25rem" };
const BACKDROP_GRADIENT =
  "radial-gradient(ellipse 68% 48% at 90% 10%, rgba(255,255,255,0.78), transparent 58%), radial-gradient(ellipse 52% 42% at 12% 16%, rgba(255,255,255,0.52), transparent 62%), radial-gradient(ellipse 55% 45% at 86% 96%, rgba(86,171,41,0.2), transparent 68%), linear-gradient(128deg, #f3f9f0 0%, #e4f1de 44%, #d1e6c8 80%, #c0dbb4 100%)";

export interface TriggerViewportRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export function resolvePortalOriginFromRect(
  rect: TriggerViewportRect,
  viewport: ViewportSize,
): PortalOrigin | null {
  if (rect.width <= 0 || rect.height <= 0 || viewport.width <= 0 || viewport.height <= 0) {
    return null;
  }
  if (
    rect.bottom <= 0 ||
    rect.top >= viewport.height ||
    rect.right <= 0 ||
    rect.left >= viewport.width
  ) {
    return null;
  }
  const centerX = Math.max(0, Math.min(viewport.width, Math.round(rect.left + rect.width / 2)));
  const centerY = Math.max(0, Math.min(viewport.height, Math.round(rect.top + rect.height / 2)));
  return {
    x: `${centerX}px`,
    y: `${centerY}px`,
  };
}

function measureTriggerOrigin(): PortalOrigin | null {
  if (typeof document === "undefined" || typeof window === "undefined") return null;
  const trigger = document.querySelector<HTMLElement>('header button[aria-label="AI Mode"]');
  if (!trigger) return null;
  return resolvePortalOriginFromRect(trigger.getBoundingClientRect(), {
    width: window.innerWidth,
    height: window.innerHeight,
  });
}

export function buildOverlayBackdropStyle(params: {
  entered: boolean;
  reducedMotion: boolean;
  origin: PortalOrigin;
}): JSX.CSSProperties {
  const { entered, reducedMotion, origin } = params;
  // 150vmax strictly exceeds sqrt(W^2 + H^2) <= sqrt(2) * vmax for any in-viewport origin and aspect ratio.
  const clipPath = reducedMotion
    ? undefined
    : entered
      ? `circle(150vmax at ${origin.x} ${origin.y})`
      : `circle(0vmax at ${origin.x} ${origin.y})`;
  const transition = reducedMotion
    ? "opacity 120ms ease"
    : entered
      ? "clip-path 480ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease-out"
      : "clip-path 380ms cubic-bezier(0.4, 0, 0.2, 1), opacity 280ms ease-in 80ms";

  return {
    "background-image": BACKDROP_GRADIENT,
    "clip-path": clipPath,
    opacity: entered ? "1" : "0",
    transition,
    "will-change": "clip-path, opacity",
  };
}

export function buildOverlayContentStyle(params: {
  entered: boolean;
  reducedMotion: boolean;
}): JSX.CSSProperties {
  const { entered, reducedMotion } = params;
  const transform = reducedMotion
    ? undefined
    : entered
      ? "translate3d(0, 0, 0) scale(1)"
      : "translate3d(0, 14px, 0) scale(0.985)";
  const transition = reducedMotion
    ? "opacity 120ms ease"
    : entered
      ? "transform 440ms cubic-bezier(0.22, 1, 0.36, 1) 60ms, opacity 320ms ease-out 60ms"
      : "transform 260ms cubic-bezier(0.4, 0, 1, 1), opacity 200ms ease-in";

  return {
    transform,
    opacity: entered ? "1" : "0",
    transition,
  };
}

function registerRouteCloseEffect(params: {
  isOpen: Accessor<boolean>;
  pathname: Accessor<string>;
  onClose: () => void;
}): () => void {
  let lastPathname = params.pathname();
  let ignoreNextLocaleNav = false;

  createEffect(() => {
    const currentPath = params.pathname();
    if (currentPath === lastPathname) return;
    lastPathname = currentPath;
    if (ignoreNextLocaleNav) {
      ignoreNextLocaleNav = false;
      return;
    }
    if (params.isOpen()) {
      params.onClose();
    }
  });

  return () => {
    ignoreNextLocaleNav = true;
  };
}

function registerOverlayMountEffects(params: {
  isOpen: Accessor<boolean>;
  onClose: () => void;
  onReducedMotionDetected: (matches: boolean) => void;
  onSyncOrigin: () => void;
}): void {
  onMount(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    // Lock <html> rather than <body> so <body> does not become a scroll container and detach sticky headers.
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    params.onReducedMotionDetected(
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
    );
    params.onSyncOrigin();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && params.isOpen()) {
        params.onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    onCleanup(() => {
      document.documentElement.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    });
  });
}

function registerPortalTransitionEffect(params: {
  isOpen: Accessor<boolean>;
  reducedMotion: Accessor<boolean>;
  onSyncOrigin: () => void;
  setEntered: (value: boolean) => void;
  onEntered: () => void;
  onExited: () => void;
}): void {
  let exitTimer: number | undefined;

  onCleanup(() => {
    if (typeof window !== "undefined" && exitTimer !== undefined) {
      window.clearTimeout(exitTimer);
    }
  });

  createEffect(() => {
    if (typeof window === "undefined") return;
    if (params.isOpen()) {
      if (exitTimer !== undefined) {
        window.clearTimeout(exitTimer);
        exitTimer = undefined;
      }
      params.onSyncOrigin();
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          params.setEntered(true);
          params.onEntered();
        });
      });
      return;
    }

    params.onSyncOrigin();
    params.setEntered(false);
    const durationMs = params.reducedMotion() ? 60 : 420;
    exitTimer = window.setTimeout(() => {
      params.onExited();
    }, durationMs);
  });
}

export function createOverlayPortalMotion(params: CreateOverlayPortalMotionParams) {
  const [entered, setEntered] = createSignal(false);
  const [portalOrigin, setPortalOrigin] = createSignal<PortalOrigin>(DEFAULT_PORTAL_ORIGIN);
  const [reducedMotion, setReducedMotion] = createSignal(false);

  const syncOrigin = () => {
    setPortalOrigin(measureTriggerOrigin() ?? DEFAULT_PORTAL_ORIGIN);
  };

  registerOverlayMountEffects({
    isOpen: params.isOpen,
    onClose: params.onClose,
    onReducedMotionDetected: setReducedMotion,
    onSyncOrigin: syncOrigin,
  });

  registerPortalTransitionEffect({
    isOpen: params.isOpen,
    reducedMotion,
    onSyncOrigin: syncOrigin,
    setEntered,
    onEntered: params.onEntered,
    onExited: params.onExited,
  });

  const markLocaleNavigation = registerRouteCloseEffect({
    isOpen: params.isOpen,
    pathname: params.pathname,
    onClose: params.onClose,
  });

  return {
    entered,
    portalOrigin,
    reducedMotion,
    markLocaleNavigation,
  };
}
