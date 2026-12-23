import type { FrameContext, PointerState, SeasonalThemeRenderer, ViewportState } from "../types";

interface RosePetal {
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

interface BokehMote {
  x: number;
  y: number;
  radius: number;
  phase: number;
  speed: number;
  vy: number;
}

interface SettledRosePetal {
  x: number;
  y: number;
  size: number;
  spriteIndex: number;
  rotation: number;
  opacity: number;
}

function createRoseSprites(): HTMLCanvasElement[] {
  const shades = [
    ["#fda4af", "#be123c"], // velvety crimson-rose
    ["#fecdd3", "#e11d48"], // classic rose
    ["#fbcfe8", "#db2777"], // peony pink
    ["#fff1f2", "#f472b6"], // blush cream
  ] as const;

  return shades.map(([top, bottom]) => {
    const dim = 44;
    const c = document.createElement("canvas");
    c.width = dim;
    c.height = dim;
    const g = c.getContext("2d");
    if (g) {
      g.save();
      g.translate(dim / 2, dim / 2);
      g.shadowColor = "rgba(136, 19, 55, 0.2)";
      g.shadowBlur = 5;
      g.shadowOffsetY = 1.5;

      const grad = g.createRadialGradient(-3, -5, 2, 0, 2, 15);
      grad.addColorStop(0, top);
      grad.addColorStop(1, bottom);
      g.fillStyle = grad;

      // Full velvety rose/peony petal silhouette
      g.beginPath();
      g.moveTo(0, 14);
      g.bezierCurveTo(-13, 8, -14, -7, -5, -13);
      g.quadraticCurveTo(0, -15, 5, -13);
      g.bezierCurveTo(14, -7, 13, 8, 0, 14);
      g.closePath();
      g.fill();
      g.restore();
    }
    return c;
  });
}

interface MothersDayScene {
  viewport: ViewportState;
  sprites: HTMLCanvasElement[];
  petals: RosePetal[];
  bokeh: BokehMote[];
  settled: SettledRosePetal[];
}

function getTargetPetalCount(viewport: ViewportState): number {
  const base = viewport.isCompact
    ? Math.min(24, Math.round(viewport.width / 18))
    : Math.min(44, Math.round(viewport.width / 32));
  return Math.max(8, Math.round(base * viewport.densityScale));
}

function getMaxSettledPetals(viewport: ViewportState): number {
  return Math.max(16, Math.round((viewport.isCompact ? 38 : 78) * viewport.densityScale));
}

function createRosePetal(
  viewport: ViewportState,
  spriteCount: number,
  placement: "viewport" | "above",
): RosePetal {
  const roll = Math.random();
  const layer: 0 | 1 | 2 = roll < 0.4 ? 0 : roll < 0.8 ? 1 : 2;
  const size = 12 + layer * 4.5 + Math.random() * 4;
  return {
    x: Math.random() * viewport.width,
    y: placement === "viewport" ? Math.random() * viewport.height : -size - Math.random() * 90,
    vx: 0,
    vy: 15 + layer * 8 + Math.random() * 9,
    size,
    layer,
    spriteIndex: Math.floor(Math.random() * spriteCount),
    phase: Math.random() * Math.PI * 2,
    swaySpeed: 0.6 + Math.random() * 0.6,
    swayAmp: 18 + layer * 8,
    rotation: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.85,
    flipPhase: Math.random() * Math.PI * 2,
    flipSpeed: 1.1 + Math.random() * 1.1,
    opacity: layer === 0 ? 0.52 : 0.78 + Math.random() * 0.16,
  };
}

function createBokehMote(viewport: ViewportState): BokehMote {
  return {
    x: Math.random() * viewport.width,
    y: Math.random() * viewport.height,
    radius: 10 + Math.random() * 18,
    phase: Math.random() * Math.PI * 2,
    speed: 0.6 + Math.random() * 0.6,
    vy: -(5 + Math.random() * 8),
  };
}

function resizeMothersDayScene(scene: MothersDayScene, nextViewport: ViewportState): void {
  const prevW = Math.max(1, scene.viewport.width);
  const dy = nextViewport.height - scene.viewport.height;
  scene.viewport = { ...nextViewport };
  const sx = scene.viewport.width / prevW;
  for (let i = 0; i < scene.settled.length; i++) {
    scene.settled[i]!.x *= sx;
    scene.settled[i]!.y += dy;
  }
  const target = getTargetPetalCount(scene.viewport);
  while (scene.petals.length < target) {
    scene.petals.push(createRosePetal(scene.viewport, scene.sprites.length, "viewport"));
  }
  if (scene.petals.length > target) {
    scene.petals.length = target;
  }
}

function updateBokehMotes(scene: MothersDayScene, dt: number): void {
  for (let i = 0; i < scene.bokeh.length; i++) {
    const m = scene.bokeh[i]!;
    m.y += m.vy * dt;
    if (m.y < -m.radius * 2) {
      m.y = scene.viewport.height + m.radius * 2;
      m.x = Math.random() * scene.viewport.width;
    }
  }
}

function applyPointerDriftToPetal(
  petal: RosePetal,
  pointer: PointerState,
  pointerSpeed: number,
  dt: number,
): void {
  if (!pointer.active || pointerSpeed <= 35) return;
  const dx = petal.x - pointer.x;
  const dy = petal.y - pointer.y;
  const distSq = dx * dx + dy * dy;
  if (distSq >= 110 * 110 || distSq <= 1) return;
  const falloff = 1 - Math.sqrt(distSq) / 110;
  petal.vx += pointer.vx * falloff * 0.06 * dt * 10;
}

function settleRosePetal(scene: MothersDayScene, petal: RosePetal, maxSettled: number): void {
  if (petal.layer < 1) return;
  scene.settled.push({
    x: Math.max(12, Math.min(scene.viewport.width - 12, petal.x)),
    y: scene.viewport.height - 6 - Math.random() * 14,
    size: petal.size,
    spriteIndex: petal.spriteIndex,
    rotation: petal.rotation,
    opacity: Math.min(0.9, petal.opacity),
  });
  if (scene.settled.length > maxSettled) scene.settled.shift();
}

function updateRosePetals(scene: MothersDayScene, frame: FrameContext): void {
  const { dt, elapsed, pointer, scrollDeltaY } = frame;
  const breeze = Math.sin(elapsed * 0.22) * 11;
  const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);
  const maxSettled = getMaxSettledPetals(scene.viewport);

