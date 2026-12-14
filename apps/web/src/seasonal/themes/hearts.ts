import type { FrameContext, SeasonalThemeRenderer, ViewportState } from "../types";

interface FallingHeart {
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
  opacity: number;
}

interface SettledHeart {
  x: number;
  y: number;
  size: number;
  spriteIndex: number;
  rotation: number;
  opacity: number;
  age: number;
  bounce: number; // 0..1 settle spring animation
}

interface FloatingHeart {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spriteIndex: number;
  rotation: number;
  spin: number;
  phase: number;
  life: number;
  maxLife: number;
}

const HEART_PALETTE: ReadonlyArray<{ fill: string; highlight: string }> = [
  { fill: "#e11d48", highlight: "rgba(255, 228, 235, 0.55)" }, // deep rose
  { fill: "#f43f5e", highlight: "rgba(255, 235, 240, 0.55)" }, // vibrant rose
  { fill: "#fb7185", highlight: "rgba(255, 240, 244, 0.55)" }, // soft coral pink
  { fill: "#f472b6", highlight: "rgba(255, 240, 250, 0.55)" }, // petal pink
  { fill: "#feaeff", highlight: "rgba(255, 255, 255, 0.65)" }, // brand blush
];

function drawHeartPath(g: CanvasRenderingContext2D, size: number) {
  const s = size * 0.5;
  g.beginPath();
  g.moveTo(0, s * 0.72);
  g.bezierCurveTo(-s * 1.12, s * 0.05, -s * 1.05, -s * 0.85, -s * 0.48, -s * 0.85);
  g.bezierCurveTo(-s * 0.16, -s * 0.85, 0, -s * 0.56, 0, -s * 0.36);
  g.bezierCurveTo(0, -s * 0.56, s * 0.16, -s * 0.85, s * 0.48, -s * 0.85);
  g.bezierCurveTo(s * 1.05, -s * 0.85, s * 1.12, s * 0.05, 0, s * 0.72);
  g.closePath();
}

