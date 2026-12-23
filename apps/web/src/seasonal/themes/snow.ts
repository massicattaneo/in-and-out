import type { FrameContext, PointerState, SeasonalThemeRenderer, ViewportState } from "../types";
import {
  createSnowbankHeights,
  depositSnowOnBank,
  drawSnowbank,
  getSnowbankBucketIndex,
  relaxAndMeltSnowbank,
  resampleSnowbankHeights,
  scoopSnowbankAt,
} from "./snow/snowbank";
import { createSnowSprites } from "./snow/sprites";

interface Snowflake {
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
  opacity: number;
}

interface SnowPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
}

interface SnowSceneState {
  sprites: HTMLCanvasElement[];
  viewport: ViewportState;
  heights: Float32Array;
  flakes: Snowflake[];
  puffs: SnowPuff[];
  relaxAccumulator: number;
}

interface FlakeLayerSpec {
  sizeMin: number;
  sizeRange: number;
  vyMin: number;
  vyRange: number;
  spinRange: number;
  opacityMin: number;
}

const MAX_PUFFS = 40;

const LAYER_SPECS: Record<0 | 1 | 2, FlakeLayerSpec> = {
  0: { sizeMin: 5, sizeRange: 4, vyMin: 24, vyRange: 14, spinRange: 0.4, opacityMin: 0.58 },
  1: { sizeMin: 8, sizeRange: 5, vyMin: 38, vyRange: 18, spinRange: 1.1, opacityMin: 0.78 },
  2: { sizeMin: 12, sizeRange: 6, vyMin: 54, vyRange: 22, spinRange: 1.1, opacityMin: 0.78 },
};

function getTargetFlakeCount(viewport: ViewportState): number {
  const base = viewport.isCompact
    ? Math.min(48, Math.round(viewport.width / 11))
    : Math.min(95, Math.round(viewport.width / 16));
  return Math.max(16, Math.round(base * viewport.densityScale));
}

function createSnowflake(
  viewport: ViewportState,
  spriteCount: number,
  computeInitialY: (size: number) => number,
): Snowflake {
  const roll = Math.random();
  const layer: 0 | 1 | 2 = roll < 0.45 ? 0 : roll < 0.82 ? 1 : 2;
  const spec = LAYER_SPECS[layer];
  const size = spec.sizeMin + Math.random() * spec.sizeRange;
  const spriteIndex =
    layer === 0 ? Math.floor(Math.random() * 3) : Math.floor(Math.random() * spriteCount);

  return {
    x: Math.random() * viewport.width,
    y: computeInitialY(size),
    vx: 0,
    vy: spec.vyMin + Math.random() * spec.vyRange,
    size,
    layer,
    spriteIndex,
    phase: Math.random() * Math.PI * 2,
    swaySpeed: 0.7 + Math.random() * 0.9,
    swayAmp: 10 + layer * 8 + Math.random() * 10,
    rotation: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * spec.spinRange,
    opacity: spec.opacityMin + Math.random() * 0.2,
  };
}

function spawnInitialFlake(viewport: ViewportState, spriteCount: number): Snowflake {
  return createSnowflake(viewport, spriteCount, () => Math.random() * viewport.height);
}

function spawnFallingFlake(viewport: ViewportState, spriteCount: number): Snowflake {
  return createSnowflake(viewport, spriteCount, (size) => -size - Math.random() * 60);
}

function spawnPuff(puffs: SnowPuff[], x: number, y: number, impulseVx: number): void {
  if (puffs.length >= MAX_PUFFS) return;
  puffs.push({
    x: x + (Math.random() - 0.5) * 14,
    y,
    vx: impulseVx * 0.18 + (Math.random() - 0.5) * 45,
    vy: -(28 + Math.random() * 52),
    size: 2 + Math.random() * 3.5,
    life: 0,
    maxLife: 0.55 + Math.random() * 0.45,
  });
}

function applyPointerWind(
  flake: Snowflake,
  pointer: PointerState,
  pointerSpeed: number,
  dt: number,
): void {
  if (!pointer.active || pointerSpeed <= 40) return;

  const dx = flake.x - pointer.x;
  const dy = flake.y - pointer.y;
  const distSq = dx * dx + dy * dy;
  const radius = 110;
  if (!(distSq < radius * radius && distSq > 1)) return;

  const falloff = 1 - Math.sqrt(distSq) / radius;
  flake.vx += pointer.vx * falloff * 0.08 * dt * 10;
  flake.vy += Math.max(-30, pointer.vy * falloff * 0.04 * dt * 10);
}

