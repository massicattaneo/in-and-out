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

export function createCanvasOverlayEngine(
  themeId: SeasonalThemeId,
  createRenderer: (viewport: ViewportState) => SeasonalThemeRenderer,
  options: CanvasOverlayEngineOptions = {},
): OverlayController {
  const respectReducedMotion = options.respectReducedMotion ?? true;
  const host = options.host;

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

  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) {
    return { destroy() {} };
  }

  (host ?? document.body).appendChild(canvas);

  const getStageWidth = () => {
    if (host) {
      return Math.max(1, host.clientWidth || Math.round(host.getBoundingClientRect().width));
    }
    return document.documentElement.clientWidth || window.innerWidth;
  };

  const getStageHeight = () => {
    if (host) {
      return Math.max(1, host.clientHeight || Math.round(host.getBoundingClientRect().height));
    }
    return window.innerHeight;
  };

  const getDensityScale = (height: number) =>
    host ? Math.max(0.35, Math.min(1, height / BANNER_REFERENCE_HEIGHT_PX)) : 1;

  const initialWidth = getStageWidth();
  const initialHeight = getStageHeight();
  const viewport: ViewportState = {
    width: initialWidth,
    height: initialHeight,
    isCompact: initialWidth < COMPACT_BREAKPOINT_PX,
    densityScale: getDensityScale(initialHeight),
  };

  let dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

  const syncCanvasSize = () => {
    viewport.width = getStageWidth();
    viewport.height = getStageHeight();
    viewport.isCompact = viewport.width < COMPACT_BREAKPOINT_PX;
    viewport.densityScale = getDensityScale(viewport.height);
    dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

    if (!host) {
      canvas.style.height = `${viewport.height}px`;
    }
    canvas.width = Math.max(1, Math.round(viewport.width * dpr));
    canvas.height = Math.max(1, Math.round(viewport.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  syncCanvasSize();
  const renderer = createRenderer({ ...viewport });

  const pointer: PointerState = {
    x: -9999,
    y: -9999,
    vx: 0,
    vy: 0,
    active: false,
  };

  let lastPointerTime = 0;
  let rafId = 0;
  let lastFrameTime = 0;
  let elapsed = 0;
  let destroyed = false;
  let resizeTimer: number | undefined;

  const isOffscreen = () => {
    if (host) {
      if (!host.isConnected) return true;
      const rect = host.getBoundingClientRect();
      return rect.bottom < -40 || rect.top > window.innerHeight + 40;
    }
    return window.scrollY > viewport.height + 40;
  };

  const onPointerMove = (event: PointerEvent) => {
    let localX: number;
    let localY: number;

    if (host) {
      const rect = host.getBoundingClientRect();
      localX = event.clientX - rect.left;
      localY = event.clientY - rect.top;
    } else {
      localX = event.pageX;
      localY = event.pageY;
    }

    if (localX < 0 || localX > viewport.width || localY < 0 || localY > viewport.height) {
      pointer.active = false;
      pointer.vx = 0;
      pointer.vy = 0;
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

  const onPointerLeave = () => {
    pointer.active = false;
    pointer.vx = 0;
    pointer.vy = 0;
  };

  const stopLoop = () => {
    if (rafId !== 0) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const tick = (now: number) => {
    if (destroyed) return;
    if (document.hidden || isOffscreen()) {
      rafId = 0;
      return;
    }

    const rawDt = lastFrameTime === 0 ? 1 / 60 : (now - lastFrameTime) / 1000;
    lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), MAX_DT_SECONDS);
    elapsed += dt;

    // Decay pointer velocity smoothly between move events
    pointer.vx *= 0.88;
    pointer.vy *= 0.88;

    ctx.clearRect(0, 0, viewport.width, viewport.height);

    const frame = {
      ctx,
      dt,
      elapsed,
      viewport,
      pointer,
      scrollDeltaY: 0,
    };

    renderer.update(frame);
    renderer.draw(frame);

    rafId = window.requestAnimationFrame(tick);
  };

  const startLoop = () => {
    if (destroyed || document.hidden || isOffscreen() || rafId !== 0) return;
    lastFrameTime = 0;
    rafId = window.requestAnimationFrame(tick);
  };

  const onScroll = () => {
    if (isOffscreen()) {
      stopLoop();
    } else {
      startLoop();
    }
  };

  const onResize = () => {
    if (resizeTimer !== undefined) {
      window.clearTimeout(resizeTimer);
    }
    resizeTimer = window.setTimeout(() => {
      if (destroyed) return;
      syncCanvasSize();
      renderer.resize({ ...viewport });
      if (!isOffscreen()) {
        startLoop();
      }
    }, 120);
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      stopLoop();
    } else {
      startLoop();
    }
  };

  const motionQuery =
    respectReducedMotion && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  const onMotionChange = (event: MediaQueryListEvent) => {
    if (event.matches) {
      destroy();
    }
  };

  const hostResizeObserver =
    host && typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => {
          onResize();
        })
      : null;

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    stopLoop();
    if (resizeTimer !== undefined) {
      window.clearTimeout(resizeTimer);
    }
    hostResizeObserver?.disconnect();
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerleave", onPointerLeave);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    motionQuery?.removeEventListener("change", onMotionChange);
    renderer.destroy?.();
    canvas.remove();
  };

  if (host && hostResizeObserver) {
    hostResizeObserver.observe(host);
  }
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerleave", onPointerLeave, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  motionQuery?.addEventListener("change", onMotionChange);

  // Trigger graceful fade-in after canvas is in the DOM
  window.requestAnimationFrame(() => {
    if (!destroyed) {
      canvas.style.opacity = "1";
    }
  });

  startLoop();

  return { destroy };
}