function createHeartSprites(): HTMLCanvasElement[] {
  return HEART_PALETTE.map(({ fill, highlight }) => {
    const dim = 48;
    const c = document.createElement("canvas");
    c.width = dim;
    c.height = dim;
    const g = c.getContext("2d");
    if (g) {
      g.save();
      g.translate(dim / 2, dim / 2 + 1);
      g.shadowColor = "rgba(136, 19, 55, 0.22)";
      g.shadowBlur = 5;
      g.shadowOffsetY = 2;

      drawHeartPath(g, dim * 0.64);
      g.fillStyle = fill;
      g.fill();

      // Delicate top-left gloss highlight
      g.shadowColor = "transparent";
      g.fillStyle = highlight;
      g.beginPath();
      g.ellipse(-dim * 0.12, -dim * 0.11, dim * 0.075, dim * 0.042, -0.55, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    return c;
  });
}

export function createHeartsTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  const sprites = createHeartSprites();
  let viewport = { ...initialViewport };

  const getTargetFallingCount = (vp: ViewportState) => {
    const base = vp.isCompact
      ? Math.min(26, Math.round(vp.width / 18))
      : Math.min(48, Math.round(vp.width / 30));
    return Math.max(8, Math.round(base * vp.densityScale));
  };

  const getMaxSettledCount = (vp: ViewportState) =>
    Math.max(18, Math.round((vp.isCompact ? 42 : 88) * vp.densityScale));
  const getMaxPileHeight = (vp: ViewportState) =>
    Math.max(14, Math.round((vp.isCompact ? 22 : 36) * Math.sqrt(vp.densityScale)));

  const settled: SettledHeart[] = [];
  const floating: FloatingHeart[] = [];

  const spawnFalling = (randomY: boolean): FallingHeart => {
    const roll = Math.random();
    const layer: 0 | 1 | 2 = roll < 0.4 ? 0 : roll < 0.8 ? 1 : 2;
    const size =
      layer === 0
        ? 9 + Math.random() * 4
        : layer === 1
          ? 13 + Math.random() * 5
          : 18 + Math.random() * 6;

    return {
      x: Math.random() * viewport.width,
      y: randomY ? Math.random() * viewport.height : -size - Math.random() * 80,
      vx: 0,
      vy:
        layer === 0
          ? 24 + Math.random() * 12
          : layer === 1
            ? 36 + Math.random() * 16
            : 48 + Math.random() * 18,
      size,
      layer,
      spriteIndex: Math.floor(Math.random() * sprites.length),
      phase: Math.random() * Math.PI * 2,
      swaySpeed: 0.9 + Math.random() * 0.8,
      swayAmp: 14 + layer * 8 + Math.random() * 10,
      rotation: (Math.random() - 0.5) * 0.5,
      opacity: layer === 0 ? 0.55 + Math.random() * 0.18 : 0.78 + Math.random() * 0.18,
    };
  };

  const falling: FallingHeart[] = Array.from({ length: getTargetFallingCount(viewport) }, () =>
    spawnFalling(true),
  );

  const computeRestingY = (x: number, size: number): number => {
    const floorY = viewport.height - size * 0.36;
    const maxPileH = getMaxPileHeight(viewport);
    const minY = viewport.height - maxPileH;
    let bestY = floorY;

    // Check already settled hearts nearby to stack naturally
    for (let i = 0; i < settled.length; i++) {
      const s = settled[i]!;
      const dx = Math.abs(x - s.x);
      const minDist = (size + s.size) * 0.36;
      if (dx < minDist) {
        const lift = Math.sqrt(Math.max(0, minDist * minDist - dx * dx)) * 0.72;
        const candidateY = s.y - lift;
        if (candidateY < bestY) {
          bestY = candidateY;
        }
      }
    }

    return Math.max(minY, bestY);
  };

  const releaseSettledHeart = (index: number, impulseVx = 0) => {
    const h = settled[index];
    if (!h) return;
    settled.splice(index, 1);
    if (floating.length >= 28) return;
    floating.push({
      x: h.x,
      y: h.y,
      vx: impulseVx * 0.12 + (Math.random() - 0.5) * 26,
      vy: -(38 + Math.random() * 36),
      size: h.size,
      spriteIndex: h.spriteIndex,
      rotation: h.rotation,
      spin: (Math.random() - 0.5) * 1.4,
      phase: Math.random() * Math.PI * 2,
      life: 0,
      maxLife: 1.8 + Math.random() * 1.0,
    });
  };

  return {
    resize(nextViewport) {
      const prevWidth = Math.max(1, viewport.width);
      const prevHeight = viewport.height;
      viewport = { ...nextViewport };

      // Keep settled hearts anchored to the bottom edge across resizes
      const dy = viewport.height - prevHeight;
      const scaleX = viewport.width / prevWidth;
      for (let i = 0; i < settled.length; i++) {
        settled[i]!.x *= scaleX;
        settled[i]!.y += dy;
      }

      const maxSettled = getMaxSettledCount(viewport);
      if (settled.length > maxSettled) {
        settled.splice(0, settled.length - maxSettled);
      }

      const targetCount = getTargetFallingCount(viewport);
      if (falling.length < targetCount) {
        while (falling.length < targetCount) {
          falling.push(spawnFalling(true));
        }
      } else if (falling.length > targetCount) {
        falling.length = targetCount;
      }
    },

    update(frame: FrameContext) {
      const { dt, elapsed, pointer, scrollDeltaY } = frame;
      const breeze = Math.sin(elapsed * 0.3) * 10;
      const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);
      const maxSettled = getMaxSettledCount(viewport);

      // Update falling hearts
      for (let i = 0; i < falling.length; i++) {
        const h = falling[i]!;
        const sway = Math.cos(elapsed * h.swaySpeed + h.phase) * h.swayAmp;

        if (pointer.active && pointerSpeed > 40) {
          const dx = h.x - pointer.x;
          const dy = h.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          const radius = 105;
          if (distSq < radius * radius && distSq > 1) {
            const falloff = 1 - Math.sqrt(distSq) / radius;
            h.vx += pointer.vx * falloff * 0.07 * dt * 10;
          }
        }

        h.vx *= Math.pow(0.25, dt);

        const scrollFactor = 0.07 + h.layer * 0.06;
        h.x += (breeze * (0.4 + h.layer * 0.25) + sway + h.vx) * dt;
        h.y += h.vy * dt - scrollDeltaY * scrollFactor;
        h.rotation = Math.sin(elapsed * h.swaySpeed + h.phase) * 0.32;

        if (h.x < -30) h.x = viewport.width + 30;
        if (h.x > viewport.width + 30) h.x = -30;

        const targetY = computeRestingY(h.x, h.size);
        if (h.y >= targetY) {
          // Only mid/front hearts settle into the bottom pile; far hearts softly recycle
          if (h.layer >= 1) {
            settled.push({
              x: Math.max(h.size * 0.5, Math.min(viewport.width - h.size * 0.5, h.x)),
              y: targetY,
              size: h.size,
              spriteIndex: h.spriteIndex,
              rotation: (Math.random() - 0.5) * 0.7,
              opacity: Math.min(0.95, h.opacity + 0.08),
              age: 0,
              bounce: 1,
            });
            if (settled.length > maxSettled) {
              releaseSettledHeart(0, 0);
            }
          }
          falling[i] = spawnFalling(false);
        } else if (h.y < -100) {
          h.y = viewport.height - 20;
        }
      }

      // Update settled hearts + pointer lift interaction
      let liftedThisFrame = 0;
      for (let i = settled.length - 1; i >= 0; i--) {
        const s = settled[i]!;
        s.age += dt;
        if (s.bounce > 0) {
          s.bounce = Math.max(0, s.bounce - dt * 3.8);
        }

        if (
          pointer.active &&
          pointerSpeed > 130 &&
          pointer.y > viewport.height - 76 &&
          liftedThisFrame < 2
        ) {
          const dx = s.x - pointer.x;
          const dy = s.y - pointer.y;
          if (dx * dx + dy * dy < 42 * 42) {
            releaseSettledHeart(i, pointer.vx);
            liftedThisFrame++;
          }
        }
      }

      // Update floating hearts
      for (let i = floating.length - 1; i >= 0; i--) {
        const f = floating[i]!;
        f.life += dt;
        if (f.life >= f.maxLife) {
          floating.splice(i, 1);
          continue;
        }
        f.vx *= Math.pow(0.4, dt);
        f.x += (f.vx + Math.sin(elapsed * 2.6 + f.phase) * 18) * dt;
        f.y += f.vy * dt;
        f.rotation += f.spin * dt;
      }
    },

    draw(frame: FrameContext) {
      const { ctx } = frame;

      // 1. Draw falling hearts
      for (let i = 0; i < falling.length; i++) {
        const h = falling[i]!;
        const sprite = sprites[h.spriteIndex]!;
        ctx.save();
        ctx.globalAlpha = h.opacity;
        ctx.translate(h.x, h.y);
        ctx.rotate(h.rotation);
        const half = h.size * 0.5;
        ctx.drawImage(sprite, -half, -half, h.size, h.size);
        ctx.restore();
      }

      // 2. Draw settled hearts pile at the bottom
      for (let i = 0; i < settled.length; i++) {
        const s = settled[i]!;
        const sprite = sprites[s.spriteIndex]!;
        const squash = s.bounce > 0 ? Math.sin(s.bounce * Math.PI) * 0.14 : 0;
        ctx.save();
        ctx.globalAlpha = s.opacity;
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rotation);
        ctx.scale(1 + squash, 1 - squash * 0.7);
        const half = s.size * 0.5;
        ctx.drawImage(sprite, -half, -half, s.size, s.size);
        ctx.restore();
      }

      // 3. Draw floating hearts rising and fading out
      for (let i = 0; i < floating.length; i++) {
        const f = floating[i]!;
        const sprite = sprites[f.spriteIndex]!;
        const progress = f.life / f.maxLife;
        const alpha = (1 - progress) * 0.85;
        const scale = 1 + progress * 0.18;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rotation);
        ctx.scale(scale, scale);
        const half = f.size * 0.5;
        ctx.drawImage(sprite, -half, -half, f.size, f.size);
        ctx.restore();
      }
    },
  };
}
