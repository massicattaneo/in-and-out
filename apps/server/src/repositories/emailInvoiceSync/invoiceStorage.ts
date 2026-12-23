import { apiError, type ApiError, type QuarterKey } from "@in-and-out/domain";
import { createHash } from "crypto";
import { GridFSBucket, ObjectId, type Db } from "mongodb";
import { ResultAsync } from "neverthrow";
import { PDFDocument } from "pdf-lib";
import { Readable } from "stream";
import type { EmailInvoicesEnvConfig, ImapMailboxConfig } from "../../config/env.js";
import type { InvoiceAiFallbackConfig } from "../supplierInvoiceParser.js";

export const SUPPLIER_INVOICES_COLLECTION = "supplier_invoices";
export const EMAIL_SYNC_RUNS_COLLECTION = "email_sync_runs";
export const SUPPLIER_INVOICE_FILES_BUCKET = "supplier_invoice_files";

export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024; // 15 MB
export const MIN_IMAGE_INVOICE_BYTES = 25 * 1024; // 25 KB
export const INFO_MAILBOX_SCORE_THRESHOLD = 45;
export const DAY_MS = 24 * 60 * 60 * 1000;

export interface NormalizedEmailAttachment {
  filename: string;
  contentType: string;
  contentDisposition: string;
  cid?: string;
  size: number;
  content: Buffer;
}

export interface ParsedSyncEmail {
  uid: number;
  messageId: string | null;
  dateMs: number;
  fromName: string;
  fromEmail: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  attachments: NormalizedEmailAttachment[];
}

export type ImapEmailFetcher = (
  config: ImapMailboxConfig,
  window: { sinceDate: Date; beforeDate: Date },
) => Promise<ParsedSyncEmail[]>;

export interface BbvaCandidateDoc {
  id: string;
  date: number;
  description: string;
  amount: number;
  linkedInvoiceId: string | null;
  linkedInvoiceIds?: string[];
}

export function fromMongoPromise<T>(
  promise: Promise<T>,
  message: string,
): ResultAsync<T, ApiError> {
  return ResultAsync.fromPromise(promise, (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      service: "mongodb",
      message,
      originalError: error,
    }),
  );
}

export function asIdString(raw: unknown): string {
  if (!raw) return "";
  if (typeof raw === "string") return raw;
  if (raw instanceof ObjectId) return raw.toHexString();
  if (typeof raw === "object" && "toString" in raw && typeof raw.toString === "function") {
    return raw.toString();
  }
  return "";
}

export function toObjectIdIfValid(id: string): ObjectId | string {
  return ObjectId.isValid(id) ? new ObjectId(id) : id;
}

export function readStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter((item): item is string => typeof item === "string");
}

export function readOptionalString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export function readStringOrEmpty(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function readOptionalNumber(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

export function readNumberOrNow(value: unknown): number {
  return typeof value === "number" ? value : Date.now();
}

export function computeQuarterKeyFromMs(timestampMs: number): QuarterKey {
  const d = new Date(timestampMs);
  const year = d.getUTCFullYear();
  const quarter = Math.floor(d.getUTCMonth() / 3) + 1;
  return `${year}-Q${quarter}` as QuarterKey;
}

export function sha256Buffer(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

/**
 * Converts a JPG or PNG image buffer into a clean A4 PDF using `pdf-lib`.
 */
export async function convertImageBufferToA4Pdf(
  imageBuffer: Buffer,
  mimeType: string,
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 in points
  const lower = mimeType.toLowerCase();
  const embedded = lower.includes("png")
    ? await pdfDoc.embedPng(imageBuffer)
    : await pdfDoc.embedJpg(imageBuffer);

  const margin = 28;
  const maxWidth = page.getWidth() - margin * 2;
  const maxHeight = page.getHeight() - margin * 2;
  const scale = Math.min(maxWidth / embedded.width, maxHeight / embedded.height, 1);
  const drawWidth = embedded.width * scale;
  const drawHeight = embedded.height * scale;

  page.drawImage(embedded, {
    x: (page.getWidth() - drawWidth) / 2,
    y: page.getHeight() - margin - drawHeight,
    width: drawWidth,
    height: drawHeight,
  });

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

export async function storePdfInGridFs(
  db: Db,
  buffer: Buffer,
  filename: string,
  metadata: Record<string, unknown>,
): Promise<ObjectId> {
  const bucket = new GridFSBucket(db, { bucketName: SUPPLIER_INVOICE_FILES_BUCKET });
  return new Promise<ObjectId>((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(filename, {
      metadata: {
        ...metadata,
        contentType: "application/pdf",
      },
    });
    uploadStream.on("error", reject);
    uploadStream.on("finish", () => resolve(uploadStream.id as ObjectId));
    Readable.from(buffer).pipe(uploadStream);
  });
}

export async function readPdfFromGridFs(db: Db, fileId: string): Promise<Buffer | null> {
  if (!ObjectId.isValid(fileId)) return null;
  const bucket = new GridFSBucket(db, { bucketName: SUPPLIER_INVOICE_FILES_BUCKET });
  const objectId = new ObjectId(fileId);
  const existing = await bucket.find({ _id: objectId }).limit(1).toArray();
  if (existing.length === 0) return null;

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const stream = bucket.openDownloadStream(objectId);
    stream.on("data", (chunk: Buffer) => chunks.push(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

export function buildConfiguredAiFallbackConfig(
  config?: EmailInvoicesEnvConfig,
): InvoiceAiFallbackConfig {
  return {
    enabled: Boolean(config?.aiFallbackEnabled),
    provider: config?.aiProvider ?? "gemini",
    apiKey: config?.geminiApiKey,
    model: config?.geminiModel,
    ollamaBaseUrl: config?.ollamaBaseUrl,
    ollamaModel: config?.ollamaModel,
    ollamaStructuringModel: config?.ollamaStructuringModel,
  };
}

export function buildForcedAiFallbackConfig(
  config?: EmailInvoicesEnvConfig,
): InvoiceAiFallbackConfig {
  return {
    ...buildConfiguredAiFallbackConfig(config),
    enabled: true,
  };
}
