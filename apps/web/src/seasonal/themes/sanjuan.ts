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

export function createSanJuanTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  let viewport = { ...initialViewport };

  const getTargetCount = (vp: ViewportState) => {
    const base = vp.isCompact
      ? Math.min(34, Math.round(vp.width / 13))
      : Math.min(68, Math.round(vp.width / 22));
    return Math.max(12, Math.round(base * vp.densityScale));
  };

  const spawnEmber = (randomY: boolean): Ember => ({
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
  });

  const embers: Ember[] = Array.from({ length: getTargetCount(viewport) }, () => spawnEmber(true));

  return {
    resize(nextViewport) {
      viewport = { ...nextViewport };
      const target = getTargetCount(viewport);
      if (embers.length < target) {
        while (embers.length < target) embers.push(spawnEmber(true));
      } else if (embers.length > target) {
        embers.length = target;
      }
    },

    update(frame: FrameContext) {
      const { dt, elapsed, pointer, scrollDeltaY } = frame;
      const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);

      for (let i = 0; i < embers.length; i++) {
        const e = embers[i]!;
        e.life += dt;
        const drift = Math.sin(elapsed * 0.9 + e.driftPhase) * e.driftAmp;

        if (pointer.active && pointerSpeed > 30) {
          const dx = e.x - pointer.x;
          const dy = e.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 120 * 120 && distSq > 1) {
            const falloff = 1 - Math.sqrt(distSq) / 120;
            e.vx += pointer.vx * falloff * 0.06 * dt * 10;
            e.vy += pointer.vy * falloff * 0.03 * dt * 10;
          }
        }

        e.vx *= Math.pow(0.28, dt);
        e.vy = Math.min(-10, e.vy);
        e.x += (drift + e.vx) * dt;
        e.y += e.vy * dt - scrollDeltaY * 0.12;

        if (e.x < -16) e.x = viewport.width + 16;
        if (e.x > viewport.width + 16) e.x = -16;

        if (e.y < -20 || e.life >= e.maxLife) {
          embers[i] = spawnEmber(false);
        }
      }
    },

    draw(frame: FrameContext) {
      const { ctx, elapsed } = frame;

      // Warm bonfire glow along the very bottom edge
      const glow = ctx.createLinearGradient(0, viewport.height - 34, 0, viewport.height);
      glow.addColorStop(0, "rgba(249, 115, 22, 0)");
      glow.addColorStop(1, "rgba(249, 115, 22, 0.16)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, viewport.height - 34, viewport.width, 34);

      for (let i = 0; i < embers.length; i++) {
        const e = embers[i]!;
        const lifeRatio = e.life / e.maxLife;
        const fade =
          lifeRatio < 0.12 ? lifeRatio / 0.12 : lifeRatio > 0.75 ? (1 - lifeRatio) / 0.25 : 1;
        const pulse = 0.6 + 0.4 * Math.sin(elapsed * e.pulseSpeed + e.pulsePhase);
        const alpha = Math.max(0, fade * pulse);

        const haloRadius = e.radius * 4.2;
        const grad = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, haloRadius);
        grad.addColorStop(0, `hsla(${e.hue}, 100%, 62%, ${alpha * 0.95})`);
        grad.addColorStop(0.35, `hsla(${e.hue - 6}, 95%, 52%, ${alpha * 0.55})`);
        grad.addColorStop(1, `hsla(${e.hue - 10}, 95%, 48%, 0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(e.x, e.y, haloRadius, 0, Math.PI * 2);
        ctx.fill();

        // Bright core so fireflies read clearly on light backgrounds too
        ctx.fillStyle = `hsla(${e.hue + 8}, 100%, 88%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  };
}
