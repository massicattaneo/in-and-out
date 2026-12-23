import type { ViewportState } from "../../types";

export const SNOW_BUCKET_WIDTH = 5;

const DEPOSIT_KERNEL = [0.08, 0.18, 0.3, 0.38, 0.3, 0.18, 0.08];

export interface SnowbankScoopResult {
  bankHeight: number;
  puffCount: number;
}

export function getMaxSnowDepth(viewport: ViewportState): number {
  return Math.max(
    12,
    Math.round((viewport.isCompact ? 22 : 34) * Math.sqrt(viewport.densityScale)),
  );
}

export function createSnowbankHeights(width: number): Float32Array {
  const bucketCount = Math.max(8, Math.ceil(width / SNOW_BUCKET_WIDTH) + 1);
  return new Float32Array(bucketCount);
}

export function getSnowbankBucketIndex(bucketCount: number, x: number): number {
  return Math.max(0, Math.min(bucketCount - 1, Math.round(x / SNOW_BUCKET_WIDTH)));
}

export function resampleSnowbankHeights(
  previousHeights: Float32Array,
  nextViewport: ViewportState,
): Float32Array {
  const oldCount = previousHeights.length;
  const nextHeights = createSnowbankHeights(nextViewport.width);
  const nextCount = nextHeights.length;
  const maxDepth = getMaxSnowDepth(nextViewport);

  // Resample existing snow bank smoothly across new width
  for (let i = 0; i < nextCount; i++) {
    const mapped = Math.min(
      oldCount - 1,
      Math.round((i / Math.max(1, nextCount - 1)) * (oldCount - 1)),
    );
    nextHeights[i] = Math.min(maxDepth, previousHeights[mapped] ?? 0);
  }

  return nextHeights;
}

export function depositSnowOnBank(
  heights: Float32Array,
  viewport: ViewportState,
  x: number,
  amount: number,
): void {
  const centerIdx = Math.round(x / SNOW_BUCKET_WIDTH);
  const maxDepth = getMaxSnowDepth(viewport);

  for (let k = -3; k <= 3; k++) {
    const idx = centerIdx + k;
    if (idx < 0 || idx >= heights.length) continue;
    const room = Math.max(0, 1 - heights[idx]! / maxDepth);
    heights[idx] = Math.min(
      maxDepth,
      heights[idx]! + amount * DEPOSIT_KERNEL[k + 3]! * (0.35 + 0.65 * room),
    );
  }
}

export function relaxAndMeltSnowbank(
  heights: Float32Array,
  viewport: ViewportState,
  dt: number,
): void {
  const maxDepth = getMaxSnowDepth(viewport);

  // Very gentle horizontal relaxation so snow drifts look organic
  for (let i = 1; i < heights.length - 1; i++) {
    const avg = (heights[i - 1]! + heights[i]! * 2 + heights[i + 1]!) * 0.25;
    heights[i] = heights[i]! + (avg - heights[i]!) * Math.min(1, dt * 1.4);
  }

  // Subtle natural melt only once bank is near cap so buildup stays brisk
  for (let i = 0; i < heights.length; i++) {
    const h = heights[i]!;
    if (h > maxDepth * 0.78) {
      const melt = (h / maxDepth) * 0.22 * dt;
      heights[i] = Math.max(0, h - melt);
    }
  }
}

export function scoopSnowbankAt(heights: Float32Array, x: number): SnowbankScoopResult | null {
  const centerIdx = getSnowbankBucketIndex(heights.length, x);
  const bankHeight = heights[centerIdx] ?? 0;
  if (bankHeight <= 3) return null;

  const scoop = Math.min(bankHeight * 0.25, 1.8);
  heights[centerIdx] = Math.max(0, bankHeight - scoop);
  return {
    bankHeight,
    puffCount: Math.min(3, Math.ceil(scoop)),
  };
}

function findMaxBankHeight(heights: Float32Array): number {
  let maxH = 0;
  for (let i = 0; i < heights.length; i++) {
    if (heights[i]! > maxH) maxH = heights[i]!;
  }
  return maxH;
}

function traceSnowbankPath(
  ctx: CanvasRenderingContext2D,
  heights: Float32Array,
  viewport: ViewportState,
): void {
  const baseY = viewport.height;
  const bucketCount = heights.length;

  ctx.beginPath();
  ctx.moveTo(0, baseY);
  ctx.lineTo(0, baseY - heights[0]!);

  for (let i = 1; i < bucketCount - 1; i++) {
    const x = i * SNOW_BUCKET_WIDTH;
    const y = baseY - heights[i]!;
    const nextX = (i + 1) * SNOW_BUCKET_WIDTH;
    const nextY = baseY - heights[i + 1]!;
    ctx.quadraticCurveTo(x, y, (x + nextX) * 0.5, (y + nextY) * 0.5);
  }

  const lastX = (bucketCount - 1) * SNOW_BUCKET_WIDTH;
  const lastY = baseY - heights[bucketCount - 1]!;
  ctx.lineTo(lastX, lastY);
  ctx.lineTo(viewport.width, baseY);
  ctx.closePath();
}

export function drawSnowbank(
  ctx: CanvasRenderingContext2D,
  heights: Float32Array,
  viewport: ViewportState,
): void {
  const maxH = findMaxBankHeight(heights);
  if (maxH < 0.5) return;

  const baseY = viewport.height;
  ctx.save();
  traceSnowbankPath(ctx, heights, viewport);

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
}
