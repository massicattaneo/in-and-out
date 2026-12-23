import { execFile } from "child_process";
import { randomBytes } from "crypto";
import { mkdtemp, readFile, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { extractImages, extractText, getDocumentProxy } from "unpdf";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

/**
 * Extracts plain text and page count from a PDF buffer using `unpdf`.
 */
export async function extractTextFromPdfBuffer(
  pdfBuffer: Buffer,
): Promise<{ text: string; pageCount: number | null }> {
  try {
    const bytes = new Uint8Array(pdfBuffer);
    const pdf = await getDocumentProxy(bytes);
    const pageCount = typeof pdf.numPages === "number" ? pdf.numPages : null;
    const { text } = await extractText(pdf, { mergePages: true });
    return {
      text: typeof text === "string" ? text : "",
      pageCount,
    };
  } catch {
    return { text: "", pageCount: null };
  }
}

async function readFirstNonEmptyPng(candidates: readonly string[]): Promise<Buffer | null> {
  for (const candidate of candidates) {
    try {
      const buf = await readFile(candidate);
      if (buf.byteLength > 0) return buf;
    } catch {
      // Try next padding format
    }
  }
  return null;
}

async function renderPdfPagesWithPdftoppm(
  inputPath: string,
  workDir: string,
  maxPages: number,
): Promise<Buffer[]> {
  try {
    const outPrefix = join(workDir, "page");
    await execFileAsync(
      "pdftoppm",
      ["-png", "-r", "180", "-f", "1", "-l", String(maxPages), inputPath, outPrefix],
      { timeout: 30_000 },
    );
    const rendered: Buffer[] = [];
    for (let page = 1; page <= maxPages; page += 1) {
      const png = await readFirstNonEmptyPng([
        join(workDir, `page-${page}.png`),
        join(workDir, `page-${String(page).padStart(2, "0")}.png`),
        join(workDir, `page-${String(page).padStart(3, "0")}.png`),
      ]);
      if (png) rendered.push(png);
    }
    return rendered;
  } catch {
    // pdftoppm not available; caller falls through to macOS sips
    return [];
  }
}

async function writeSinglePdfPage(
  srcDoc: PDFDocument,
  pageIndex: number,
  workDir: string,
): Promise<string | null> {
  const singleDoc = await PDFDocument.create();
  const [copied] = await singleDoc.copyPages(srcDoc, [pageIndex]);
  if (!copied) return null;
  singleDoc.addPage(copied);
  const singlePdfPath = join(workDir, `single-${pageIndex + 1}.pdf`);
  await writeFile(singlePdfPath, await singleDoc.save());
  return singlePdfPath;
}

async function renderSinglePageWithSips(params: {
  srcDoc: PDFDocument;
  pageIndex: number;
  inputPath: string;
  workDir: string;
}): Promise<Buffer | null> {
  const singlePdfPath =
    params.srcDoc.getPageCount() > 1
      ? await writeSinglePdfPage(params.srcDoc, params.pageIndex, params.workDir)
      : params.inputPath;
  if (!singlePdfPath) return null;

  const outPng = join(params.workDir, `sips-${params.pageIndex + 1}.png`);
  await execFileAsync(
    "sips",
    ["-s", "format", "png", "--resampleWidth", "1600", singlePdfPath, "--out", outPng],
    { timeout: 25_000 },
  );
  const pngBuf = await readFile(outPng);
  return pngBuf.byteLength > 0 ? pngBuf : null;
}

async function renderPdfPagesWithSips(
  pdfBuffer: Buffer,
  inputPath: string,
  workDir: string,
  maxPages: number,
): Promise<Buffer[]> {
  // Split up to maxPages using pdf-lib so macOS `sips` renders every page individually
  const srcDoc = await PDFDocument.load(pdfBuffer, { ignoreEncryption: true });
  const totalPages = Math.min(srcDoc.getPageCount(), maxPages);
  const rendered: Buffer[] = [];

  for (let pageIndex = 0; pageIndex < totalPages; pageIndex += 1) {
    const pngBuf = await renderSinglePageWithSips({ srcDoc, pageIndex, inputPath, workDir });
    if (pngBuf) rendered.push(pngBuf);
  }
  return rendered;
}

async function renderPdfPagesWithSystemTool(
  pdfBuffer: Buffer,
  maxPages: number,
): Promise<Buffer[]> {
  const workDir = await mkdtemp(join(tmpdir(), `inout-ocr-${randomBytes(4).toString("hex")}-`));
  try {
    const inputPath = join(workDir, "input.pdf");
    await writeFile(inputPath, pdfBuffer);

    const pdftoppmPages = await renderPdfPagesWithPdftoppm(inputPath, workDir, maxPages);
    if (pdftoppmPages.length > 0) return pdftoppmPages;

    if (process.platform === "darwin") {
      return await renderPdfPagesWithSips(pdfBuffer, inputPath, workDir, maxPages);
    }

    return [];
  } catch {
    return [];
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function extractEmbeddedImagesFallback(
  pdfBuffer: Buffer,
  maxPages: number,
): Promise<Buffer[]> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(pdfBuffer));
    const totalPages = Math.min(typeof pdf.numPages === "number" ? pdf.numPages : 1, maxPages);
    const images: Buffer[] = [];

    for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
      const pageImgs = await extractImages(pdf, pageNum, { format: "png" });
      // Pick the largest meaningful image on the page (e.g. a full-page scan)
      const largest = pageImgs
        .filter((img) => img.width >= 200 && img.height >= 200)
        .sort((a, b) => b.width * b.height - a.width * a.height)[0];
      if (largest) {
        const optimized = await sharp(Buffer.from(largest.data))
          .resize({ width: 1600, withoutEnlargement: true })
          .png()
          .toBuffer();
        images.push(optimized);
      }
    }
    return images;
  } catch {
    return [];
  }
}

/**
 * Renders up to `maxPages` pages of a PDF (or optimizes a direct image buffer) into PNG buffers
 * suitable for local vision/OCR models like `glm-ocr`.
 */
export async function renderInvoiceToPngBuffers(
  buffer: Buffer,
  mimeType = "application/pdf",
  maxPages = 3,
): Promise<Buffer[]> {
  if (mimeType.toLowerCase().startsWith("image/")) {
    try {
      const png = await sharp(buffer)
        .resize({ width: 1600, withoutEnlargement: true })
        .png()
        .toBuffer();
      return [png];
    } catch {
      return [];
    }
  }

  const fromSystemTool = await renderPdfPagesWithSystemTool(buffer, maxPages);
  if (fromSystemTool.length > 0) return fromSystemTool;

  return extractEmbeddedImagesFallback(buffer, maxPages);
}
