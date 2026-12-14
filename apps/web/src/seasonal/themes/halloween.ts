import type { FrameContext, SeasonalThemeRenderer, ViewportState } from "../types";

interface FallingPumpkin {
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

interface SettledPumpkin {
  x: number;
  y: number;
  vx: number;
  size: number;
  spriteIndex: number;
  rotation: number;
  bounce: number;
}

interface Bat {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  flapPhase: number;
  flapSpeed: number;
  opacity: number;
}

function createPumpkinSprites(): HTMLCanvasElement[] {
  const shades = [
    ["#fb923c", "#ea580c", "#9a3412"],
    ["#f97316", "#c2410c", "#7c2d12"],
    ["#fdba74", "#ea580c", "#9a3412"],
  ] as const;

  return shades.map(([light, mid, dark]) => {
    const dim = 48;
    const c = document.createElement("canvas");
    c.width = dim;
    c.height = dim;
    const g = c.getContext("2d");
    if (g) {
      g.save();
      g.translate(dim / 2, dim / 2 + 2);
      g.shadowColor = "rgba(67, 20, 7, 0.25)";
      g.shadowBlur = 5;
      g.shadowOffsetY = 2;

      // Stem
      g.fillStyle = "#36671b";
      g.beginPath();
      g.moveTo(-2.5, -10);
      g.quadraticCurveTo(-1, -17, 3, -16);
      g.lineTo(3.5, -13);
      g.quadraticCurveTo(1, -13, 2, -10);
      g.closePath();
      g.fill();

      // Side ribs
      g.fillStyle = dark;
      g.beginPath();
      g.ellipse(-7, 0, 8.5, 11, 0, 0, Math.PI * 2);
      g.ellipse(7, 0, 8.5, 11, 0, 0, Math.PI * 2);
      g.fill();

      // Center body with warm gradient
      const grad = g.createRadialGradient(-2, -4, 2, 0, 1, 13);
      grad.addColorStop(0, light);
      grad.addColorStop(0.65, mid);
      grad.addColorStop(1, dark);
      g.fillStyle = grad;
      g.beginPath();
      g.ellipse(0, 0.5, 10, 11.5, 0, 0, Math.PI * 2);
      g.fill();

      // Subtle glossy ridge
      g.shadowColor = "transparent";
      g.strokeStyle = "rgba(255, 237, 213, 0.4)";
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(-3, 0, 4.5, 9.5, 0, -Math.PI * 0.7, Math.PI * 0.7);
      g.stroke();
      g.restore();
    }
    return c;
  });
}

function drawBat(ctx: CanvasRenderingContext2D, size: number, wingAngle: number) {
  const wing = size * 0.55;
  const lift = Math.sin(wingAngle) * size * 0.28;
  ctx.beginPath();
  // Body + ears
  ctx.moveTo(0, -size * 0.14);
  ctx.lineTo(-size * 0.08, -size * 0.26);
  ctx.lineTo(-size * 0.14, -size * 0.1);
  // Left wing
  ctx.quadraticCurveTo(-wing * 0.55, -size * 0.35 - lift, -wing, -lift);
  ctx.quadraticCurveTo(-wing * 0.65, size * 0.15 - lift * 0.4, -size * 0.14, size * 0.12);
  // Tail
  ctx.lineTo(0, size * 0.22);
  ctx.lineTo(size * 0.14, size * 0.12);
  // Right wing
  ctx.quadraticCurveTo(wing * 0.65, size * 0.15 - lift * 0.4, wing, -lift);
  ctx.quadraticCurveTo(wing * 0.55, -size * 0.35 - lift, size * 0.14, -size * 0.1);
  ctx.lineTo(size * 0.08, -size * 0.26);
  ctx.closePath();
  ctx.fill();
}

export function createHalloweenTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  const sprites = createPumpkinSprites();
  let viewport = { ...initialViewport };

  const getTargetPumpkins = (vp: ViewportState) =>
    Math.max(4, Math.round((vp.isCompact ? 9 : 16) * vp.densityScale));
  const getTargetBats = (vp: ViewportState) =>
    Math.max(2, Math.round((vp.isCompact ? 4 : 7) * vp.densityScale));
  const getMaxSettled = (vp: ViewportState) =>
    Math.max(10, Math.round((vp.isCompact ? 22 : 44) * vp.densityScale));
  const getMaxPileHeight = (vp: ViewportState) =>
    Math.max(14, Math.round((vp.isCompact ? 24 : 38) * Math.sqrt(vp.densityScale)));

  const settled: SettledPumpkin[] = [];

  const spawnPumpkin = (randomY: boolean): FallingPumpkin => {
    const size = 20 + Math.random() * 12;
    return {
      x: Math.random() * viewport.width,
      y: randomY ? Math.random() * viewport.height : -size - Math.random() * 160,
      vx: (Math.random() - 0.5) * 16,
      vy: 42 + Math.random() * 26,
      size,
      spriteIndex: Math.floor(Math.random() * sprites.length),
      rotation: (Math.random() - 0.5) * 0.5,
      spin: (Math.random() - 0.5) * 1.1,
      opacity: 0.9,
    };
  };

