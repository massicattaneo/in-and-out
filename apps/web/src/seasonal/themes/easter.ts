import type { FrameContext, PointerState, SeasonalThemeRenderer, ViewportState } from "../types";

interface FallingEgg {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spriteIndex: number;
  rotation: number;
  spin: number;
  opacity: number;
}

interface SettledEgg {
  x: number;
  y: number;
  vx: number;
  size: number;
  spriteIndex: number;
  rotation: number;
  opacity: number;
  bounce: number;
}

type EggPattern = "band" | "dots" | "wave";

interface EggSpec {
  base: string;
  accent: string;
  pattern: EggPattern;
}

interface EasterSimulationState {
  viewport: ViewportState;
  sprites: HTMLCanvasElement[];
  falling: FallingEgg[];
  settled: SettledEgg[];
}

interface EggDrawPose {
  x: number;
  y: number;
  size: number;
  rotation: number;
  opacity: number;
}

type SpawnVerticalZone = "viewport" | "above";

const EGG_PALETTE: ReadonlyArray<EggSpec> = [
  { base: "#ddd6fe", accent: "#a855f7", pattern: "dots" }, // lilac
  { base: "#bbf7d0", accent: "#56ab29", pattern: "band" }, // mint + brand green
  { base: "#fed7aa", accent: "#f97316", pattern: "wave" }, // peach
  { base: "#fef08a", accent: "#eab308", pattern: "dots" }, // butter yellow
  { base: "#fbcfe8", accent: "#ec4899", pattern: "band" }, // soft rose
];

const DOT_COORDS: ReadonlyArray<readonly [number, number]> = [
  [-5, -4],
  [4, -5],
  [0, 2],
  [-6, 6],
  [6, 5],
];

function drawEggPath(g: CanvasRenderingContext2D, rx: number, ry: number) {
  g.beginPath();
  g.moveTo(0, -ry);
  g.bezierCurveTo(rx * 0.95, -ry * 0.95, rx * 1.12, ry * 0.35, 0, ry);
  g.bezierCurveTo(-rx * 1.12, ry * 0.35, -rx * 0.95, -ry * 0.95, 0, -ry);
  g.closePath();
}

function drawEggPattern(
  g: CanvasRenderingContext2D,
  accent: string,
  pattern: EggPattern,
  rx: number,
) {
  if (pattern === "band") {
    g.fillStyle = accent;
    g.globalAlpha = 0.55;
    g.fillRect(-rx * 1.2, -3, rx * 2.4, 5);
    g.fillStyle = "rgba(255,255,255,0.7)";
    g.fillRect(-rx * 1.2, 3, rx * 2.4, 2);
    return;
  }

  if (pattern === "dots") {
    g.fillStyle = accent;
    g.globalAlpha = 0.6;
    for (const [dx, dy] of DOT_COORDS) {
      g.beginPath();
      g.arc(dx, dy, 2.2, 0, Math.PI * 2);
      g.fill();
    }
    return;
  }

  g.strokeStyle = accent;
  g.globalAlpha = 0.6;
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(-14, 1);
  g.quadraticCurveTo(-7, -5, 0, 1);
  g.quadraticCurveTo(7, 7, 14, 1);
  g.stroke();
}

function createEggSprite({ base, accent, pattern }: EggSpec): HTMLCanvasElement {
  const dim = 48;
  const c = document.createElement("canvas");
  c.width = dim;
  c.height = dim;
  const g = c.getContext("2d");
  if (!g) return c;

  g.save();
  g.translate(dim / 2, dim / 2);
  g.shadowColor = "rgba(75, 85, 99, 0.24)";
  g.shadowBlur = 5;
  g.shadowOffsetY = 2;

  const rx = 12;
  const ry = 16;
  drawEggPath(g, rx, ry);
  g.fillStyle = base;
  g.fill();

  // Clip interior patterns cleanly inside the egg silhouette
  g.shadowColor = "transparent";
  g.clip();
  drawEggPattern(g, accent, pattern, rx);

  // Soft specular sheen
  g.globalAlpha = 0.55;
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.ellipse(-4.5, -5.5, 3, 5.5, -0.3, 0, Math.PI * 2);
  g.fill();
  g.restore();

  return c;
}

function createEggSprites(): HTMLCanvasElement[] {
  return EGG_PALETTE.map(createEggSprite);
}

function getTargetEggCount(vp: ViewportState): number {
  const base = vp.isCompact
    ? Math.min(14, Math.round(vp.width / 30))
    : Math.min(24, Math.round(vp.width / 56));
  return Math.max(5, Math.round(base * vp.densityScale));
}

function getMaxSettledEggs(vp: ViewportState): number {
  return Math.max(12, Math.round((vp.isCompact ? 28 : 56) * vp.densityScale));
}

function getMaxPileHeight(vp: ViewportState): number {
  return Math.max(14, Math.round((vp.isCompact ? 24 : 36) * Math.sqrt(vp.densityScale)));
}

function spawnFallingEgg(
  viewport: ViewportState,
  spriteCount: number,
  zone: SpawnVerticalZone,
): FallingEgg {
  const size = 18 + Math.random() * 10;
  return {
    x: Math.random() * viewport.width,
    y: zone === "viewport" ? Math.random() * viewport.height : -size - Math.random() * 140,
    vx: (Math.random() - 0.5) * 18,
    vy: 42 + Math.random() * 28,
    size,
    spriteIndex: Math.floor(Math.random() * spriteCount),
    rotation: (Math.random() - 0.5) * 0.7,
    spin: (Math.random() - 0.5) * 1.3,
    opacity: 0.88 + Math.random() * 0.12,
  };
}

