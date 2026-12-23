const HEART_PALETTE: ReadonlyArray<{ fill: string; highlight: string }> = [
  { fill: "#e11d48", highlight: "rgba(255, 228, 235, 0.55)" }, // deep rose
  { fill: "#f43f5e", highlight: "rgba(255, 235, 240, 0.55)" }, // vibrant rose
  { fill: "#fb7185", highlight: "rgba(255, 240, 244, 0.55)" }, // soft coral pink
  { fill: "#f472b6", highlight: "rgba(255, 240, 250, 0.55)" }, // petal pink
  { fill: "#feaeff", highlight: "rgba(255, 255, 255, 0.65)" }, // brand blush
];

function drawHeartPath(g: CanvasRenderingContext2D, size: number): void {
  const s = size * 0.5;
  g.beginPath();
  g.moveTo(0, s * 0.72);
  g.bezierCurveTo(-s * 1.12, s * 0.05, -s * 1.05, -s * 0.85, -s * 0.48, -s * 0.85);
  g.bezierCurveTo(-s * 0.16, -s * 0.85, 0, -s * 0.56, 0, -s * 0.36);
  g.bezierCurveTo(0, -s * 0.56, s * 0.16, -s * 0.85, s * 0.48, -s * 0.85);
  g.bezierCurveTo(s * 1.05, -s * 0.85, s * 1.12, s * 0.05, 0, s * 0.72);
  g.closePath();
}

export function createHeartSprites(): HTMLCanvasElement[] {
  return HEART_PALETTE.map(({ fill, highlight }) => {
    const dim = 48;
    const c = document.createElement("canvas");
    c.width = dim;
    c.height = dim;
    const g = c.getContext("2d");
    if (g) {
      g.save();
      g.translate(dim / 2, dim / 2 + 1);
      g.shadowColor = "rgba(136, 19, 55, 0.22)";
      g.shadowBlur = 5;
      g.shadowOffsetY = 2;

      drawHeartPath(g, dim * 0.64);
      g.fillStyle = fill;
      g.fill();

      // Delicate top-left gloss highlight
      g.shadowColor = "transparent";
      g.fillStyle = highlight;
      g.beginPath();
      g.ellipse(-dim * 0.12, -dim * 0.11, dim * 0.075, dim * 0.042, -0.55, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    return c;
  });
}
