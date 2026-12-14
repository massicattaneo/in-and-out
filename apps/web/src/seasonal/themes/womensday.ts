import type { FrameContext, SeasonalThemeRenderer, ViewportState } from "../types";

interface MimosaPiece {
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

interface SettledMimosa {
  x: number;
  y: number;
  size: number;
  spriteIndex: number;
  rotation: number;
  opacity: number;
  bounce: number;
}

function createMimosaSprites(): HTMLCanvasElement[] {
  const sprites: HTMLCanvasElement[] = [];

  // 3 fluffy mimosa golden puffs
  const puffColors = [
    ["#fef08a", "#facc15", "#ca8a04"],
    ["#fde047", "#eab308", "#a16207"],
    ["#fef9c3", "#f59e0b", "#b45309"],
  ] as const;

  for (const [inner, mid, edge] of puffColors) {
    const dim = 36;
    const c = document.createElement("canvas");
    c.width = dim;
    c.height = dim;
    const g = c.getContext("2d");
    if (g) {
      const cx = dim / 2;
      const cy = dim / 2;
      g.save();
      g.shadowColor = "rgba(161, 98, 7, 0.26)";
      g.shadowBlur = 4;
      g.shadowOffsetY = 1;

      // Fluffy cluster of tiny petals around a golden core
      const r = dim * 0.27;
      for (let i = 0; i < 9; i++) {
        const a = (i * Math.PI * 2) / 9;
        const px = cx + Math.cos(a) * r * 0.55;
        const py = cy + Math.sin(a) * r * 0.55;
        g.fillStyle = mid;
        g.beginPath();
        g.arc(px, py, r * 0.42, 0, Math.PI * 2);
        g.fill();
      }

      const grad = g.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, r);
      grad.addColorStop(0, inner);
      grad.addColorStop(0.7, mid);
      grad.addColorStop(1, edge);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(cx, cy, r * 0.82, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    sprites.push(c);
  }

  // 2 delicate sage-green leaves harmonized with brand #56ab29 / #36671b
  const leafColors = ["#56ab29", "#3f8220"] as const;
  for (const fill of leafColors) {
    const dim = 40;
    const c = document.createElement("canvas");
    c.width = dim;
    c.height = dim;
    const g = c.getContext("2d");
    if (g) {
      g.save();
      g.translate(dim / 2, dim / 2);
      g.shadowColor = "rgba(54, 103, 27, 0.2)";
      g.shadowBlur = 3;
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(0, -12);
      g.quadraticCurveTo(8, -2, 0, 12);
      g.quadraticCurveTo(-8, -2, 0, -12);
      g.closePath();
      g.fill();
      g.strokeStyle = "rgba(255, 255, 255, 0.35)";
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(0, -9);
      g.lineTo(0, 9);
      g.stroke();
      g.restore();
    }
    sprites.push(c);
  }

  return sprites;
}

export function createWomensDayTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  const sprites = createMimosaSprites();
  let viewport = { ...initialViewport };

  const getTargetCount = (vp: ViewportState) => {
    const base = vp.isCompact
      ? Math.min(34, Math.round(vp.width / 14))
      : Math.min(62, Math.round(vp.width / 24));
    return Math.max(12, Math.round(base * vp.densityScale));
  };
  const getMaxSettled = (vp: ViewportState) =>
    Math.max(20, Math.round((vp.isCompact ? 50 : 105) * vp.densityScale));
  const getMaxPileHeight = (vp: ViewportState) =>
    Math.max(12, Math.round((vp.isCompact ? 20 : 32) * Math.sqrt(vp.densityScale)));

  const settled: SettledMimosa[] = [];

  const spawnPiece = (randomY: boolean): MimosaPiece => {
    const roll = Math.random();
    const layer: 0 | 1 | 2 = roll < 0.4 ? 0 : roll < 0.8 ? 1 : 2;
    const isLeaf = Math.random() < 0.24;
    const spriteIndex = isLeaf ? 3 + Math.floor(Math.random() * 2) : Math.floor(Math.random() * 3);
    const size =
      layer === 0
        ? 8 + Math.random() * 4
        : layer === 1
          ? 12 + Math.random() * 5
          : 16 + Math.random() * 5;

    return {
      x: Math.random() * viewport.width,
      y: randomY ? Math.random() * viewport.height : -size - Math.random() * 70,
      vx: 0,
      vy: 24 + layer * 13 + Math.random() * 14,
      size,
      layer,
      spriteIndex,
      phase: Math.random() * Math.PI * 2,
      swaySpeed: 0.8 + Math.random() * 0.9,
      swayAmp: 14 + layer * 7,
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 1.4,
      opacity: layer === 0 ? 0.62 : 0.84 + Math.random() * 0.14,
    };
  };

  const pieces: MimosaPiece[] = Array.from({ length: getTargetCount(viewport) }, () =>
    spawnPiece(true),
  );

  const computeRestingY = (x: number, size: number) => {
    const floorY = viewport.height - size * 0.34;
    const minY = viewport.height - getMaxPileHeight(viewport);
    let bestY = floorY;
    for (let i = 0; i < settled.length; i++) {
      const s = settled[i]!;
      const dx = Math.abs(x - s.x);
      const minDist = (size + s.size) * 0.34;
      if (dx < minDist) {
        const candidate = s.y - Math.sqrt(Math.max(0, minDist * minDist - dx * dx)) * 0.68;
        if (candidate < bestY) bestY = candidate;
      }
    }
    return Math.max(minY, bestY);
  };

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
      if (pieces.length < target) {
        while (pieces.length < target) pieces.push(spawnPiece(true));
      } else if (pieces.length > target) {
        pieces.length = target;
      }
    },

