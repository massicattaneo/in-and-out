import {
  CAREERS_ALLOWED_EXTENSIONS,
  CAREERS_ALLOWED_MIME_TYPES,
  MAX_CAREERS_CV_BYTES,
  careerApplicationResponseSchema,
  type getPinoLogger,
} from "@in-and-out/domain";
import { randomUUID } from "crypto";
import type { Context, Hono } from "hono";
import type { Db } from "mongodb";
import { z } from "zod";
import { buildCareersApplicationEmails, type AuthMailer } from "../auth/mailer.js";

export interface RegisterCareersApplyRouteOptions {
  db?: Db;
  mailer?: AuthMailer;
  careersEmail?: string;
  logger: ReturnType<typeof getPinoLogger>;
}

const applicationFieldsSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().min(6).max(30),
  role: z.string().trim().max(80).optional(),
  centerLabel: z.string().trim().max(80).optional(),
  message: z.string().trim().max(2000).optional(),
  locale: z.enum(["es", "en"]).default("es"),
});

function sanitizeFileName(rawName: string): string {
  const baseName = rawName.split(/[\\/]/).pop() ?? "cv.pdf";
  const cleaned = baseName.replace(/[^\w.\- ()]/g, "_").trim();
  return cleaned || "cv.pdf";
}

function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : "";
}

const DOCUMENT_SIGNATURES: Readonly<Record<string, readonly number[]>> = {
  // PDF: %PDF
  ".pdf": [0x25, 0x50, 0x44, 0x46],
  // DOCX (OOXML ZIP container): PK\x03\x04
  ".docx": [0x50, 0x4b, 0x03, 0x04],
  // DOC (OLE2 compound document): D0 CF 11 E0
  ".doc": [0xd0, 0xcf, 0x11, 0xe0],
};

function matchesDocumentSignature(ext: string, bytes: Uint8Array): boolean {
  const signature = DOCUMENT_SIGNATURES[ext];
  if (!signature || bytes.length < signature.length) return false;
  return signature.every((byte, index) => bytes[index] === byte);
}

