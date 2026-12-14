import type { FrameContext, SeasonalThemeRenderer, ViewportState } from "../types";

interface Bubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  wobblePhase: number;
  wobbleSpeed: number;
  wobbleAmp: number;
  popY: number;
  opacity: number;
  goldTint: number;
}

interface Sparkle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  rotation: number;
}

const MAX_SPARKLES = 70;

function drawFourPointStar(ctx: CanvasRenderingContext2D, r: number) {
  const inner = r * 0.28;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const dist = i % 2 === 0 ? r : inner;
    const x = Math.cos(angle) * dist;
    const y = Math.sin(angle) * dist;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function createNewYearTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  let viewport = { ...initialViewport };

  const getTargetCount = (vp: ViewportState) => {
    const base = vp.isCompact
      ? Math.min(36, Math.round(vp.width / 12))
      : Math.min(72, Math.round(vp.width / 20));
    return Math.max(12, Math.round(base * vp.densityScale));
  };

  const sparkles: Sparkle[] = [];

  const spawnBubble = (randomY: boolean): Bubble => {
    const radius = 2.5 + Math.random() * 6.5;
    return {
      x: Math.random() * viewport.width,
      y: randomY ? Math.random() * viewport.height : viewport.height + radius + Math.random() * 50,
      vx: 0,
      vy: -(28 + radius * 5.5 + Math.random() * 24),
      radius,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleSpeed: 1.4 + Math.random() * 1.4,
      wobbleAmp: 8 + Math.random() * 12,
      popY: viewport.height * (0.06 + Math.random() * 0.28),
      opacity: 0.45 + Math.random() * 0.42,
      goldTint: Math.random(),
    };
  };

  const bubbles: Bubble[] = Array.from({ length: getTargetCount(viewport) }, () =>
    spawnBubble(true),
  );

  const burstSparkles = (x: number, y: number, count: number) => {
    for (let i = 0; i < count; i++) {
      if (sparkles.length >= MAX_SPARKLES) break;
      const angle = Math.random() * Math.PI * 2;
      const speed = 22 + Math.random() * 58;
      sparkles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 10,
        size: 2.5 + Math.random() * 4.5,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.45,
        rotation: Math.random() * Math.PI,
      });
    }
  };

  return {
    resize(nextViewport) {
      viewport = { ...nextViewport };
      const target = getTargetCount(viewport);
      if (bubbles.length < target) {
        while (bubbles.length < target) bubbles.push(spawnBubble(true));
      } else if (bubbles.length > target) {
        bubbles.length = target;
      }
    },

    update(frame: FrameContext) {
      const { dt, elapsed, pointer, scrollDeltaY } = frame;
      const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);

      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i]!;
        const wobble = Math.sin(elapsed * b.wobbleSpeed + b.wobblePhase) * b.wobbleAmp;

        if (pointer.active) {
          const dx = b.x - pointer.x;
          const dy = b.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 34 * 34 && pointerSpeed > 110) {
            burstSparkles(b.x, b.y, 4);
            bubbles[i] = spawnBubble(false);
            continue;
          }
          if (distSq < 110 * 110 && distSq > 1 && pointerSpeed > 30) {
            const falloff = 1 - Math.sqrt(distSq) / 110;
            b.vx += pointer.vx * falloff * 0.05 * dt * 10;
          }
        }

        b.vx *= Math.pow(0.25, dt);
        b.x += (wobble + b.vx) * dt;
        b.y += b.vy * dt - scrollDeltaY * 0.14;

        if (b.x < -16) b.x = viewport.width + 16;
        if (b.x > viewport.width + 16) b.x = -16;

        if (b.y <= b.popY) {
          if (b.radius > 5) {
            burstSparkles(b.x, b.y, 3);
          }
          bubbles[i] = spawnBubble(false);
        } else if (b.y > viewport.height + 90) {
          b.y = viewport.height + 10;
        }
      }

      for (let i = sparkles.length - 1; i >= 0; i--) {
        const s = sparkles[i]!;
        s.life += dt;
        if (s.life >= s.maxLife) {
          sparkles.splice(i, 1);
          continue;
        }
        s.vx *= Math.pow(0.2, dt);
        s.vy += 45 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.rotation += 2.2 * dt;
      }
    },

    draw(frame: FrameContext) {
      const { ctx } = frame;

      // Subtle champagne golden glow along the bottom edge
      const rimGrad = ctx.createLinearGradient(0, viewport.height - 28, 0, viewport.height);
      rimGrad.addColorStop(0, "rgba(217, 170, 56, 0)");
      rimGrad.addColorStop(1, "rgba(217, 170, 56, 0.14)");
      ctx.fillStyle = rimGrad;
      ctx.fillRect(0, viewport.height - 28, viewport.width, 28);

      // Draw rising champagne bubbles
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i]!;
        ctx.save();
        ctx.globalAlpha = b.opacity;

        const fillGrad = ctx.createRadialGradient(
          b.x - b.radius * 0.3,
          b.y - b.radius * 0.3,
          b.radius * 0.1,
          b.x,
          b.y,
          b.radius,
        );
        fillGrad.addColorStop(0, "rgba(255, 252, 235, 0.92)");
        fillGrad.addColorStop(
          0.65,
          b.goldTint > 0.4 ? "rgba(234, 179, 8, 0.32)" : "rgba(245, 208, 108, 0.28)",
        );
        fillGrad.addColorStop(1, "rgba(180, 126, 20, 0.55)");

        ctx.fillStyle = fillGrad;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "rgba(180, 130, 28, 0.6)";
        ctx.lineWidth = 0.8;
        ctx.stroke();

        // Tiny bright specular dot
        ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
        ctx.beginPath();
        ctx.arc(
          b.x - b.radius * 0.32,
          b.y - b.radius * 0.32,
          Math.max(0.8, b.radius * 0.22),
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.restore();
      }

      // Draw golden 4-point sparkles
      for (let i = 0; i < sparkles.length; i++) {
        const s = sparkles[i]!;
        const progress = s.life / s.maxLife;
        const alpha = Math.sin((1 - progress) * Math.PI * 0.5);
        ctx.save();
        ctx.globalAlpha = alpha * 0.95;
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rotation);
        drawFourPointStar(ctx, s.size * (1 - progress * 0.35));
        ctx.fillStyle = "#d99b16";
        ctx.shadowColor = "rgba(234, 179, 8, 0.55)";
        ctx.shadowBlur = 5;
        ctx.fill();
        ctx.restore();
      }
    },
  };
}
