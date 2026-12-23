import type { FrameContext, PointerState, SeasonalThemeRenderer, ViewportState } from "../types";

interface SakuraPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  layer: 0 | 1 | 2;
  spriteIndex: number;
  phase: number;
  swaySpeed: number;
  swayAmp: number;
  rotation: number;
  spin: number;
  flipPhase: number;
  flipSpeed: number;
  opacity: number;
}

interface SettledPetal {
  x: number;
  y: number;
  size: number;
  spriteIndex: number;
  rotation: number;
  opacity: number;
}

interface SpringState {
  sprites: HTMLCanvasElement[];
  viewport: ViewportState;
  petals: SakuraPetal[];
  settled: SettledPetal[];
}

function createPetalSprites(): HTMLCanvasElement[] {
  const palettes = [
    ["#fff1f5", "#fbcfe8"],
    ["#ffe4ee", "#f9a8d4"],
    ["#fdf2f8", "#f472b6"],
    ["#ffffff", "#feaeff"],
  ] as const;

  return palettes.map(([light, tint]) => {
    const dim = 40;
    const c = document.createElement("canvas");
    c.width = dim;
    c.height = dim;
    const g = c.getContext("2d");
    if (g) {
      g.save();
      g.translate(dim / 2, dim / 2);
      g.shadowColor = "rgba(190, 24, 93, 0.18)";
      g.shadowBlur = 4;
      g.shadowOffsetY = 1;

      const grad = g.createLinearGradient(0, -13, 0, 13);
      grad.addColorStop(0, light);
      grad.addColorStop(1, tint);
      g.fillStyle = grad;

      // Delicate notched cherry blossom petal
      g.beginPath();
      g.moveTo(0, 12);
      g.bezierCurveTo(-11, 5, -10, -8, -3, -12);
      g.lineTo(0, -8);
      g.lineTo(3, -12);
      g.bezierCurveTo(10, -8, 11, 5, 0, 12);
      g.closePath();
      g.fill();
      g.restore();
    }
    return c;
  });
}

function getTargetPetalCount(vp: ViewportState): number {
  const base = vp.isCompact
    ? Math.min(30, Math.round(vp.width / 15))
    : Math.min(54, Math.round(vp.width / 26));
  return Math.max(10, Math.round(base * vp.densityScale));
}

function getMaxSettledPetals(vp: ViewportState): number {
  return Math.max(18, Math.round((vp.isCompact ? 45 : 95) * vp.densityScale));
}

function spawnSakuraPetal(
  viewport: ViewportState,
  spriteCount: number,
  randomY: boolean,
): SakuraPetal {
  const roll = Math.random();
  const layer: 0 | 1 | 2 = roll < 0.4 ? 0 : roll < 0.8 ? 1 : 2;
  const size = 9 + layer * 4 + Math.random() * 4;
  return {
    x: Math.random() * viewport.width,
    y: randomY ? Math.random() * viewport.height : -size - Math.random() * 80,
    vx: 0,
    vy: 20 + layer * 10 + Math.random() * 12,
    size,
    layer,
    spriteIndex: Math.floor(Math.random() * spriteCount),
    phase: Math.random() * Math.PI * 2,
    swaySpeed: 0.75 + Math.random() * 0.75,
    swayAmp: 22 + layer * 10,
    rotation: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 1.2,
    flipPhase: Math.random() * Math.PI * 2,
    flipSpeed: 1.6 + Math.random() * 1.6,
    opacity: layer === 0 ? 0.58 : 0.82 + Math.random() * 0.16,
  };
}

function resizeSpringState(state: SpringState, nextViewport: ViewportState): void {
  const prevW = Math.max(1, state.viewport.width);
  const dy = nextViewport.height - state.viewport.height;
  state.viewport = { ...nextViewport };
  const sx = state.viewport.width / prevW;
  for (let i = 0; i < state.settled.length; i++) {
    state.settled[i]!.x *= sx;
    state.settled[i]!.y += dy;
  }
  const target = getTargetPetalCount(state.viewport);
  if (state.petals.length < target) {
    while (state.petals.length < target) {
      state.petals.push(spawnSakuraPetal(state.viewport, state.sprites.length, true));
    }
  } else if (state.petals.length > target) {
    state.petals.length = target;
  }
}

function applyPointerGustToPetal(
  petal: SakuraPetal,
  pointer: PointerState,
  pointerSpeed: number,
  dt: number,
): void {
  if (!pointer.active || pointerSpeed <= 40) return;
  const dx = petal.x - pointer.x;
  const dy = petal.y - pointer.y;
  const distSq = dx * dx + dy * dy;
  if (distSq >= 120 * 120 || distSq <= 1) return;
  const falloff = 1 - Math.sqrt(distSq) / 120;
  petal.vx += pointer.vx * falloff * 0.09 * dt * 10;
  petal.vy = Math.max(8, petal.vy + pointer.vy * falloff * 0.03 * dt * 10);
}

