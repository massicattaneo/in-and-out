import type { SeasonalThemeId } from "./resolveTheme";
import type { PointerState, SeasonalThemeRenderer, ViewportState } from "./types";

const MAX_DPR = 2;
const MAX_DT_SECONDS = 0.05;
const COMPACT_BREAKPOINT_PX = 768;
const BANNER_REFERENCE_HEIGHT_PX = 760;

export interface OverlayController {
  destroy(): void;
}

export interface CanvasOverlayEngineOptions {
  respectReducedMotion?: boolean;
  host?: HTMLElement;
}

interface AnimationLoop {
  start(): void;
  stop(): void;
  markDestroyed(): void;
  isDestroyed(): boolean;
}

interface PointerTracker {
  pointer: PointerState;
  onPointerMove: (event: PointerEvent) => void;
  onPointerLeave: () => void;
}

function createOverlayCanvas(themeId: SeasonalThemeId, host?: HTMLElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "print:hidden";
  canvas.dataset.seasonalOverlay = themeId;
  Object.assign(canvas.style, {
    position: "absolute",
    top: "0",
    left: "0",
    width: "100%",
    height: host ? "100%" : `${window.innerHeight}px`,
    pointerEvents: "none",
    zIndex: host ? "20" : "30",
    opacity: "0",
    transition: "opacity 600ms ease-out",
  });
  return canvas;
}

function measureStageWidth(host?: HTMLElement): number {
  if (host) {
    return Math.max(1, host.clientWidth || Math.round(host.getBoundingClientRect().width));
  }
  return document.documentElement.clientWidth || window.innerWidth;
}

function measureStageHeight(host?: HTMLElement): number {
  if (host) {
    return Math.max(1, host.clientHeight || Math.round(host.getBoundingClientRect().height));
  }
  return window.innerHeight;
}

function computeDensityScale(height: number, host?: HTMLElement): number {
  return host ? Math.max(0.35, Math.min(1, height / BANNER_REFERENCE_HEIGHT_PX)) : 1;
}