function computeRestingY(state: EasterSimulationState, x: number, size: number): number {
  const floorY = state.viewport.height - size * 0.36;
  const minY = state.viewport.height - getMaxPileHeight(state.viewport);
  let bestY = floorY;
  for (let i = 0; i < state.settled.length; i++) {
    const s = state.settled[i]!;
    const dx = Math.abs(x - s.x);
    const minDist = (size + s.size) * 0.35;
    if (dx < minDist) {
      const candidate = s.y - Math.sqrt(Math.max(0, minDist * minDist - dx * dx)) * 0.65;
      if (candidate < bestY) bestY = candidate;
    }
  }
  return Math.max(minY, bestY);
}

function resizeEasterSimulation(state: EasterSimulationState, nextViewport: ViewportState) {
  const prevW = Math.max(1, state.viewport.width);
  const dy = nextViewport.height - state.viewport.height;
  state.viewport = { ...nextViewport };
  const sx = state.viewport.width / prevW;
  for (let i = 0; i < state.settled.length; i++) {
    state.settled[i]!.x *= sx;
    state.settled[i]!.y += dy;
  }
  const target = getTargetEggCount(state.viewport);
  if (state.falling.length < target) {
    while (state.falling.length < target) {
      state.falling.push(spawnFallingEgg(state.viewport, state.sprites.length, "viewport"));
    }
  } else if (state.falling.length > target) {
    state.falling.length = target;
  }
}

function advanceFallingEggs(state: EasterSimulationState, frame: FrameContext) {
  const { dt, scrollDeltaY } = frame;
  const { viewport, falling, settled, sprites } = state;
  const maxSettled = getMaxSettledEggs(viewport);

  for (let i = 0; i < falling.length; i++) {
    const e = falling[i]!;
    e.x += e.vx * dt;
    e.y += e.vy * dt - scrollDeltaY * 0.1;
    e.rotation += e.spin * dt;

    if (e.x < -24) e.x = viewport.width + 24;
    if (e.x > viewport.width + 24) e.x = -24;

    const targetY = computeRestingY(state, e.x, e.size);
    if (e.y < targetY) continue;

    settled.push({
      x: Math.max(e.size * 0.4, Math.min(viewport.width - e.size * 0.4, e.x)),
      y: targetY,
      vx: (Math.random() - 0.5) * 32,
      size: e.size,
      spriteIndex: e.spriteIndex,
      rotation: (Math.random() - 0.5) * 0.8,
      opacity: e.opacity,
      bounce: 1,
    });
    if (settled.length > maxSettled) settled.shift();
    falling[i] = spawnFallingEgg(viewport, sprites.length, "above");
  }
}

function applyPointerNudge(egg: SettledEgg, pointer: PointerState) {
  const dx = egg.x - pointer.x;
  const dy = egg.y - pointer.y;
  if (dx * dx + dy * dy < 44 * 44) {
    egg.vx += pointer.vx * 0.18;
    egg.bounce = Math.max(egg.bounce, 0.55);
  }
}

function advanceSettledEggs(state: EasterSimulationState, frame: FrameContext) {
  const { dt, pointer } = frame;
  const { viewport, settled } = state;
  const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);
  const pointerNearFloor = pointer.active && pointerSpeed > 80 && pointer.y > viewport.height - 72;

  for (let i = 0; i < settled.length; i++) {
    const s = settled[i]!;
    if (s.bounce > 0) s.bounce = Math.max(0, s.bounce - dt * 3.2);
    if (pointerNearFloor) applyPointerNudge(s, pointer);

    if (Math.abs(s.vx) > 0.5) {
      s.x += s.vx * dt;
      s.rotation += (s.vx * dt) / (s.size * 0.45);
      s.vx *= Math.pow(0.08, dt);
      s.x = Math.max(s.size * 0.4, Math.min(viewport.width - s.size * 0.4, s.x));
    }
  }
}

function drawEggPose(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, pose: EggDrawPose) {
  ctx.save();
  ctx.globalAlpha = pose.opacity;
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.rotation);
  const half = pose.size * 0.5;
  ctx.drawImage(sprite, -half, -half, pose.size, pose.size);
  ctx.restore();
}

function drawEasterSimulation(state: EasterSimulationState, ctx: CanvasRenderingContext2D) {
  for (let i = 0; i < state.falling.length; i++) {
    const e = state.falling[i]!;
    drawEggPose(ctx, state.sprites[e.spriteIndex]!, e);
  }

  for (let i = 0; i < state.settled.length; i++) {
    const s = state.settled[i]!;
    const hop = s.bounce > 0 ? Math.sin(s.bounce * Math.PI) * 5 : 0;
    drawEggPose(ctx, state.sprites[s.spriteIndex]!, {
      x: s.x,
      y: s.y - hop,
      size: s.size,
      rotation: s.rotation,
      opacity: s.opacity,
    });
  }
}

export function createEasterTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  const sprites = createEggSprites();
  const viewport = { ...initialViewport };
  const state: EasterSimulationState = {
    viewport,
    sprites,
    falling: Array.from({ length: getTargetEggCount(viewport) }, () =>
      spawnFallingEgg(viewport, sprites.length, "viewport"),
    ),
    settled: [],
  };

  return {
    resize(nextViewport) {
      resizeEasterSimulation(state, nextViewport);
    },
    update(frame) {
      advanceFallingEggs(state, frame);
      advanceSettledEggs(state, frame);
    },
    draw(frame) {
      drawEasterSimulation(state, frame.ctx);
    },
  };
}