function resolvePetalBounds(state: SpringState, index: number, maxSettled: number): void {
  const p = state.petals[index]!;
  const { width, height } = state.viewport;
  if (p.x < -28) p.x = width + 28;
  if (p.x > width + 28) p.x = -28;

  const floorY = height - 6 - Math.random() * 14;
  if (p.y >= height - 6) {
    if (p.layer >= 1) {
      state.settled.push({
        x: Math.max(10, Math.min(width - 10, p.x)),
        y: floorY,
        size: p.size,
        spriteIndex: p.spriteIndex,
        rotation: p.rotation,
        opacity: Math.min(0.92, p.opacity),
      });
      if (state.settled.length > maxSettled) state.settled.shift();
    }
    state.petals[index] = spawnSakuraPetal(state.viewport, state.sprites.length, false);
  } else if (p.y < -90) {
    p.y = height - 14;
  }
}

function sweepSettledPetals(state: SpringState, pointer: PointerState, pointerSpeed: number): void {
  if (!pointer.active || pointerSpeed <= 130 || pointer.y <= state.viewport.height - 64) {
    return;
  }
  for (let i = state.settled.length - 1; i >= 0; i--) {
    const s = state.settled[i]!;
    const dx = s.x - pointer.x;
    const dy = s.y - pointer.y;
    if (dx * dx + dy * dy >= 48 * 48) continue;
    state.settled.splice(i, 1);
    state.petals.push({
      ...spawnSakuraPetal(state.viewport, state.sprites.length, false),
      x: s.x,
      y: s.y - 4,
      vx: pointer.vx * 0.28 + (Math.random() - 0.5) * 50,
      vy: -(32 + Math.random() * 30),
      size: s.size,
      spriteIndex: s.spriteIndex,
      rotation: s.rotation,
    });
    if (state.petals.length > getTargetPetalCount(state.viewport) + 12) {
      state.petals.shift();
    }
  }
}

function updateSpringState(state: SpringState, frame: FrameContext): void {
  const { dt, elapsed, pointer, scrollDeltaY } = frame;
  const breeze = 14 + Math.sin(elapsed * 0.35) * 16;
  const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);
  const maxSettled = getMaxSettledPetals(state.viewport);

  for (let i = 0; i < state.petals.length; i++) {
    const p = state.petals[i]!;
    const sway = Math.sin(elapsed * p.swaySpeed + p.phase) * p.swayAmp;
    applyPointerGustToPetal(p, pointer, pointerSpeed, dt);

    p.vx *= Math.pow(0.28, dt);
    p.x += (breeze * (0.45 + p.layer * 0.25) + sway + p.vx) * dt;
    p.y += p.vy * dt - scrollDeltaY * (0.07 + p.layer * 0.06);
    p.rotation += p.spin * dt;

    resolvePetalBounds(state, i, maxSettled);
  }

  // Pointer gust sweeps settled petals back into the air
  sweepSettledPetals(state, pointer, pointerSpeed);
}

function drawSpringState(state: SpringState, frame: FrameContext): void {
  const { ctx, elapsed } = frame;

  for (let i = 0; i < state.petals.length; i++) {
    const p = state.petals[i]!;
    const sprite = state.sprites[p.spriteIndex]!;
    const flipScale = 0.35 + Math.abs(Math.cos(elapsed * p.flipSpeed + p.flipPhase)) * 0.65;
    ctx.save();
    ctx.globalAlpha = p.opacity;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    ctx.scale(1, flipScale);
    const half = p.size * 0.5;
    ctx.drawImage(sprite, -half, -half, p.size, p.size);
    ctx.restore();
  }

  for (let i = 0; i < state.settled.length; i++) {
    const s = state.settled[i]!;
    const sprite = state.sprites[s.spriteIndex]!;
    ctx.save();
    ctx.globalAlpha = s.opacity;
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rotation);
    ctx.scale(1, 0.52);
    const half = s.size * 0.5;
    ctx.drawImage(sprite, -half, -half, s.size, s.size);
    ctx.restore();
  }
}

export function createSpringTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  const sprites = createPetalSprites();
  const viewport = { ...initialViewport };
  const state: SpringState = {
    sprites,
    viewport,
    settled: [],
    petals: Array.from({ length: getTargetPetalCount(viewport) }, () =>
      spawnSakuraPetal(viewport, sprites.length, true),
    ),
  };

  return {
    resize: (nextViewport) => resizeSpringState(state, nextViewport),
    update: (frame) => updateSpringState(state, frame),
    draw: (frame) => drawSpringState(state, frame),
  };
}
