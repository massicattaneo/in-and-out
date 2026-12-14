import type { FrameContext, SeasonalThemeRenderer, ViewportState } from "../types";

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

const BUCKET_WIDTH = 5;
const MAX_PUFFS = 40;

function createSnowSprites(): HTMLCanvasElement[] {
  const sprites: HTMLCanvasElement[] = [];

  // 3 soft bokeh snowballs with subtle cool-slate rim for contrast on light backgrounds
  for (let i = 0; i < 3; i++) {
    const dim = 32;
    const c = document.createElement("canvas");
    c.width = dim;
    c.height = dim;
    const g = c.getContext("2d");
    if (g) {
      const r = dim * 0.34;
      const cx = dim / 2;
      const cy = dim / 2;

      g.save();
      g.shadowColor = "rgba(100, 130, 165, 0.34)";
      g.shadowBlur = 4;
      g.shadowOffsetY = 1;

      const grad = g.createRadialGradient(cx - r * 0.2, cy - r * 0.2, r * 0.1, cx, cy, r);
      grad.addColorStop(0, "rgba(255, 255, 255, 0.98)");
      grad.addColorStop(0.65, "rgba(241, 248, 255, 0.9)");
      grad.addColorStop(1, "rgba(210, 228, 245, 0)");

      g.fillStyle = grad;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    sprites.push(c);
  }

  // 3 delicate 6-branch crystalline flakes
  for (let i = 0; i < 3; i++) {
    const dim = 40;
    const c = document.createElement("canvas");
    c.width = dim;
    c.height = dim;
    const g = c.getContext("2d");
    if (g) {
      const cx = dim / 2;
      const cy = dim / 2;
      const arm = dim * (0.34 + i * 0.02);

      g.save();
      g.translate(cx, cy);
      g.strokeStyle = "rgba(255, 255, 255, 0.95)";
      g.lineWidth = i === 0 ? 1.5 : 1.25;
      g.lineCap = "round";
      g.shadowColor = "rgba(95, 125, 160, 0.42)";
      g.shadowBlur = 3;
      g.shadowOffsetY = 1;

      for (let b = 0; b < 6; b++) {
        g.save();
        g.rotate((b * Math.PI) / 3);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(0, -arm);

        const branchY = -arm * 0.56;
        const branchLen = arm * 0.32;
        g.moveTo(0, branchY);
        g.lineTo(-branchLen * 0.7, branchY - branchLen * 0.7);
        g.moveTo(0, branchY);
        g.lineTo(branchLen * 0.7, branchY - branchLen * 0.7);

        if (i >= 1) {
          const tipY = -arm * 0.8;
          const tipLen = arm * 0.18;
          g.moveTo(0, tipY);
          g.lineTo(-tipLen * 0.7, tipY - tipLen * 0.7);
          g.moveTo(0, tipY);
          g.lineTo(tipLen * 0.7, tipY - tipLen * 0.7);
        }
        g.stroke();
        g.restore();
      }
      g.restore();
    }
    sprites.push(c);
  }

  return sprites;
}

export function createSnowTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  const sprites = createSnowSprites();
  let viewport = { ...initialViewport };

  const getTargetFlakeCount = (vp: ViewportState) => {
    const base = vp.isCompact
      ? Math.min(48, Math.round(vp.width / 11))
      : Math.min(95, Math.round(vp.width / 16));
    return Math.max(16, Math.round(base * vp.densityScale));
  };

  const getMaxSnowDepth = (vp: ViewportState) =>
    Math.max(12, Math.round((vp.isCompact ? 22 : 34) * Math.sqrt(vp.densityScale)));

  let bucketCount = Math.max(8, Math.ceil(viewport.width / BUCKET_WIDTH) + 1);
  let heights = new Float32Array(bucketCount);
  const puffs: SnowPuff[] = [];

  const spawnFlake = (randomY: boolean): Snowflake => {
    const roll = Math.random();
    const layer: 0 | 1 | 2 = roll < 0.45 ? 0 : roll < 0.82 ? 1 : 2;
    const size =
      layer === 0
        ? 5 + Math.random() * 4
        : layer === 1
          ? 8 + Math.random() * 5
          : 12 + Math.random() * 6;
    const spriteIndex =
      layer === 0 ? Math.floor(Math.random() * 3) : Math.floor(Math.random() * sprites.length);

    return {
      x: Math.random() * viewport.width,
      y: randomY ? Math.random() * viewport.height : -size - Math.random() * 60,
      vx: 0,
      vy:
        layer === 0
          ? 24 + Math.random() * 14
          : layer === 1
            ? 38 + Math.random() * 18
            : 54 + Math.random() * 22,
      size,
      layer,
      spriteIndex,
      phase: Math.random() * Math.PI * 2,
      swaySpeed: 0.7 + Math.random() * 0.9,
      swayAmp: 10 + layer * 8 + Math.random() * 10,
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * (layer === 0 ? 0.4 : 1.1),
      opacity: layer === 0 ? 0.58 + Math.random() * 0.2 : 0.78 + Math.random() * 0.2,
    };
  };

  let flakes: Snowflake[] = [];
  const initFlakes = () => {
    const count = getTargetFlakeCount(viewport);
    flakes = Array.from({ length: count }, () => spawnFlake(true));
  };
  initFlakes();

  const depositSnow = (x: number, amount: number) => {
    const centerIdx = Math.round(x / BUCKET_WIDTH);
    const maxDepth = getMaxSnowDepth(viewport);
    const kernel = [0.08, 0.18, 0.3, 0.38, 0.3, 0.18, 0.08];

    for (let k = -3; k <= 3; k++) {
      const idx = centerIdx + k;
      if (idx < 0 || idx >= bucketCount) continue;
      const room = Math.max(0, 1 - heights[idx]! / maxDepth);
      heights[idx] = Math.min(
        maxDepth,
        heights[idx]! + amount * kernel[k + 3]! * (0.35 + 0.65 * room),
      );
    }
  };

  const smoothAndMelt = (dt: number) => {
    const maxDepth = getMaxSnowDepth(viewport);
    // Very gentle horizontal relaxation so snow drifts look organic
    for (let i = 1; i < bucketCount - 1; i++) {
      const avg = (heights[i - 1]! + heights[i]! * 2 + heights[i + 1]!) * 0.25;
      heights[i] = heights[i]! + (avg - heights[i]!) * Math.min(1, dt * 1.4);
    }

    // Subtle natural melt only once bank is near cap so buildup stays brisk
    for (let i = 0; i < bucketCount; i++) {
      const h = heights[i]!;
      if (h > maxDepth * 0.78) {
        const melt = (h / maxDepth) * 0.22 * dt;
        heights[i] = Math.max(0, h - melt);
      }
    }
  };

  const spawnPuff = (x: number, y: number, impulseVx: number) => {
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
  };

  let relaxAccumulator = 0;

  return {
    resize(nextViewport) {
      const oldHeights = heights;
      const oldCount = bucketCount;
      viewport = { ...nextViewport };
      bucketCount = Math.max(8, Math.ceil(viewport.width / BUCKET_WIDTH) + 1);
      heights = new Float32Array(bucketCount);

      // Resample existing snow bank smoothly across new width
      const maxDepth = getMaxSnowDepth(viewport);
      for (let i = 0; i < bucketCount; i++) {
        const mapped = Math.min(
          oldCount - 1,
          Math.round((i / Math.max(1, bucketCount - 1)) * (oldCount - 1)),
        );
        heights[i] = Math.min(maxDepth, oldHeights[mapped] ?? 0);
      }

      const targetCount = getTargetFlakeCount(viewport);
      if (flakes.length < targetCount) {
        while (flakes.length < targetCount) {
          flakes.push(spawnFlake(true));
        }
      } else if (flakes.length > targetCount) {
        flakes.length = targetCount;
      }
    },

    update(frame: FrameContext) {
      const { dt, elapsed, pointer, scrollDeltaY } = frame;
      const breeze = Math.sin(elapsed * 0.25) * 14 + Math.sin(elapsed * 0.61) * 6;
      const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i]!;
        const sway = Math.cos(elapsed * f.swaySpeed + f.phase) * f.swayAmp;

        // Gentle pointer wind push
        if (pointer.active && pointerSpeed > 40) {
          const dx = f.x - pointer.x;
          const dy = f.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          const radius = 110;
          if (distSq < radius * radius && distSq > 1) {
            const falloff = 1 - Math.sqrt(distSq) / radius;
            f.vx += pointer.vx * falloff * 0.08 * dt * 10;
            f.vy += Math.max(-30, pointer.vy * falloff * 0.04 * dt * 10);
          }
        }

        // Dampen extra velocity back toward natural fall
        f.vx *= Math.pow(0.25, dt);

        const scrollFactor = 0.08 + f.layer * 0.07;
        f.x += (breeze * (0.45 + f.layer * 0.3) + sway + f.vx) * dt;
        f.y += f.vy * dt - scrollDeltaY * scrollFactor;
        f.rotation += f.spin * dt;

        // Wrap horizontally
        if (f.x < -24) f.x = viewport.width + 24;
        if (f.x > viewport.width + 24) f.x = -24;

        // Check ground / snow bank contact
        const bucketIdx = Math.max(0, Math.min(bucketCount - 1, Math.round(f.x / BUCKET_WIDTH)));
        const surfaceY = viewport.height - (heights[bucketIdx] ?? 0);

        if (f.y >= surfaceY) {
          depositSnow(f.x, 2.2 + f.layer * 1.6);
          flakes[i] = spawnFlake(false);
        } else if (f.y < -90) {
          f.y = viewport.height - 10;
        }
      }

      // Pointer gust kicking snow up from the accumulated bank
      if (pointer.active && pointerSpeed > 140 && pointer.y > viewport.height - 64) {
        const centerIdx = Math.max(
          0,
          Math.min(bucketCount - 1, Math.round(pointer.x / BUCKET_WIDTH)),
        );
        const bankH = heights[centerIdx] ?? 0;
        if (bankH > 3) {
          const scoop = Math.min(bankH * 0.25, 1.8);
          heights[centerIdx] = Math.max(0, bankH - scoop);
          const puffCount = Math.min(3, Math.ceil(scoop));
          for (let p = 0; p < puffCount; p++) {
            spawnPuff(pointer.x, viewport.height - bankH + 2, pointer.vx);
          }
        }
      }

      // Update snow puffs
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

      relaxAccumulator += dt;
      if (relaxAccumulator >= 0.08) {
        smoothAndMelt(relaxAccumulator);
        relaxAccumulator = 0;
      }
    },

    draw(frame: FrameContext) {
      const { ctx } = frame;

      // 1. Draw falling flakes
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

      // 2. Draw kicked-up snow puffs
      if (puffs.length > 0) {
        const puffSprite = sprites[0]!;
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

      // 3. Draw accumulated snow bank as a smooth curve
      let maxH = 0;
      for (let i = 0; i < bucketCount; i++) {
        if (heights[i]! > maxH) maxH = heights[i]!;
      }
      if (maxH < 0.5) return;

      const baseY = viewport.height;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      ctx.lineTo(0, baseY - heights[0]!);

      for (let i = 1; i < bucketCount - 1; i++) {
        const x = i * BUCKET_WIDTH;
        const y = baseY - heights[i]!;
        const nextX = (i + 1) * BUCKET_WIDTH;
        const nextY = baseY - heights[i + 1]!;
        const midX = (x + nextX) * 0.5;
        const midY = (y + nextY) * 0.5;
        ctx.quadraticCurveTo(x, y, midX, midY);
      }

      const lastX = (bucketCount - 1) * BUCKET_WIDTH;
      const lastY = baseY - heights[bucketCount - 1]!;
      ctx.lineTo(lastX, lastY);
      ctx.lineTo(viewport.width, baseY);
      ctx.closePath();

      const bankGrad = ctx.createLinearGradient(0, baseY - maxH - 4, 0, baseY);
      bankGrad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
      bankGrad.addColorStop(0.65, "rgba(241, 247, 253, 0.94)");
      bankGrad.addColorStop(1, "rgba(224, 236, 248, 0.92)");

      ctx.shadowColor = "rgba(100, 130, 165, 0.25)";
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = -2;
      ctx.fillStyle = bankGrad;
      ctx.fill();

      // Subtle icy ridge highlight along the top edge
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = "rgba(165, 196, 224, 0.42)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    },
  };
}