    update(frame: FrameContext) {
      const { dt, elapsed, pointer, scrollDeltaY } = frame;
      const breeze = Math.sin(elapsed * 0.28) * 12;
      const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);
      const maxSettled = getMaxSettled(viewport);

      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i]!;
        const sway = Math.cos(elapsed * p.swaySpeed + p.phase) * p.swayAmp;

        if (pointer.active && pointerSpeed > 40) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 110 * 110 && distSq > 1) {
            const falloff = 1 - Math.sqrt(distSq) / 110;
            p.vx += pointer.vx * falloff * 0.08 * dt * 10;
          }
        }

        p.vx *= Math.pow(0.25, dt);
        p.x += (breeze * (0.4 + p.layer * 0.25) + sway + p.vx) * dt;
        p.y += p.vy * dt - scrollDeltaY * (0.07 + p.layer * 0.06);
        p.rotation += p.spin * dt;

        if (p.x < -24) p.x = viewport.width + 24;
        if (p.x > viewport.width + 24) p.x = -24;

        const targetY = computeRestingY(p.x, p.size);
        if (p.y >= targetY) {
          if (p.layer >= 1) {
            settled.push({
              x: Math.max(p.size * 0.4, Math.min(viewport.width - p.size * 0.4, p.x)),
              y: targetY,
              size: p.size,
              spriteIndex: p.spriteIndex,
              rotation: p.rotation,
              opacity: Math.min(0.96, p.opacity + 0.06),
              bounce: 1,
            });
            if (settled.length > maxSettled) {
              settled.shift();
            }
          }
          pieces[i] = spawnPiece(false);
        } else if (p.y < -90) {
          p.y = viewport.height - 16;
        }
      }

      for (let i = settled.length - 1; i >= 0; i--) {
        const s = settled[i]!;
        if (s.bounce > 0) s.bounce = Math.max(0, s.bounce - dt * 4);
        if (pointer.active && pointerSpeed > 150 && pointer.y > viewport.height - 68) {
          const dx = s.x - pointer.x;
          const dy = s.y - pointer.y;
          if (dx * dx + dy * dy < 38 * 38) {
            settled.splice(i, 1);
          }
        }
      }
    },

    draw(frame: FrameContext) {
      const { ctx } = frame;

      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i]!;
        const sprite = sprites[p.spriteIndex]!;
        ctx.save();
        ctx.globalAlpha = p.opacity;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        const half = p.size * 0.5;
        ctx.drawImage(sprite, -half, -half, p.size, p.size);
        ctx.restore();
      }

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
    },
  };
}