function syncCanvasViewport(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  viewport: ViewportState,
  host?: HTMLElement,
): void {
  viewport.width = measureStageWidth(host);
  viewport.height = measureStageHeight(host);
  viewport.isCompact = viewport.width < COMPACT_BREAKPOINT_PX;
  viewport.densityScale = computeDensityScale(viewport.height, host);
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

  if (!host) {
    canvas.style.height = `${viewport.height}px`;
  }
  canvas.width = Math.max(1, Math.round(viewport.width * dpr));
  canvas.height = Math.max(1, Math.round(viewport.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function isStageOffscreen(viewport: ViewportState, host?: HTMLElement): boolean {
  if (host) {
    if (!host.isConnected) return true;
    const rect = host.getBoundingClientRect();
    return rect.bottom < -40 || rect.top > window.innerHeight + 40;
  }
  return window.scrollY > viewport.height + 40;
}

function resolvePointerCoords(event: PointerEvent, host?: HTMLElement): { x: number; y: number } {
  if (host) {
    const rect = host.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  return { x: event.pageX, y: event.pageY };
}

function isOutsideViewport(x: number, y: number, viewport: ViewportState): boolean {
  return x < 0 || x > viewport.width || y < 0 || y > viewport.height;
}

function createPointerTracker(viewport: ViewportState, host?: HTMLElement): PointerTracker {
  const pointer: PointerState = { x: -9999, y: -9999, vx: 0, vy: 0, active: false };
  let lastPointerTime = 0;

  const resetPointer = () => {
    pointer.active = false;
    pointer.vx = 0;
    pointer.vy = 0;
  };

  const onPointerMove = (event: PointerEvent) => {
    const { x: localX, y: localY } = resolvePointerCoords(event, host);
    if (isOutsideViewport(localX, localY, viewport)) {
      resetPointer();
      return;
    }

    const now = performance.now();
    const dtMs = Math.max(8, now - lastPointerTime);
    if (pointer.active) {
      const nextVx = ((localX - pointer.x) / dtMs) * 1000;
      const nextVy = ((localY - pointer.y) / dtMs) * 1000;
      pointer.vx = pointer.vx * 0.4 + nextVx * 0.6;
      pointer.vy = pointer.vy * 0.4 + nextVy * 0.6;
    } else {
      pointer.vx = 0;
      pointer.vy = 0;
    }
    pointer.x = localX;
    pointer.y = localY;
    pointer.active = true;
    lastPointerTime = now;
  };

  return { pointer, onPointerMove, onPointerLeave: resetPointer };
}

interface AnimationLoopParams {
  ctx: CanvasRenderingContext2D;
  viewport: ViewportState;
  pointer: PointerState;
  renderer: SeasonalThemeRenderer;
  host?: HTMLElement;
}

function createAnimationLoop(params: AnimationLoopParams): AnimationLoop {
  let rafId = 0;
  let lastFrameTime = 0;
  let elapsed = 0;
  let destroyed = false;

  const stop = () => {
    if (rafId !== 0) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const tick = (now: number) => {
    if (destroyed) return;
    if (document.hidden || isStageOffscreen(params.viewport, params.host)) {
      rafId = 0;
      return;
    }

    const rawDt = lastFrameTime === 0 ? 1 / 60 : (now - lastFrameTime) / 1000;
    lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), MAX_DT_SECONDS);
    elapsed += dt;

    // Decay pointer velocity smoothly between move events
    params.pointer.vx *= 0.88;
    params.pointer.vy *= 0.88;

    params.ctx.clearRect(0, 0, params.viewport.width, params.viewport.height);

    const frame = {
      ctx: params.ctx,
      dt,
      elapsed,
      viewport: params.viewport,
      pointer: params.pointer,
      scrollDeltaY: 0,
    };

    params.renderer.update(frame);
    params.renderer.draw(frame);

    rafId = window.requestAnimationFrame(tick);
  };

  const start = () => {
    if (
      destroyed ||
      document.hidden ||
      isStageOffscreen(params.viewport, params.host) ||
      rafId !== 0
    ) {
      return;
    }
    lastFrameTime = 0;
    rafId = window.requestAnimationFrame(tick);
  };

  return {
    start,
    stop,
    markDestroyed: () => {
      destroyed = true;
    },
    isDestroyed: () => destroyed,
  };
}

interface OverlayListenerParams {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  viewport: ViewportState;
  renderer: SeasonalThemeRenderer;
  pointerTracker: PointerTracker;
  loop: AnimationLoop;
  respectReducedMotion: boolean;
  onReducedMotion: () => void;
  host?: HTMLElement;
}

function createDebouncedResizeHandler(params: {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  viewport: ViewportState;
  renderer: SeasonalThemeRenderer;
  loop: AnimationLoop;
  host?: HTMLElement;
}): { onResize: () => void; cancel: () => void } {
  let resizeTimer: number | undefined;

  const cancel = () => {
    if (resizeTimer !== undefined) {
      window.clearTimeout(resizeTimer);
      resizeTimer = undefined;
    }
  };

  const onResize = () => {
    cancel();
    resizeTimer = window.setTimeout(() => {
      if (params.loop.isDestroyed()) return;
      syncCanvasViewport(params.canvas, params.ctx, params.viewport, params.host);
      params.renderer.resize({ ...params.viewport });
      if (!isStageOffscreen(params.viewport, params.host)) {
        params.loop.start();
      }
    }, 120);
  };

  return { onResize, cancel };
}

function attachOverlayListeners(params: OverlayListenerParams): () => void {
  const resize = createDebouncedResizeHandler(params);

  const onScroll = () => {
    if (isStageOffscreen(params.viewport, params.host)) {
      params.loop.stop();
    } else {
      params.loop.start();
    }
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      params.loop.stop();
    } else {
      params.loop.start();
    }
  };

  const motionQuery =
    params.respectReducedMotion && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  const onMotionChange = (event: MediaQueryListEvent) => {
    if (event.matches) {
      params.onReducedMotion();
    }
  };

  const hostResizeObserver =
    params.host && typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => resize.onResize())
      : null;

  if (params.host && hostResizeObserver) {
    hostResizeObserver.observe(params.host);
  }
  window.addEventListener("pointermove", params.pointerTracker.onPointerMove, { passive: true });
  window.addEventListener("pointerleave", params.pointerTracker.onPointerLeave, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", resize.onResize, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  motionQuery?.addEventListener("change", onMotionChange);

  return () => {
    resize.cancel();
    hostResizeObserver?.disconnect();
    window.removeEventListener("pointermove", params.pointerTracker.onPointerMove);
    window.removeEventListener("pointerleave", params.pointerTracker.onPointerLeave);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", resize.onResize);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    motionQuery?.removeEventListener("change", onMotionChange);
  };
}

export function createCanvasOverlayEngine(
  themeId: SeasonalThemeId,
  createRenderer: (viewport: ViewportState) => SeasonalThemeRenderer,
  options: CanvasOverlayEngineOptions = {},
): OverlayController {
  const respectReducedMotion = options.respectReducedMotion ?? true;
  const host = options.host;
  const canvas = createOverlayCanvas(themeId, host);
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) {
    return { destroy() {} };
  }

  (host ?? document.body).appendChild(canvas);

  const initialWidth = measureStageWidth(host);
  const initialHeight = measureStageHeight(host);
  const viewport: ViewportState = {
    width: initialWidth,
    height: initialHeight,
    isCompact: initialWidth < COMPACT_BREAKPOINT_PX,
    densityScale: computeDensityScale(initialHeight, host),
  };

  syncCanvasViewport(canvas, ctx, viewport, host);
  const renderer = createRenderer({ ...viewport });
  const pointerTracker = createPointerTracker(viewport, host);
  const loop = createAnimationLoop({
    ctx,
    viewport,
    pointer: pointerTracker.pointer,
    renderer,
    host,
  });

  const detachListeners = attachOverlayListeners({
    canvas,
    ctx,
    viewport,
    renderer,
    pointerTracker,
    loop,
    respectReducedMotion,
    onReducedMotion: () => destroy(),
    host,
  });

  const destroy = () => {
    if (loop.isDestroyed()) return;
    loop.markDestroyed();
    loop.stop();
    detachListeners();
    renderer.destroy?.();
    canvas.remove();
  };

  // Trigger graceful fade-in after canvas is in the DOM
  window.requestAnimationFrame(() => {
    if (!loop.isDestroyed()) {
      canvas.style.opacity = "1";
    }
  });

  loop.start();

  return { destroy };
}
