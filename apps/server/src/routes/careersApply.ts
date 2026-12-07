import {
  CAREERS_ALLOWED_EXTENSIONS,
  CAREERS_ALLOWED_MIME_TYPES,
  MAX_CAREERS_CV_BYTES,
  careerApplicationResponseSchema,
  type getPinoLogger,
} from "@in-and-out/domain";
import { randomUUID } from "crypto";
import type { Hono } from "hono";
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

function matchesDocumentSignature(ext: string, bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  // PDF: %PDF
  if (ext === ".pdf") {
    return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  }
  // DOCX (OOXML ZIP container): PK\x03\x04
  if (ext === ".docx") {
    return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  }
  // DOC (OLE2 compound document): D0 CF 11 E0
  if (ext === ".doc") {
    return bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  }
  return false;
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

/** Registers the multipart job application + CV upload endpoint (`POST /api/careers/apply`). */
export function registerCareersApplyRoute(app: Hono, options: RegisterCareersApplyRouteOptions) {
  const careersEmail = options.careersEmail?.trim() || "info@inandoutbelleza.es";

  app.post("/api/careers/apply", async (c) => {
    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch {
      return c.json({ error: "Invalid multipart form data" }, 400);
    }

    const parsedFields = applicationFieldsSchema.safeParse({
      name: readFormText(formData, "name") ?? "",
      email: readFormText(formData, "email") ?? "",
      phone: readFormText(formData, "phone") ?? "",
      role: readFormText(formData, "role") || undefined,
      centerLabel: readFormText(formData, "centerLabel") || undefined,
      message: readFormText(formData, "message") || undefined,
      locale: readFormText(formData, "locale") === "en" ? "en" : "es",
    });

    if (!parsedFields.success) {
      return c.json({ error: "Please complete all required fields with valid information." }, 400);
    }

    const rawFile = formData.get("cv");
    if (
      !rawFile ||
      typeof rawFile !== "object" ||
      !("arrayBuffer" in rawFile) ||
      !("name" in rawFile) ||
      !("size" in rawFile)
    ) {
      return c.json({ error: "CV file is required." }, 400);
    }

    const file = rawFile as File;
    if (file.size <= 0 || file.size > MAX_CAREERS_CV_BYTES) {
      return c.json({ error: "CV file must be between 1 byte and 5 MB." }, 400);
    }

    const safeFileName = sanitizeFileName(file.name);
    const ext = getFileExtension(safeFileName);
    if (!CAREERS_ALLOWED_EXTENSIONS.includes(ext as (typeof CAREERS_ALLOWED_EXTENSIONS)[number])) {
      return c.json({ error: "Only PDF, DOC, or DOCX files are accepted." }, 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!matchesDocumentSignature(ext, buffer)) {
      return c.json(
        { error: "Uploaded file contents do not match a valid PDF, DOC, or DOCX." },
        400,
      );
    }

    const contentType = resolveContentType(ext, file.type || "");
    const applicationId = `APP-${randomUUID().slice(0, 8).toUpperCase()}`;
    const fields = parsedFields.data;

    if (options.db) {
      try {
        await options.db.collection("careerApplications").insertOne({
          id: applicationId,
          name: fields.name,
          email: fields.email,
          phone: fields.phone,
          role: fields.role ?? null,
          centerLabel: fields.centerLabel ?? null,
          message: fields.message ?? null,
          fileName: safeFileName,
          fileSize: buffer.byteLength,
          contentType,
          locale: fields.locale,
          createdAt: Date.now(),
        });
      } catch (err) {
        options.logger.warn({ err, applicationId }, "Failed to persist career application record");
      }
    }

    if (options.mailer) {
      const { studioEmail, candidateEmail } = buildCareersApplicationEmails({
        applicationId,
        careersEmail,
        name: fields.name,
        email: fields.email,
        phone: fields.phone,
        role: fields.role,
        centerLabel: fields.centerLabel,
        message: fields.message,
        fileName: safeFileName,
        fileSize: buffer.byteLength,
        fileBuffer: buffer,
        contentType,
        locale: fields.locale,
      });

      try {
        await options.mailer.sendEmail(studioEmail);
        await options.mailer.sendEmail(candidateEmail);
      } catch (err) {
        options.logger.error({ err, applicationId }, "Failed to send career application email");
        return c.json({ error: "Could not deliver your application right now." }, 502);
      }
    }

    return c.json(
      careerApplicationResponseSchema.parse({
        id: applicationId,
        submitted: true,
        name: fields.name,
        fileName: safeFileName,
        fileSize: buffer.byteLength,
      }),
      201,
    );
  });
}
