import type { FrameContext, SeasonalThemeRenderer, ViewportState } from "../types";

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  trail: Array<{ x: number; y: number }>;
}

interface BurstSpark {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

// Rich saturated hues that read clearly on both light (#eeeeee/#ffffff) and dark sections
const FIREWORK_COLORS = [
  "#e11d48", // vibrant coral-rose
  "#d97706", // warm gold
  "#9333ea", // royal violet
  "#0ea5e9", // mediterranean sky
  "#56ab29", // brand green
  "#ea580c", // sunset orange
] as const;

const MAX_SPARKS = 260;

function launchFireworkRocket(rockets: Rocket[], viewport: ViewportState, x?: number): void {
  if (rockets.length >= 4) return;
  const startX = x ?? viewport.width * (0.12 + Math.random() * 0.76);
  const targetY = viewport.height * (0.14 + Math.random() * 0.34);
  const color = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)]!;
  rockets.push({
    x: startX,
    y: viewport.height + 6,
    vx: (Math.random() - 0.5) * 45,
    vy: -(360 + Math.random() * 140),
    targetY,
    color,
    trail: [],
  });
}

function explodeFireworkRocket(params: {
  sparks: BurstSpark[];
  viewport: ViewportState;
  x: number;
  y: number;
  primaryColor: string;
}): void {
  const { sparks, viewport, x, y, primaryColor } = params;
  const secondaryColor =
    Math.random() < 0.45
      ? "#f59e0b"
      : FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)]!;
  const count = Math.max(
    14,
    Math.round((viewport.isCompact ? 24 : 36) * Math.sqrt(viewport.densityScale)),
  );

  for (let i = 0; i < count; i++) {
    if (sparks.length >= MAX_SPARKS) break;
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
    const speed = 55 + Math.random() * 115;
    sparks.push({
      x,
      y,
      prevX: x,
      prevY: y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      color: i % 3 === 0 ? secondaryColor : primaryColor,
      size: 1.8 + Math.random() * 1.8,
      life: 0,
      maxLife: 0.9 + Math.random() * 0.65,
    });
  }
}

function shouldLaunchPointerRocket(
  pointer: FrameContext["pointer"],
  viewportHeight: number,
  cooldown: number,
): boolean {
  return pointer.active && cooldown <= 0 && pointer.vy < -320 && pointer.y > viewportHeight * 0.55;
}

function advanceFireworkRockets(params: {
  rockets: Rocket[];
  sparks: BurstSpark[];
  viewport: ViewportState;
  dt: number;
}): void {
  const { rockets, sparks, viewport, dt } = params;
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i]!;
    r.trail.push({ x: r.x, y: r.y });
    if (r.trail.length > 8) r.trail.shift();

    r.vy += 170 * dt;
    r.x += r.vx * dt;
    r.y += r.vy * dt;

    if (r.y <= r.targetY || r.vy >= -40) {
      explodeFireworkRocket({ sparks, viewport, x: r.x, y: r.y, primaryColor: r.color });
      rockets.splice(i, 1);
    }
  }
}

function advanceBurstSparks(sparks: BurstSpark[], dt: number): void {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]!;
    s.life += dt;
    if (s.life >= s.maxLife) {
      sparks.splice(i, 1);
      continue;
    }
    s.prevX = s.x;
    s.prevY = s.y;
    s.vx *= Math.pow(0.18, dt);
    s.vy *= Math.pow(0.24, dt);
    s.vy += 95 * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }
}

function drawFireworkRockets(ctx: CanvasRenderingContext2D, rockets: readonly Rocket[]): void {
  for (let i = 0; i < rockets.length; i++) {
    const r = rockets[i]!;
    if (r.trail.length < 2) continue;
    ctx.save();
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.moveTo(r.trail[0]!.x, r.trail[0]!.y);
    for (let t = 1; t < r.trail.length; t++) {
      ctx.lineTo(r.trail[t]!.x, r.trail[t]!.y);
    }
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(r.x, r.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawBurstSparks(ctx: CanvasRenderingContext2D, sparks: readonly BurstSpark[]): void {
  for (let i = 0; i < sparks.length; i++) {
    const s = sparks[i]!;
    const progress = s.life / s.maxLife;
    const alpha = (1 - progress) * (1 - progress * 0.4);

    ctx.save();
    ctx.globalAlpha = alpha * 0.9;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.size;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(s.prevX, s.prevY);
    ctx.lineTo(s.x, s.y);
    ctx.stroke();

    // Crisp glowing tip
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size * 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function createFerragostoTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  let viewport = { ...initialViewport };
  const rockets: Rocket[] = [];
  const sparks: BurstSpark[] = [];

  let launchCooldown = 0.6;
  let pointerLaunchCooldown = 0;

  return {
    resize(nextViewport) {
      viewport = { ...nextViewport };
    },

    update(frame: FrameContext) {
      const { dt, pointer } = frame;

      launchCooldown -= dt;
      if (launchCooldown <= 0) {
        launchFireworkRocket(rockets, viewport);
        launchCooldown = viewport.isCompact ? 2.2 + Math.random() * 1.8 : 1.5 + Math.random() * 1.6;
      }

      if (pointerLaunchCooldown > 0) {
        pointerLaunchCooldown -= dt;
      }

      // Sweeping the pointer upward near the bottom launches an interactive firework
      if (shouldLaunchPointerRocket(pointer, viewport.height, pointerLaunchCooldown)) {
        launchFireworkRocket(rockets, viewport, pointer.x);
        pointerLaunchCooldown = 0.7;
      }

      advanceFireworkRockets({ rockets, sparks, viewport, dt });
      advanceBurstSparks(sparks, dt);
    },

    draw(frame: FrameContext) {
      const { ctx } = frame;
      drawFireworkRockets(ctx, rockets);
      drawBurstSparks(ctx, sparks);
    },
  };
}
