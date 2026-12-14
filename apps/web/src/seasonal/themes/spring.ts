import type { FrameContext, SeasonalThemeRenderer, ViewportState } from "../types";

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

export function createSpringTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  const sprites = createPetalSprites();
  let viewport = { ...initialViewport };

  const getTargetCount = (vp: ViewportState) => {
    const base = vp.isCompact
      ? Math.min(30, Math.round(vp.width / 15))
      : Math.min(54, Math.round(vp.width / 26));
    return Math.max(10, Math.round(base * vp.densityScale));
  };
  const getMaxSettled = (vp: ViewportState) =>
    Math.max(18, Math.round((vp.isCompact ? 45 : 95) * vp.densityScale));

  const settled: SettledPetal[] = [];

  const spawnPetal = (randomY: boolean): SakuraPetal => {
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
      spriteIndex: Math.floor(Math.random() * sprites.length),
      phase: Math.random() * Math.PI * 2,
      swaySpeed: 0.75 + Math.random() * 0.75,
      swayAmp: 22 + layer * 10,
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 1.2,
      flipPhase: Math.random() * Math.PI * 2,
      flipSpeed: 1.6 + Math.random() * 1.6,
      opacity: layer === 0 ? 0.58 : 0.82 + Math.random() * 0.16,
    };
  };

  const petals: SakuraPetal[] = Array.from({ length: getTargetCount(viewport) }, () =>
    spawnPetal(true),
  );

  return {
    resize(nextViewport) {
      const prevW = Math.max(1, viewport.width);
      const dy = nextViewport.height - viewport.height;
      viewport = { ...nextViewport };
      const sx = viewport.width / prevW;
      for (let i = 0; i < settled.length; i++) {
        settled[i]!.x *= sx;
        settled[i]!.y += dy;
      }
      const target = getTargetCount(viewport);
      if (petals.length < target) {
        while (petals.length < target) petals.push(spawnPetal(true));
      } else if (petals.length > target) {
        petals.length = target;
      }
    },

    update(frame: FrameContext) {
      const { dt, elapsed, pointer, scrollDeltaY } = frame;
      const breeze = 14 + Math.sin(elapsed * 0.35) * 16;
      const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);
      const maxSettled = getMaxSettled(viewport);

      for (let i = 0; i < petals.length; i++) {
        const p = petals[i]!;
        const sway = Math.sin(elapsed * p.swaySpeed + p.phase) * p.swayAmp;

        if (pointer.active && pointerSpeed > 40) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 120 * 120 && distSq > 1) {
            const falloff = 1 - Math.sqrt(distSq) / 120;
            p.vx += pointer.vx * falloff * 0.09 * dt * 10;
            p.vy = Math.max(8, p.vy + pointer.vy * falloff * 0.03 * dt * 10);
          }
        }

        p.vx *= Math.pow(0.28, dt);
        p.x += (breeze * (0.45 + p.layer * 0.25) + sway + p.vx) * dt;
        p.y += p.vy * dt - scrollDeltaY * (0.07 + p.layer * 0.06);
        p.rotation += p.spin * dt;

        if (p.x < -28) p.x = viewport.width + 28;
        if (p.x > viewport.width + 28) p.x = -28;

        const floorY = viewport.height - 6 - Math.random() * 14;
        if (p.y >= viewport.height - 6) {
          if (p.layer >= 1) {
            settled.push({
              x: Math.max(10, Math.min(viewport.width - 10, p.x)),
              y: floorY,
              size: p.size,
              spriteIndex: p.spriteIndex,
              rotation: p.rotation,
              opacity: Math.min(0.92, p.opacity),
            });
            if (settled.length > maxSettled) settled.shift();
          }
          petals[i] = spawnPetal(false);
        } else if (p.y < -90) {
          p.y = viewport.height - 14;
        }
      }

      // Pointer gust sweeps settled petals back into the air
      if (pointer.active && pointerSpeed > 130 && pointer.y > viewport.height - 64) {
        for (let i = settled.length - 1; i >= 0; i--) {
          const s = settled[i]!;
          const dx = s.x - pointer.x;
          const dy = s.y - pointer.y;
          if (dx * dx + dy * dy < 48 * 48) {
            settled.splice(i, 1);
            petals.push({
              ...spawnPetal(false),
              x: s.x,
              y: s.y - 4,
              vx: pointer.vx * 0.28 + (Math.random() - 0.5) * 50,
              vy: -(32 + Math.random() * 30),
              size: s.size,
              spriteIndex: s.spriteIndex,
              rotation: s.rotation,
            });
            if (petals.length > getTargetCount(viewport) + 12) {
              petals.shift();
            }
          }
        }
      }
    },

    draw(frame: FrameContext) {
      const { ctx, elapsed } = frame;

      for (let i = 0; i < petals.length; i++) {
        const p = petals[i]!;
        const sprite = sprites[p.spriteIndex]!;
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

      for (let i = 0; i < settled.length; i++) {
        const s = settled[i]!;
        const sprite = sprites[s.spriteIndex]!;
        ctx.save();
        ctx.globalAlpha = s.opacity;
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rotation);
        ctx.scale(1, 0.52);
        const half = s.size * 0.5;
        ctx.drawImage(sprite, -half, -half, s.size, s.size);
        ctx.restore();
      }
    },
  };
}