  const spawnBat = (randomX: boolean): Bat => {
    const fromLeft = Math.random() < 0.5;
    return {
      x: randomX ? Math.random() * viewport.width : fromLeft ? -30 : viewport.width + 30,
      y: viewport.height * (0.12 + Math.random() * 0.52),
      vx: (fromLeft ? 1 : -1) * (48 + Math.random() * 44),
      vy: (Math.random() - 0.5) * 20,
      size: 16 + Math.random() * 10,
      flapPhase: Math.random() * Math.PI * 2,
      flapSpeed: 10 + Math.random() * 5,
      opacity: 0.58 + Math.random() * 0.26,
    };
  };

  const falling: FallingPumpkin[] = Array.from({ length: getTargetPumpkins(viewport) }, () =>
    spawnPumpkin(true),
  );
  const bats: Bat[] = Array.from({ length: getTargetBats(viewport) }, () => spawnBat(true));

  const computeRestingY = (x: number, size: number) => {
    const floorY = viewport.height - size * 0.36;
    const minY = viewport.height - getMaxPileHeight(viewport);
    let bestY = floorY;
    for (let i = 0; i < settled.length; i++) {
      const s = settled[i]!;
      const dx = Math.abs(x - s.x);
      const minDist = (size + s.size) * 0.38;
      if (dx < minDist) {
        const candidate = s.y - Math.sqrt(Math.max(0, minDist * minDist - dx * dx)) * 0.65;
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
    },

    update(frame: FrameContext) {
      const { dt, elapsed, pointer, scrollDeltaY } = frame;
      const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);
      const maxSettled = getMaxSettled(viewport);

      for (let i = 0; i < falling.length; i++) {
        const p = falling[i]!;
        p.x += p.vx * dt;
        p.y += p.vy * dt - scrollDeltaY * 0.09;
        p.rotation += p.spin * dt;

        const targetY = computeRestingY(p.x, p.size);
        if (p.y >= targetY) {
          settled.push({
            x: Math.max(p.size * 0.4, Math.min(viewport.width - p.size * 0.4, p.x)),
            y: targetY,
            vx: (Math.random() - 0.5) * 24,
            size: p.size,
            spriteIndex: p.spriteIndex,
            rotation: (Math.random() - 0.5) * 0.4,
            bounce: 1,
          });
          if (settled.length > maxSettled) settled.shift();
          falling[i] = spawnPumpkin(false);
        }
      }

      for (let i = 0; i < settled.length; i++) {
        const s = settled[i]!;
        if (s.bounce > 0) s.bounce = Math.max(0, s.bounce - dt * 3.5);
        if (pointer.active && pointerSpeed > 90 && pointer.y > viewport.height - 76) {
          const dx = s.x - pointer.x;
          const dy = s.y - pointer.y;
          if (dx * dx + dy * dy < 46 * 46) {
            s.vx += pointer.vx * 0.16;
            s.bounce = Math.max(s.bounce, 0.5);
          }
        }
        if (Math.abs(s.vx) > 0.5) {
          s.x += s.vx * dt;
          s.rotation += (s.vx * dt) / (s.size * 0.5);
          s.vx *= Math.pow(0.08, dt);
          s.x = Math.max(s.size * 0.4, Math.min(viewport.width - s.size * 0.4, s.x));
        }
      }

      // Update bats (dart away when pointer approaches)
      for (let i = 0; i < bats.length; i++) {
        const b = bats[i]!;
        if (pointer.active) {
          const dx = b.x - pointer.x;
          const dy = b.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 130 * 130 && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const push = (1 - dist / 130) * 260 * dt;
            b.vx += (dx / dist) * push;
            b.vy += (dy / dist) * push;
          }
        }

        b.vy += Math.sin(elapsed * 2.5 + b.flapPhase) * 22 * dt;
        b.vy *= Math.pow(0.4, dt);
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (b.x < -50 || b.x > viewport.width + 50 || b.y < -50 || b.y > viewport.height + 50) {
          bats[i] = spawnBat(false);
        }
      }
    },

    draw(frame: FrameContext) {
      const { ctx, elapsed } = frame;

      // Bats
      ctx.save();
      ctx.fillStyle = "#1f1924";
      for (let i = 0; i < bats.length; i++) {
        const b = bats[i]!;
        ctx.save();
        ctx.globalAlpha = b.opacity;
        ctx.translate(b.x, b.y);
        ctx.rotate(Math.atan2(b.vy, Math.abs(b.vx)) * 0.35);
        drawBat(ctx, b.size, elapsed * b.flapSpeed + b.flapPhase);
        ctx.restore();
      }
      ctx.restore();

      // Falling pumpkins
      for (let i = 0; i < falling.length; i++) {
        const p = falling[i]!;
        const sprite = sprites[p.spriteIndex]!;
        ctx.save();
        ctx.globalAlpha = p.opacity;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        const half = p.size * 0.5;
        ctx.drawImage(sprite, -half, -half, p.size, p.size);
        ctx.restore();
      }

      // Settled pumpkins at the bottom
      for (let i = 0; i < settled.length; i++) {
        const s = settled[i]!;
        const sprite = sprites[s.spriteIndex]!;
        const hop = s.bounce > 0 ? Math.sin(s.bounce * Math.PI) * 5 : 0;
        ctx.save();
        ctx.translate(s.x, s.y - hop);
        ctx.rotate(s.rotation);
        const half = s.size * 0.5;
        ctx.drawImage(sprite, -half, -half, s.size, s.size);
        ctx.restore();
      }
    },
  };
}
