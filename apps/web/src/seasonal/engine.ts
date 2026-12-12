import type { SeasonalThemeId } from "./resolveTheme";
import type { PointerState, SeasonalThemeRenderer, ViewportState } from "./types";

const MAX_DPR = 2;
const MAX_DT_SECONDS = 0.05;
const COMPACT_BREAKPOINT_PX = 768;

export interface OverlayController {
  destroy(): void;
}

export function createCanvasOverlayEngine(
  themeId: SeasonalThemeId,
  createRenderer: (viewport: ViewportState) => SeasonalThemeRenderer,
  options: { respectReducedMotion?: boolean } = {},
): OverlayController {
  const respectReducedMotion = options.respectReducedMotion ?? true;

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.seasonalOverlay = themeId;
  Object.assign(canvas.style, {
    position: "absolute",
    top: "0",
    left: "0",
    width: "100%",
    height: `${window.innerHeight}px`,
    pointerEvents: "none",
    zIndex: "30",
    opacity: "0",
    transition: "opacity 600ms ease-out",
  });

  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) {
    return { destroy() {} };
  }

  document.body.appendChild(canvas);

  const getStageWidth = () => document.documentElement.clientWidth || window.innerWidth;

  const viewport: ViewportState = {
    width: getStageWidth(),
    height: window.innerHeight,
    isCompact: getStageWidth() < COMPACT_BREAKPOINT_PX,
  };

  let dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

  const syncCanvasSize = () => {
    viewport.width = getStageWidth();
    viewport.height = window.innerHeight;
    viewport.isCompact = viewport.width < COMPACT_BREAKPOINT_PX;
    dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

    canvas.style.height = `${viewport.height}px`;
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

  const isOffscreen = () => window.scrollY > viewport.height + 40;

  const onPointerMove = (event: PointerEvent) => {
    const docX = event.pageX;
    const docY = event.pageY;

    if (docY < 0 || docY > viewport.height) {
      pointer.active = false;
      pointer.vx = 0;
      pointer.vy = 0;
      return;
    }

    const now = performance.now();
    const dtMs = Math.max(8, now - lastPointerTime);
    if (pointer.active) {
      const nextVx = ((docX - pointer.x) / dtMs) * 1000;
      const nextVy = ((docY - pointer.y) / dtMs) * 1000;
      pointer.vx = pointer.vx * 0.4 + nextVx * 0.6;
      pointer.vy = pointer.vy * 0.4 + nextVy * 0.6;
    } else {
      pointer.vx = 0;
      pointer.vy = 0;
    }
    pointer.x = docX;
    pointer.y = docY;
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

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    stopLoop();
    if (resizeTimer !== undefined) {
      window.clearTimeout(resizeTimer);
    }
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerleave", onPointerLeave);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    motionQuery?.removeEventListener("change", onMotionChange);
    renderer.destroy?.();
    canvas.remove();
  };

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
