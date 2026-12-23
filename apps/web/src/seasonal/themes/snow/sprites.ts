function createBokehSnowballSprite(): HTMLCanvasElement {
  const dim = 32;
  const canvas = document.createElement("canvas");
  canvas.width = dim;
  canvas.height = dim;
  const g = canvas.getContext("2d");
  if (!g) return canvas;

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

  return canvas;
}

function strokeCrystalBranchPair(g: CanvasRenderingContext2D, y: number, length: number): void {
  g.moveTo(0, y);
  g.lineTo(-length * 0.7, y - length * 0.7);
  g.moveTo(0, y);
  g.lineTo(length * 0.7, y - length * 0.7);
}

function drawCrystalArm(
  g: CanvasRenderingContext2D,
  arm: number,
  variantIndex: number,
  branchIndex: number,
): void {
  g.save();
  g.rotate((branchIndex * Math.PI) / 3);
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, -arm);

  strokeCrystalBranchPair(g, -arm * 0.56, arm * 0.32);
  if (variantIndex >= 1) {
    strokeCrystalBranchPair(g, -arm * 0.8, arm * 0.18);
  }

  g.stroke();
  g.restore();
}

function createCrystalFlakeSprite(variantIndex: number): HTMLCanvasElement {
  const dim = 40;
  const canvas = document.createElement("canvas");
  canvas.width = dim;
  canvas.height = dim;
  const g = canvas.getContext("2d");
  if (!g) return canvas;

  const cx = dim / 2;
  const cy = dim / 2;
  const arm = dim * (0.34 + variantIndex * 0.02);

  g.save();
  g.translate(cx, cy);
  g.strokeStyle = "rgba(255, 255, 255, 0.95)";
  g.lineWidth = variantIndex === 0 ? 1.5 : 1.25;
  g.lineCap = "round";
  g.shadowColor = "rgba(95, 125, 160, 0.42)";
  g.shadowBlur = 3;
  g.shadowOffsetY = 1;

  for (let b = 0; b < 6; b++) {
    drawCrystalArm(g, arm, variantIndex, b);
  }
  g.restore();

  return canvas;
}

export function createSnowSprites(): HTMLCanvasElement[] {
  const sprites: HTMLCanvasElement[] = [];

  // 3 soft bokeh snowballs with subtle cool-slate rim for contrast on light backgrounds
  for (let i = 0; i < 3; i++) {
    sprites.push(createBokehSnowballSprite());
  }

  // 3 delicate 6-branch crystalline flakes
  for (let i = 0; i < 3; i++) {
    sprites.push(createCrystalFlakeSprite(i));
  }

  return sprites;
}
