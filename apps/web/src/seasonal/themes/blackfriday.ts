import type { FrameContext, SeasonalThemeRenderer, ViewportState } from "../types";

interface ShimmerStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  twinklePhase: number;
  twinkleSpeed: number;
  rotation: number;
  spin: number;
  kind: "star" | "diamond";
}

interface TrailSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

// Brand ink (#111111), champagne gold, and brand lime (#d3ff00 / #56ab29)
const LUXURY_COLORS = ["#111111", "#ca8a04", "#eab308", "#56ab29", "#d3ff00"] as const;
const MAX_TRAIL = 36;

function drawSparkle(ctx: CanvasRenderingContext2D, r: number) {
  const inner = r * 0.24;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const dist = i % 2 === 0 ? r : inner;
    const x = Math.cos(a) * dist;
    const y = Math.sin(a) * dist;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function createBlackFridayTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  let viewport = { ...initialViewport };

  const getTargetCount = (vp: ViewportState) => {
    const base = vp.isCompact
      ? Math.min(28, Math.round(vp.width / 15))
      : Math.min(56, Math.round(vp.width / 26));
    return Math.max(8, Math.round(base * vp.densityScale));
  };

  const trail: TrailSpark[] = [];
  let trailCooldown = 0;

  const spawnStar = (randomY: boolean): ShimmerStar => ({
    x: Math.random() * viewport.width,
    y: randomY ? Math.random() * viewport.height : -16 - Math.random() * 60,
    vx: (Math.random() - 0.5) * 10,
    vy: 14 + Math.random() * 22,
    size: 3.5 + Math.random() * 5.5,
    color: LUXURY_COLORS[Math.floor(Math.random() * LUXURY_COLORS.length)]!,
    twinklePhase: Math.random() * Math.PI * 2,
    twinkleSpeed: 2.2 + Math.random() * 2.6,
    rotation: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 1.4,
    kind: Math.random() < 0.65 ? "star" : "diamond",
  });

  const stars: ShimmerStar[] = Array.from({ length: getTargetCount(viewport) }, () =>
    spawnStar(true),
  );

  return {
    resize(nextViewport) {
      viewport = { ...nextViewport };
      const target = getTargetCount(viewport);
      if (stars.length < target) {
        while (stars.length < target) stars.push(spawnStar(true));
      } else if (stars.length > target) {
        stars.length = target;
      }
    },

    update(frame: FrameContext) {
      const { dt, pointer, scrollDeltaY } = frame;
      const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i]!;
        s.x += s.vx * dt;
        s.y += s.vy * dt - scrollDeltaY * 0.1;
        s.rotation += s.spin * dt;

        if (s.x < -16) s.x = viewport.width + 16;
        if (s.x > viewport.width + 16) s.x = -16;
        if (s.y > viewport.height + 16) {
          stars[i] = spawnStar(false);
        } else if (s.y < -70) {
          s.y = viewport.height - 10;
        }
      }

      if (trailCooldown > 0) trailCooldown -= dt;
      if (pointer.active && pointerSpeed > 110 && trailCooldown <= 0 && trail.length < MAX_TRAIL) {
        trail.push({
          x: pointer.x + (Math.random() - 0.5) * 10,
          y: pointer.y + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 26,
          vy: 14 + Math.random() * 22,
          size: 3 + Math.random() * 4,
          color: Math.random() < 0.5 ? "#ca8a04" : "#111111",
          life: 0,
          maxLife: 0.5 + Math.random() * 0.35,
        });
        trailCooldown = 0.045;
      }

      for (let i = trail.length - 1; i >= 0; i--) {
        const t = trail[i]!;
        t.life += dt;
        if (t.life >= t.maxLife) {
          trail.splice(i, 1);
          continue;
        }
        t.x += t.vx * dt;
        t.y += t.vy * dt;
      }
    },

    draw(frame: FrameContext) {
      const { ctx, elapsed } = frame;

      // Subtle luxury obsidian-gold bottom shimmer band
      const band = ctx.createLinearGradient(0, viewport.height - 22, 0, viewport.height);
      band.addColorStop(0, "rgba(17, 17, 17, 0)");
      band.addColorStop(1, "rgba(17, 17, 17, 0.08)");
      ctx.fillStyle = band;
      ctx.fillRect(0, viewport.height - 22, viewport.width, 22);

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i]!;
        const twinkle =
          0.25 + 0.75 * (Math.sin(elapsed * s.twinkleSpeed + s.twinklePhase) * 0.5 + 0.5);
        ctx.save();
        ctx.globalAlpha = twinkle * 0.85;
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rotation);
        ctx.fillStyle = s.color;
        if (s.color === "#d3ff00") {
          ctx.shadowColor = "rgba(17, 17, 17, 0.35)";
          ctx.shadowBlur = 3;
        }
        if (s.kind === "star") {
          drawSparkle(ctx, s.size);
        } else {
          ctx.beginPath();
          ctx.moveTo(0, -s.size * 0.75);
          ctx.lineTo(s.size * 0.45, 0);
          ctx.lineTo(0, s.size * 0.75);
          ctx.lineTo(-s.size * 0.45, 0);
          ctx.closePath();
        }
        ctx.fill();
        ctx.restore();
      }

      for (let i = 0; i < trail.length; i++) {
        const t = trail[i]!;
        const progress = t.life / t.maxLife;
        ctx.save();
        ctx.globalAlpha = (1 - progress) * 0.85;
        ctx.translate(t.x, t.y);
        ctx.fillStyle = t.color;
        drawSparkle(ctx, t.size * (1 - progress * 0.4));
        ctx.fill();
        ctx.restore();
      }
    },
  };
}
