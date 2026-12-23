import type { FrameContext, SeasonalThemeRenderer, ViewportState } from "../types";

interface ShimmerStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  twinklePhase: number;
  twinkleSpeed: number;
  rotation: number;
  spin: number;
  kind: "star" | "diamond";
}

interface TrailSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

// Brand ink (#111111), champagne gold, and brand lime (#d3ff00 / #56ab29)
const LUXURY_COLORS = ["#111111", "#ca8a04", "#eab308", "#56ab29", "#d3ff00"] as const;
const MAX_TRAIL = 36;

function drawSparkle(ctx: CanvasRenderingContext2D, r: number) {
  const inner = r * 0.24;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const dist = i % 2 === 0 ? r : inner;
    const x = Math.cos(a) * dist;
    const y = Math.sin(a) * dist;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function getShimmerStarTargetCount(vp: ViewportState): number {
  const base = vp.isCompact
    ? Math.min(28, Math.round(vp.width / 15))
    : Math.min(56, Math.round(vp.width / 26));
  return Math.max(8, Math.round(base * vp.densityScale));
}

function spawnShimmerStar(viewport: ViewportState, randomY: boolean): ShimmerStar {
  return {
    x: Math.random() * viewport.width,
    y: randomY ? Math.random() * viewport.height : -16 - Math.random() * 60,
    vx: (Math.random() - 0.5) * 10,
    vy: 14 + Math.random() * 22,
    size: 3.5 + Math.random() * 5.5,
    color: LUXURY_COLORS[Math.floor(Math.random() * LUXURY_COLORS.length)]!,
    twinklePhase: Math.random() * Math.PI * 2,
    twinkleSpeed: 2.2 + Math.random() * 2.6,
    rotation: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 1.4,
    kind: Math.random() < 0.65 ? "star" : "diamond",
  };
}

function resizeShimmerStars(stars: ShimmerStar[], viewport: ViewportState): void {
  const target = getShimmerStarTargetCount(viewport);
  if (stars.length < target) {
    while (stars.length < target) stars.push(spawnShimmerStar(viewport, true));
  } else if (stars.length > target) {
    stars.length = target;
  }
}

function wrapShimmerStarX(x: number, width: number): number {
  if (x < -16) return width + 16;
  if (x > width + 16) return -16;
  return x;
}

function advanceShimmerStars(params: {
  stars: ShimmerStar[];
  viewport: ViewportState;
  dt: number;
  scrollDeltaY: number;
}): void {
  const { stars, viewport, dt, scrollDeltaY } = params;
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i]!;
    s.x = wrapShimmerStarX(s.x + s.vx * dt, viewport.width);
    s.y += s.vy * dt - scrollDeltaY * 0.1;
    s.rotation += s.spin * dt;

    if (s.y > viewport.height + 16) {
      stars[i] = spawnShimmerStar(viewport, false);
    } else if (s.y < -70) {
      s.y = viewport.height - 10;
    }
  }
}

function maybeEmitTrailSpark(params: {
  trail: TrailSpark[];
  pointer: FrameContext["pointer"];
  dt: number;
  cooldown: number;
}): number {
  const { trail, pointer, dt } = params;
  const nextCooldown = params.cooldown > 0 ? params.cooldown - dt : params.cooldown;
  const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);
  if (!pointer.active || pointerSpeed <= 110 || nextCooldown > 0 || trail.length >= MAX_TRAIL) {
    return nextCooldown;
  }
  trail.push({
    x: pointer.x + (Math.random() - 0.5) * 10,
    y: pointer.y + (Math.random() - 0.5) * 10,
    vx: (Math.random() - 0.5) * 26,
    vy: 14 + Math.random() * 22,
    size: 3 + Math.random() * 4,
    color: Math.random() < 0.5 ? "#ca8a04" : "#111111",
    life: 0,
    maxLife: 0.5 + Math.random() * 0.35,
  });
  return 0.045;
}

function advanceTrailSparks(trail: TrailSpark[], dt: number): void {
  for (let i = trail.length - 1; i >= 0; i--) {
    const t = trail[i]!;
    t.life += dt;
    if (t.life >= t.maxLife) {
      trail.splice(i, 1);
      continue;
    }
    t.x += t.vx * dt;
    t.y += t.vy * dt;
  }
}

function drawLuxuryBottomBand(ctx: CanvasRenderingContext2D, viewport: ViewportState): void {
  // Subtle luxury obsidian-gold bottom shimmer band
  const band = ctx.createLinearGradient(0, viewport.height - 22, 0, viewport.height);
  band.addColorStop(0, "rgba(17, 17, 17, 0)");
  band.addColorStop(1, "rgba(17, 17, 17, 0.08)");
  ctx.fillStyle = band;
  ctx.fillRect(0, viewport.height - 22, viewport.width, 22);
}

function drawShimmerStar(ctx: CanvasRenderingContext2D, star: ShimmerStar, elapsed: number): void {
  const twinkle =
    0.25 + 0.75 * (Math.sin(elapsed * star.twinkleSpeed + star.twinklePhase) * 0.5 + 0.5);
  ctx.save();
  ctx.globalAlpha = twinkle * 0.85;
  ctx.translate(star.x, star.y);
  ctx.rotate(star.rotation);
  ctx.fillStyle = star.color;
  if (star.color === "#d3ff00") {
    ctx.shadowColor = "rgba(17, 17, 17, 0.35)";
    ctx.shadowBlur = 3;
  }
  if (star.kind === "star") {
    drawSparkle(ctx, star.size);
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -star.size * 0.75);
    ctx.lineTo(star.size * 0.45, 0);
    ctx.lineTo(0, star.size * 0.75);
    ctx.lineTo(-star.size * 0.45, 0);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

function drawTrailSparks(ctx: CanvasRenderingContext2D, trail: readonly TrailSpark[]): void {
  for (let i = 0; i < trail.length; i++) {
    const t = trail[i]!;
    const progress = t.life / t.maxLife;
    ctx.save();
    ctx.globalAlpha = (1 - progress) * 0.85;
    ctx.translate(t.x, t.y);
    ctx.fillStyle = t.color;
    drawSparkle(ctx, t.size * (1 - progress * 0.4));
    ctx.fill();
    ctx.restore();
  }
}

export function createBlackFridayTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  let viewport = { ...initialViewport };
  const trail: TrailSpark[] = [];
  let trailCooldown = 0;
  const stars: ShimmerStar[] = Array.from({ length: getShimmerStarTargetCount(viewport) }, () =>
    spawnShimmerStar(viewport, true),
  );

  return {
    resize(nextViewport) {
      viewport = { ...nextViewport };
      resizeShimmerStars(stars, viewport);
    },

    update(frame: FrameContext) {
      const { dt, pointer, scrollDeltaY } = frame;
      advanceShimmerStars({ stars, viewport, dt, scrollDeltaY });
      trailCooldown = maybeEmitTrailSpark({ trail, pointer, dt, cooldown: trailCooldown });
      advanceTrailSparks(trail, dt);
    },

    draw(frame: FrameContext) {
      const { ctx, elapsed } = frame;
      drawLuxuryBottomBand(ctx, viewport);
      for (let i = 0; i < stars.length; i++) {
        drawShimmerStar(ctx, stars[i]!, elapsed);
      }
      drawTrailSparks(ctx, trail);
    },
  };
}