function stepSnowflakes(state: SnowSceneState, frame: FrameContext, pointerSpeed: number): void {
  const { dt, elapsed, pointer, scrollDeltaY } = frame;
  const breeze = Math.sin(elapsed * 0.25) * 14 + Math.sin(elapsed * 0.61) * 6;
  const { flakes, heights, viewport, sprites } = state;

  for (let i = 0; i < flakes.length; i++) {
    const f = flakes[i]!;
    const sway = Math.cos(elapsed * f.swaySpeed + f.phase) * f.swayAmp;

    applyPointerWind(f, pointer, pointerSpeed, dt);
    f.vx *= Math.pow(0.25, dt);

    const scrollFactor = 0.08 + f.layer * 0.07;
    f.x += (breeze * (0.45 + f.layer * 0.3) + sway + f.vx) * dt;
    f.y += f.vy * dt - scrollDeltaY * scrollFactor;
    f.rotation += f.spin * dt;

    if (f.x < -24) f.x = viewport.width + 24;
    if (f.x > viewport.width + 24) f.x = -24;

    const bucketIdx = getSnowbankBucketIndex(heights.length, f.x);
    const surfaceY = viewport.height - (heights[bucketIdx] ?? 0);

    if (f.y >= surfaceY) {
      depositSnowOnBank(heights, viewport, f.x, 2.2 + f.layer * 1.6);
      flakes[i] = spawnFallingFlake(viewport, sprites.length);
    } else if (f.y < -90) {
      f.y = viewport.height - 10;
    }
  }
}

function kickSnowbankPuffs(
  state: SnowSceneState,
  pointer: PointerState,
  pointerSpeed: number,
): void {
  if (!pointer.active || pointerSpeed <= 140 || pointer.y <= state.viewport.height - 64) {
    return;
  }

  const scooped = scoopSnowbankAt(state.heights, pointer.x);
  if (!scooped) return;

  for (let p = 0; p < scooped.puffCount; p++) {
    spawnPuff(state.puffs, pointer.x, state.viewport.height - scooped.bankHeight + 2, pointer.vx);
  }
}

function stepSnowPuffs(puffs: SnowPuff[], dt: number): void {
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i]!;
    p.life += dt;
    if (p.life >= p.maxLife) {
      puffs.splice(i, 1);
      continue;
    }
    p.vy += 110 * dt;
    p.vx *= Math.pow(0.35, dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

function resizeSnowScene(state: SnowSceneState, nextViewport: ViewportState): void {
  state.viewport = { ...nextViewport };
  state.heights = resampleSnowbankHeights(state.heights, state.viewport);

  const targetCount = getTargetFlakeCount(state.viewport);
  if (state.flakes.length < targetCount) {
    while (state.flakes.length < targetCount) {
      state.flakes.push(spawnInitialFlake(state.viewport, state.sprites.length));
    }
  } else if (state.flakes.length > targetCount) {
    state.flakes.length = targetCount;
  }
}

function stepSnowScene(state: SnowSceneState, frame: FrameContext): void {
  const pointerSpeed = Math.hypot(frame.pointer.vx, frame.pointer.vy);
  stepSnowflakes(state, frame, pointerSpeed);
  kickSnowbankPuffs(state, frame.pointer, pointerSpeed);
  stepSnowPuffs(state.puffs, frame.dt);

  state.relaxAccumulator += frame.dt;
  if (state.relaxAccumulator >= 0.08) {
    relaxAndMeltSnowbank(state.heights, state.viewport, state.relaxAccumulator);
    state.relaxAccumulator = 0;
  }
}

function drawFallingFlakes(
  ctx: CanvasRenderingContext2D,
  flakes: Snowflake[],
  sprites: HTMLCanvasElement[],
): void {
  for (let i = 0; i < flakes.length; i++) {
    const f = flakes[i]!;
    const sprite = sprites[f.spriteIndex]!;
    ctx.save();
    ctx.globalAlpha = f.opacity;
    ctx.translate(f.x, f.y);
    if (f.spriteIndex >= 3) {
      ctx.rotate(f.rotation);
    }
    const half = f.size * 0.5;
    ctx.drawImage(sprite, -half, -half, f.size, f.size);
    ctx.restore();
  }
}

function drawSnowPuffs(
  ctx: CanvasRenderingContext2D,
  puffs: SnowPuff[],
  puffSprite: HTMLCanvasElement,
): void {
  for (let i = 0; i < puffs.length; i++) {
    const p = puffs[i]!;
    const progress = p.life / p.maxLife;
    ctx.save();
    ctx.globalAlpha = (1 - progress) * 0.85;
    const r = p.size * (1 + progress * 0.4);
    ctx.drawImage(puffSprite, p.x - r, p.y - r, r * 2, r * 2);
    ctx.restore();
  }
}

function drawSnowScene(ctx: CanvasRenderingContext2D, state: SnowSceneState): void {
  drawFallingFlakes(ctx, state.flakes, state.sprites);
  if (state.puffs.length > 0) {
    drawSnowPuffs(ctx, state.puffs, state.sprites[0]!);
  }
  drawSnowbank(ctx, state.heights, state.viewport);
}

export function createSnowTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  const sprites = createSnowSprites();
  const viewport = { ...initialViewport };
  const initialCount = getTargetFlakeCount(viewport);

  const state: SnowSceneState = {
    sprites,
    viewport,
    heights: createSnowbankHeights(viewport.width),
    flakes: Array.from({ length: initialCount }, () => spawnInitialFlake(viewport, sprites.length)),
    puffs: [],
    relaxAccumulator: 0,
  };

  return {
    resize(nextViewport) {
      resizeSnowScene(state, nextViewport);
    },
    update(frame) {
      stepSnowScene(state, frame);
    },
    draw(frame) {
      drawSnowScene(frame.ctx, state);
    },
  };
}
