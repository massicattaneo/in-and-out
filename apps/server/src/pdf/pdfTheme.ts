import { formatEur } from "@in-and-out/domain";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PDF_COLORS = {
  ink: "#111111",
  inkSoft: "#1c1c1c",
  canvas: "#f5f5f3",
  canvasSage: "#f3f7f0",
  sageTint: "#edf5e7",
  sageWash: "#e2f0d9",
  white: "#ffffff",
  brand: "#56ab29",
  brandDark: "#36671b",
  brandSoft: "#d3edc4",
  lime: "#d3ff00",
  blush: "#feaeff",
  muted: "#6e756b",
  stoneLight: "#d4d4d4",
  borderLight: "#e4e4e0",
  borderSage: "#d8e4d1",
  borderDark: "#2a2a2a",
} as const;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, "../../assets");

const FONT_COND_PATH = path.join(ASSETS_DIR, "fonts", "HelveticaNeueLTStd-MdCn.ttf");
const FONT_BOLD_PATH = path.join(ASSETS_DIR, "fonts", "HelveticaNeueLTStd-Bd.ttf");
const APPLE_ICON_PATH = path.join(ASSETS_DIR, "manzana.png");

/** Draws a translucent green apple watermark at `(x, y)` if the bundled asset exists. */
export function drawPdfAppleWatermark(
  doc: PDFKit.PDFDocument,
  options: { x: number; y: number; width: number; opacity?: number },
): void {
  if (!fs.existsSync(APPLE_ICON_PATH)) return;
  doc.save();
  doc.opacity(options.opacity ?? 0.1);
  doc.image(APPLE_ICON_PATH, options.x, options.y, { width: options.width });
  doc.restore();
}

/** Draws a crisp vector right-arrow glyph compatible with all embedded PDF fonts. */
export function drawPdfRightArrow(
  doc: PDFKit.PDFDocument,
  options: { x: number; y: number; size?: number; color: string },
): void {
  const size = options.size ?? 7;
  const half = size * 0.45;
  doc.save();
  doc.lineWidth(1.25).lineCap("round").lineJoin("round").strokeColor(options.color);
  doc
    .moveTo(options.x, options.y)
    .lineTo(options.x + size, options.y)
    .moveTo(options.x + size - half, options.y - half)
    .lineTo(options.x + size, options.y)
    .lineTo(options.x + size - half, options.y + half)
    .stroke();
  doc.restore();
}

export interface PdfFontSet {
  cond: string;
  bold: string;
  regular: string;
}

/** Registers bundled brand display/bold fonts on a PDFKit document with Helvetica fallbacks. */
export function registerPdfFonts(doc: PDFKit.PDFDocument): PdfFontSet {
  const hasCond = fs.existsSync(FONT_COND_PATH);
  const hasBold = fs.existsSync(FONT_BOLD_PATH);

  if (hasCond) {
    doc.registerFont("inout-cond", FONT_COND_PATH);
  }
  if (hasBold) {
    doc.registerFont("inout-bold", FONT_BOLD_PATH);
  }

  return {
    cond: hasCond ? "inout-cond" : "Helvetica",
    bold: hasBold ? "inout-bold" : "Helvetica-Bold",
    regular: "Helvetica",
  };
}

/** Draws the In&Out apple icon + wordmark lockup at `(x, y)`. */
export function drawPdfBrandWordmark(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  options: { x: number; y: number; tone: "light" | "dark" },
) {
  const { x, y, tone } = options;
  const textColor = tone === "light" ? PDF_COLORS.white : PDF_COLORS.ink;
  const subColor = tone === "light" ? "#a3a3a3" : PDF_COLORS.muted;

  let textOffsetX = 0;
  if (fs.existsSync(APPLE_ICON_PATH)) {
    doc.image(APPLE_ICON_PATH, x, y, { width: 20 });
    textOffsetX = 26;
  }

  doc
    .font(fonts.bold)
    .fontSize(14)
    .fillColor(textColor)
    .text("In", x + textOffsetX, y + 1, { continued: true })
    .fillColor(PDF_COLORS.brand)
    .text("&", { continued: true })
    .fillColor(textColor)
    .text("Out");

  doc
    .font(fonts.cond)
    .fontSize(7.5)
    .fillColor(subColor)
    .text("CENTRO BELLEZA · MÁLAGA", x + textOffsetX, y + 16, { characterSpacing: 0.9 });
}

/** Draws a rounded status/category pill and returns its computed pixel width. */
export function drawPdfPill(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  options: {
    x: number;
    y: number;
    text: string;
    bgColor: string;
    textColor: string;
    fontSize?: number;
    padX?: number;
    padY?: number;
  },
): number {
  const fontSize = options.fontSize ?? 8.5;
  const padX = options.padX ?? 10;
  const padY = options.padY ?? 4.5;

  doc.font(fonts.bold).fontSize(fontSize);
  const textWidth = doc.widthOfString(options.text);
  const boxWidth = textWidth + padX * 2;
  const boxHeight = fontSize + padY * 2;

  doc.save();
  doc.roundedRect(options.x, options.y, boxWidth, boxHeight, boxHeight / 2).fill(options.bgColor);
  doc
    .fillColor(options.textColor)
    .text(options.text, options.x + padX, options.y + padY - 0.5, { lineBreak: false });
  doc.restore();

  return boxWidth;
}

/** Formats Euro values cleanly without `.00` for whole numbers. */
export function formatPdfEuro(amount: number): string {
  return formatEur(amount, { decimals: "auto" });
}

/** Truncates copy cleanly on word boundaries when exceeding `maxLength`. */
export function truncatePdfTextAtWord(text: string, maxLength: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) return trimmed;
  const slice = trimmed.slice(0, maxLength);
  const lastSpace = slice.lastIndexOf(" ");
  const clean = lastSpace > maxLength * 0.6 ? slice.slice(0, lastSpace) : slice;
  return `${clean.trimEnd()}...`;
}
