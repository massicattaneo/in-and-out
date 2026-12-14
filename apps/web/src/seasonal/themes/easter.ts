import type { FrameContext, SeasonalThemeRenderer, ViewportState } from "../types";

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

const EGG_PALETTE: ReadonlyArray<{
  base: string;
  accent: string;
  pattern: "band" | "dots" | "wave";
}> = [
  { base: "#ddd6fe", accent: "#a855f7", pattern: "dots" }, // lilac
  { base: "#bbf7d0", accent: "#56ab29", pattern: "band" }, // mint + brand green
  { base: "#fed7aa", accent: "#f97316", pattern: "wave" }, // peach
  { base: "#fef08a", accent: "#eab308", pattern: "dots" }, // butter yellow
  { base: "#fbcfe8", accent: "#ec4899", pattern: "band" }, // soft rose
];

function drawEggPath(g: CanvasRenderingContext2D, rx: number, ry: number) {
  g.beginPath();
  g.moveTo(0, -ry);
  g.bezierCurveTo(rx * 0.95, -ry * 0.95, rx * 1.12, ry * 0.35, 0, ry);
  g.bezierCurveTo(-rx * 1.12, ry * 0.35, -rx * 0.95, -ry * 0.95, 0, -ry);
  g.closePath();
}

function createEggSprites(): HTMLCanvasElement[] {
  return EGG_PALETTE.map(({ base, accent, pattern }) => {
    const dim = 48;
    const c = document.createElement("canvas");
    c.width = dim;
    c.height = dim;
    const g = c.getContext("2d");
    if (g) {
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

      if (pattern === "band") {
        g.fillStyle = accent;
        g.globalAlpha = 0.55;
        g.fillRect(-rx * 1.2, -3, rx * 2.4, 5);
        g.fillStyle = "rgba(255,255,255,0.7)";
        g.fillRect(-rx * 1.2, 3, rx * 2.4, 2);
      } else if (pattern === "dots") {
        g.fillStyle = accent;
        g.globalAlpha = 0.6;
        const coords = [
          [-5, -4],
          [4, -5],
          [0, 2],
          [-6, 6],
          [6, 5],
        ] as const;
        for (const [dx, dy] of coords) {
          g.beginPath();
          g.arc(dx, dy, 2.2, 0, Math.PI * 2);
          g.fill();
        }
      } else {
        g.strokeStyle = accent;
        g.globalAlpha = 0.6;
        g.lineWidth = 2.2;
        g.beginPath();
        g.moveTo(-14, 1);
        g.quadraticCurveTo(-7, -5, 0, 1);
        g.quadraticCurveTo(7, 7, 14, 1);
        g.stroke();
      }

      // Soft specular sheen
      g.globalAlpha = 0.55;
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.ellipse(-4.5, -5.5, 3, 5.5, -0.3, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    return c;
  });
}

export function createEasterTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  const sprites = createEggSprites();
  let viewport = { ...initialViewport };

  const getTargetCount = (vp: ViewportState) => {
    const base = vp.isCompact
      ? Math.min(14, Math.round(vp.width / 30))
      : Math.min(24, Math.round(vp.width / 56));
    return Math.max(5, Math.round(base * vp.densityScale));
  };
  const getMaxSettled = (vp: ViewportState) =>
    Math.max(12, Math.round((vp.isCompact ? 28 : 56) * vp.densityScale));
  const getMaxPileHeight = (vp: ViewportState) =>
    Math.max(14, Math.round((vp.isCompact ? 24 : 36) * Math.sqrt(vp.densityScale)));

  const settled: SettledEgg[] = [];

  const spawnEgg = (randomY: boolean): FallingEgg => {
    const size = 18 + Math.random() * 10;
    return {
      x: Math.random() * viewport.width,
      y: randomY ? Math.random() * viewport.height : -size - Math.random() * 140,
      vx: (Math.random() - 0.5) * 18,
      vy: 42 + Math.random() * 28,
      size,
      spriteIndex: Math.floor(Math.random() * sprites.length),
      rotation: (Math.random() - 0.5) * 0.7,
      spin: (Math.random() - 0.5) * 1.3,
      opacity: 0.88 + Math.random() * 0.12,
    };
  };

  const falling: FallingEgg[] = Array.from({ length: getTargetCount(viewport) }, () =>
    spawnEgg(true),
  );

  const computeRestingY = (x: number, size: number) => {
    const floorY = viewport.height - size * 0.36;
    const minY = viewport.height - getMaxPileHeight(viewport);
    let bestY = floorY;
    for (let i = 0; i < settled.length; i++) {
      const s = settled[i]!;
      const dx = Math.abs(x - s.x);
      const minDist = (size + s.size) * 0.35;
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
      const target = getTargetCount(viewport);
      if (falling.length < target) {
        while (falling.length < target) falling.push(spawnEgg(true));
      } else if (falling.length > target) {
        falling.length = target;
      }
    },

    update(frame: FrameContext) {
      const { dt, pointer, scrollDeltaY } = frame;
      const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);
      const maxSettled = getMaxSettled(viewport);

      for (let i = 0; i < falling.length; i++) {
        const e = falling[i]!;
        e.x += e.vx * dt;
        e.y += e.vy * dt - scrollDeltaY * 0.1;
        e.rotation += e.spin * dt;

        if (e.x < -24) e.x = viewport.width + 24;
        if (e.x > viewport.width + 24) e.x = -24;

        const targetY = computeRestingY(e.x, e.size);
        if (e.y >= targetY) {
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
          falling[i] = spawnEgg(false);
        }
      }

      // Gentle rolling + pointer nudge on settled eggs
      for (let i = 0; i < settled.length; i++) {
        const s = settled[i]!;
        if (s.bounce > 0) s.bounce = Math.max(0, s.bounce - dt * 3.2);

        if (pointer.active && pointerSpeed > 80 && pointer.y > viewport.height - 72) {
          const dx = s.x - pointer.x;
          const dy = s.y - pointer.y;
          if (dx * dx + dy * dy < 44 * 44) {
            s.vx += pointer.vx * 0.18;
            s.bounce = Math.max(s.bounce, 0.55);
          }
        }

        if (Math.abs(s.vx) > 0.5) {
          s.x += s.vx * dt;
          s.rotation += (s.vx * dt) / (s.size * 0.45);
          s.vx *= Math.pow(0.08, dt);
          s.x = Math.max(s.size * 0.4, Math.min(viewport.width - s.size * 0.4, s.x));
        }
      }
    },

    draw(frame: FrameContext) {
      const { ctx } = frame;

      for (let i = 0; i < falling.length; i++) {
        const e = falling[i]!;
        const sprite = sprites[e.spriteIndex]!;
        ctx.save();
        ctx.globalAlpha = e.opacity;
        ctx.translate(e.x, e.y);
        ctx.rotate(e.rotation);
        const half = e.size * 0.5;
        ctx.drawImage(sprite, -half, -half, e.size, e.size);
        ctx.restore();
      }

      for (let i = 0; i < settled.length; i++) {
        const s = settled[i]!;
        const sprite = sprites[s.spriteIndex]!;
        const hop = s.bounce > 0 ? Math.sin(s.bounce * Math.PI) * 5 : 0;
        ctx.save();
        ctx.globalAlpha = s.opacity;
        ctx.translate(s.x, s.y - hop);
        ctx.rotate(s.rotation);
        const half = s.size * 0.5;
        ctx.drawImage(sprite, -half, -half, s.size, s.size);
        ctx.restore();
      }
    },
  };
}
