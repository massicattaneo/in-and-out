import { z } from "zod";

export const MAX_CAREERS_CV_BYTES = 5 * 1024 * 1024;
export const MAX_CAREERS_UPLOAD_REQUEST_BYTES = 6 * 1024 * 1024;

export const CAREERS_ALLOWED_EXTENSIONS = [".pdf", ".doc", ".docx"] as const;

export const CAREERS_ALLOWED_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

export const CAREERS_ROLE_IDS = [
  "threading",
  "esthetician",
  "nails",
  "massage",
  "reception",
  "other",
] as const;

export type CareersRoleId = (typeof CAREERS_ROLE_IDS)[number];

export const careerApplicationResponseSchema = z.object({
  id: z.string().min(1),
  submitted: z.literal(true),
  name: z.string().min(1),
  fileName: z.string().min(1),
  fileSize: z.number().int().positive(),
});

export type CareerApplicationResponse = z.infer<typeof careerApplicationResponseSchema>;