  for (let i = 0; i < scene.petals.length; i++) {
    const p = scene.petals[i]!;
    const sway = Math.cos(elapsed * p.swaySpeed + p.phase) * p.swayAmp;

    applyPointerDriftToPetal(p, pointer, pointerSpeed, dt);

    p.vx *= Math.pow(0.28, dt);
    p.x += (breeze * (0.4 + p.layer * 0.25) + sway + p.vx) * dt;
    p.y += p.vy * dt - scrollDeltaY * (0.06 + p.layer * 0.05);
    p.rotation += p.spin * dt;

    if (p.x < -30) p.x = scene.viewport.width + 30;
    if (p.x > scene.viewport.width + 30) p.x = -30;

    if (p.y >= scene.viewport.height - 6) {
      settleRosePetal(scene, p, maxSettled);
      scene.petals[i] = createRosePetal(scene.viewport, scene.sprites.length, "above");
    } else if (p.y < -95) {
      p.y = scene.viewport.height - 14;
    }
  }
}

function drawMothersDayScene(scene: MothersDayScene, frame: FrameContext): void {
  const { ctx, elapsed } = frame;

  // Soft warm bokeh motes
  for (let i = 0; i < scene.bokeh.length; i++) {
    const m = scene.bokeh[i]!;
    const pulse = 0.08 + (Math.sin(elapsed * m.speed + m.phase) * 0.5 + 0.5) * 0.12;
    const grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.radius);
    grad.addColorStop(0, `rgba(254, 174, 255, ${pulse})`);
    grad.addColorStop(0.6, `rgba(251, 113, 133, ${pulse * 0.5})`);
    grad.addColorStop(1, "rgba(251, 113, 133, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Falling rose/peony petals
  for (let i = 0; i < scene.petals.length; i++) {
    const p = scene.petals[i]!;
    const sprite = scene.sprites[p.spriteIndex]!;
    const flip = 0.42 + Math.abs(Math.cos(elapsed * p.flipSpeed + p.flipPhase)) * 0.58;
    ctx.save();
    ctx.globalAlpha = p.opacity;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    ctx.scale(1, flip);
    const half = p.size * 0.5;
    ctx.drawImage(sprite, -half, -half, p.size, p.size);
    ctx.restore();
  }

  // Settled bottom scatter
  for (let i = 0; i < scene.settled.length; i++) {
    const s = scene.settled[i]!;
    const sprite = scene.sprites[s.spriteIndex]!;
    ctx.save();
    ctx.globalAlpha = s.opacity;
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rotation);
    ctx.scale(1, 0.56);
    const half = s.size * 0.5;
    ctx.drawImage(sprite, -half, -half, s.size, s.size);
    ctx.restore();
  }
}

export function createMothersDayTheme(initialViewport: ViewportState): SeasonalThemeRenderer {
  const sprites = createRoseSprites();
  const viewport = { ...initialViewport };
  const scene: MothersDayScene = {
    viewport,
    sprites,
    petals: Array.from({ length: getTargetPetalCount(viewport) }, () =>
      createRosePetal(viewport, sprites.length, "viewport"),
    ),
    bokeh: Array.from({ length: viewport.isCompact ? 8 : 16 }, () => createBokehMote(viewport)),
    settled: [],
  };

  return {
    resize(nextViewport) {
      resizeMothersDayScene(scene, nextViewport);
    },
    update(frame) {
      updateBokehMotes(scene, frame.dt);
      updateRosePetals(scene, frame);
    },
    draw(frame) {
      drawMothersDayScene(scene, frame);
    },
  };
}