function resolveContentType(ext: string, rawMime: string): string {
  const normalized = rawMime.toLowerCase().split(";")[0]?.trim() ?? "";
  if (
    CAREERS_ALLOWED_MIME_TYPES.includes(normalized as (typeof CAREERS_ALLOWED_MIME_TYPES)[number])
  ) {
    return normalized;
  }
  if (ext === ".pdf") return "application/pdf";
  if (ext === ".docx") {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  return "application/msword";
}

function readFormText(formData: FormData, key: string): string | undefined {
  const val = formData.get(key);
  return typeof val === "string" ? val : undefined;
}

type ApplicationFields = z.infer<typeof applicationFieldsSchema>;

interface ValidatedCvFile {
  fileName: string;
  buffer: Buffer;
  contentType: string;
}

type CvValidationResult = { ok: true; file: ValidatedCvFile } | { ok: false; error: string };

function parseApplicationFields(formData: FormData) {
  return applicationFieldsSchema.safeParse({
    name: readFormText(formData, "name") ?? "",
    email: readFormText(formData, "email") ?? "",
    phone: readFormText(formData, "phone") ?? "",
    role: readFormText(formData, "role") || undefined,
    centerLabel: readFormText(formData, "centerLabel") || undefined,
    message: readFormText(formData, "message") || undefined,
    locale: readFormText(formData, "locale") === "en" ? "en" : "es",
  });
}

function isUploadedFile(value: unknown): value is File {
  return (
    typeof value === "object" &&
    value !== null &&
    "arrayBuffer" in value &&
    "name" in value &&
    "size" in value
  );
}

async function validateCvAttachment(formData: FormData): Promise<CvValidationResult> {
  const rawFile = formData.get("cv");
  if (!isUploadedFile(rawFile)) {
    return { ok: false, error: "CV file is required." };
  }

  if (rawFile.size <= 0 || rawFile.size > MAX_CAREERS_CV_BYTES) {
    return { ok: false, error: "CV file must be between 1 byte and 5 MB." };
  }

  const safeFileName = sanitizeFileName(rawFile.name);
  const ext = getFileExtension(safeFileName);
  if (!CAREERS_ALLOWED_EXTENSIONS.includes(ext as (typeof CAREERS_ALLOWED_EXTENSIONS)[number])) {
    return { ok: false, error: "Only PDF, DOC, or DOCX files are accepted." };
  }

  const buffer = Buffer.from(await rawFile.arrayBuffer());
  if (!matchesDocumentSignature(ext, buffer)) {
    return {
      ok: false,
      error: "Uploaded file contents do not match a valid PDF, DOC, or DOCX.",
    };
  }

  return {
    ok: true,
    file: {
      fileName: safeFileName,
      buffer,
      contentType: resolveContentType(ext, rawFile.type || ""),
    },
  };
}

async function persistCareerApplication(params: {
  db: Db;
  logger: ReturnType<typeof getPinoLogger>;
  applicationId: string;
  fields: ApplicationFields;
  cv: ValidatedCvFile;
}): Promise<void> {
  const { db, logger, applicationId, fields, cv } = params;
  try {
    await db.collection("careerApplications").insertOne({
      id: applicationId,
      name: fields.name,
      email: fields.email,
      phone: fields.phone,
      role: fields.role ?? null,
      centerLabel: fields.centerLabel ?? null,
      message: fields.message ?? null,
      fileName: cv.fileName,
      fileSize: cv.buffer.byteLength,
      contentType: cv.contentType,
      locale: fields.locale,
      createdAt: Date.now(),
    });
  } catch (err) {
    logger.warn({ err, applicationId }, "Failed to persist career application record");
  }
}

async function sendCareerApplicationEmails(params: {
  mailer: AuthMailer;
  logger: ReturnType<typeof getPinoLogger>;
  careersEmail: string;
  applicationId: string;
  fields: ApplicationFields;
  cv: ValidatedCvFile;
}): Promise<boolean> {
  const { mailer, logger, careersEmail, applicationId, fields, cv } = params;
  const { studioEmail, candidateEmail } = buildCareersApplicationEmails({
    applicationId,
    careersEmail,
    name: fields.name,
    email: fields.email,
    phone: fields.phone,
    role: fields.role,
    centerLabel: fields.centerLabel,
    message: fields.message,
    fileName: cv.fileName,
    fileSize: cv.buffer.byteLength,
    fileBuffer: cv.buffer,
    contentType: cv.contentType,
    locale: fields.locale,
  });

  try {
    await mailer.sendEmail(studioEmail);
    await mailer.sendEmail(candidateEmail);
    return true;
  } catch (err) {
    logger.error({ err, applicationId }, "Failed to send career application email");
    return false;
  }
}

async function handleCareersApplyRequest(
  c: Context,
  options: RegisterCareersApplyRouteOptions,
  careersEmail: string,
) {
  let formData: FormData;
  try {
    formData = await c.req.formData();
  } catch {
    return c.json({ error: "Invalid multipart form data" }, 400);
  }

  const parsedFields = parseApplicationFields(formData);
  if (!parsedFields.success) {
    return c.json({ error: "Please complete all required fields with valid information." }, 400);
  }

  const cvResult = await validateCvAttachment(formData);
  if (!cvResult.ok) {
    return c.json({ error: cvResult.error }, 400);
  }

  const applicationId = `APP-${randomUUID().slice(0, 8).toUpperCase()}`;
  const fields = parsedFields.data;
  const cv = cvResult.file;

  if (options.db) {
    await persistCareerApplication({
      db: options.db,
      logger: options.logger,
      applicationId,
      fields,
      cv,
    });
  }

  if (options.mailer) {
    const delivered = await sendCareerApplicationEmails({
      mailer: options.mailer,
      logger: options.logger,
      careersEmail,
      applicationId,
      fields,
      cv,
    });
    if (!delivered) {
      return c.json({ error: "Could not deliver your application right now." }, 502);
    }
  }

  return c.json(
    careerApplicationResponseSchema.parse({
      id: applicationId,
      submitted: true,
      name: fields.name,
      fileName: cv.fileName,
      fileSize: cv.buffer.byteLength,
    }),
    201,
  );
}

/** Registers the multipart job application + CV upload endpoint (`POST /api/careers/apply`). */
export function registerCareersApplyRoute(app: Hono, options: RegisterCareersApplyRouteOptions) {
  const careersEmail = options.careersEmail?.trim() || "info@inandoutbelleza.es";
  app.post("/api/careers/apply", (c) => handleCareersApplyRequest(c, options, careersEmail));
}
