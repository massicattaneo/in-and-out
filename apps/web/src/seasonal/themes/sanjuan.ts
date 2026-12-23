import type { FrameContext, SeasonalThemeRenderer, ViewportState } from "../types";

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  pulsePhase: number;
  pulseSpeed: number;
  driftPhase: number;
  driftAmp: number;
  hue: number; // 24..48 warm amber-gold
  life: number;
  maxLife: number;
}

function getTargetEmberCount(viewport: ViewportState): number {
  const base = viewport.isCompact
    ? Math.min(34, Math.round(viewport.width / 13))
    : Math.min(68, Math.round(viewport.width / 22));
  return Math.max(12, Math.round(base * viewport.densityScale));
}

function spawnEmber(viewport: ViewportState, randomY: boolean): Ember {
  return {
    x: Math.random() * viewport.width,
    y: randomY ? Math.random() * viewport.height : viewport.height + Math.random() * 30,
    vx: 0,
    vy: -(18 + Math.random() * 34),
    radius: 1.8 + Math.random() * 3.2,
    pulsePhase: Math.random() * Math.PI * 2,
    pulseSpeed: 2.2 + Math.random() * 2.4,
    driftPhase: Math.random() * Math.PI * 2,
    driftAmp: 12 + Math.random() * 18,
    hue: 22 + Math.random() * 28,
    life: randomY ? Math.random() * 6 : 0,
    maxLife: 7 + Math.random() * 6,
  };
}

function applyPointerDraft(ember: Ember, frame: FrameContext, pointerSpeed: number): void {
  const { dt, pointer } = frame;
  if (!pointer.active || pointerSpeed <= 30) return;

  const dx = ember.x - pointer.x;
  const dy = ember.y - pointer.y;
  const distSq = dx * dx + dy * dy;
  if (distSq >= 120 * 120 || distSq <= 1) return;

  const falloff = 1 - Math.sqrt(distSq) / 120;
  ember.vx += pointer.vx * falloff * 0.06 * dt * 10;
  ember.vy += pointer.vy * falloff * 0.03 * dt * 10;
}

function updateEmbers(embers: Ember[], frame: FrameContext, viewport: ViewportState): void {
  const { dt, elapsed, pointer, scrollDeltaY } = frame;
  const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);

  for (let i = 0; i < embers.length; i++) {
    const ember = embers[i]!;
    ember.life += dt;
    const drift = Math.sin(elapsed * 0.9 + ember.driftPhase) * ember.driftAmp;

    applyPointerDraft(ember, frame, pointerSpeed);

    ember.vx *= Math.pow(0.28, dt);
    ember.vy = Math.min(-10, ember.vy);
    ember.x += (drift + ember.vx) * dt;
    ember.y += ember.vy * dt - scrollDeltaY * 0.12;

    if (ember.x < -16) ember.x = viewport.width + 16;
    if (ember.x > viewport.width + 16) ember.x = -16;

    if (ember.y < -20 || ember.life >= ember.maxLife) {
      embers[i] = spawnEmber(viewport, false);
    }
  }
}

function drawBonfireGlow(ctx: CanvasRenderingContext2D, viewport: ViewportState): void {
  // Warm bonfire glow along the very bottom edge
  const glow = ctx.createLinearGradient(0, viewport.height - 34, 0, viewport.height);
  glow.addColorStop(0, "rgba(249, 115, 22, 0)");
  glow.addColorStop(1, "rgba(249, 115, 22, 0.16)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, viewport.height - 34, viewport.width, 34);
}

function drawEmber(ctx: CanvasRenderingContext2D, ember: Ember, elapsed: number): void {
  const lifeRatio = ember.life / ember.maxLife;
  const fade = lifeRatio < 0.12 ? lifeRatio / 0.12 : lifeRatio > 0.75 ? (1 - lifeRatio) / 0.25 : 1;
  const pulse = 0.6 + 0.4 * Math.sin(elapsed * ember.pulseSpeed + ember.pulsePhase);
  const alpha = Math.max(0, fade * pulse);

  const haloRadius = ember.radius * 4.2;
  const grad = ctx.createRadialGradient(ember.x, ember.y, 0, ember.x, ember.y, haloRadius);
  grad.addColorStop(0, `hsla(${ember.hue}, 100%, 62%, ${alpha * 0.95})`);
  grad.addColorStop(0.35, `hsla(${ember.hue - 6}, 95%, 52%, ${alpha * 0.55})`);
  grad.addColorStop(1, `hsla(${ember.hue - 10}, 95%, 48%, 0)`);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(ember.x, ember.y, haloRadius, 0, Math.PI * 2);
  ctx.fill();

  // Bright core so fireflies read clearly on light backgrounds too
  ctx.fillStyle = `hsla(${ember.hue + 8}, 100%, 88%, ${alpha})`;
  ctx.beginPath();
  ctx.arc(ember.x, ember.y, ember.radius * 0.75, 0, Math.PI * 2);
  ctx.fill();
}

export function createSanJuanTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  let viewport = { ...initialViewport };
  const embers: Ember[] = Array.from({ length: getTargetEmberCount(viewport) }, () =>
    spawnEmber(viewport, true),
  );

  return {
    resize(nextViewport) {
      viewport = { ...nextViewport };
      const target = getTargetEmberCount(viewport);
      if (embers.length < target) {
        while (embers.length < target) embers.push(spawnEmber(viewport, true));
      } else if (embers.length > target) {
        embers.length = target;
      }
    },

    update(frame: FrameContext) {
      updateEmbers(embers, frame, viewport);
    },

    draw(frame: FrameContext) {
      drawBonfireGlow(frame.ctx, viewport);
      for (let i = 0; i < embers.length; i++) {
        drawEmber(frame.ctx, embers[i]!, frame.elapsed);
      }
    },
  };
}
