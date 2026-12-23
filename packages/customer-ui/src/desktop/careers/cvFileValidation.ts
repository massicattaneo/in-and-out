import { stripTrailingSlashes } from "@in-and-out/domain";
import {
  CAREERS_ALLOWED_EXTENSIONS,
  MAX_CAREERS_CV_BYTES,
  type CareerApplicationResponse,
} from "@in-and-out/domain/careers";

export interface CareerApplicationDraft {
  name: string;
  email: string;
  phone: string;
  role: string;
  centerLabel: string;
  message: string;
  locale: string;
  cv: File;
}

export type CvFileValidationError = "invalid-type" | "invalid-size";

export function formatCvFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function isAllowedCvFile(file: File): boolean {
  const lower = file.name.trim().toLowerCase();
  return CAREERS_ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function validateCvFile(file: File): CvFileValidationError | null {
  if (!isAllowedCvFile(file)) {
    return "invalid-type";
  }
  if (file.size <= 0 || file.size > MAX_CAREERS_CV_BYTES) {
    return "invalid-size";
  }
  return null;
}

export function buildCareerApplicationPayload(draft: CareerApplicationDraft): FormData {
  const formData = new FormData();
  formData.append("name", draft.name.trim());
  formData.append("email", draft.email.trim());
  formData.append("phone", draft.phone.trim());
  formData.append("role", draft.role);
  if (draft.centerLabel.trim()) {
    formData.append("centerLabel", draft.centerLabel.trim());
  }
  if (draft.message.trim()) {
    formData.append("message", draft.message.trim());
  }
  formData.append("locale", draft.locale);
  formData.append("cv", draft.cv);
  return formData;
}

export async function submitCareerApplicationRequest(params: {
  apiBaseUrl: string;
  formData: FormData;
  fallbackError: string;
}): Promise<CareerApplicationResponse> {
  const baseUrl = stripTrailingSlashes(params.apiBaseUrl.trim());
  const response = await fetch(`${baseUrl}/api/careers/apply`, {
    method: "POST",
    body: params.formData,
    credentials: "include",
  });
  const payload = (await response.json().catch(() => ({}))) as
    CareerApplicationResponse | { error?: string };
  if (!response.ok || !("submitted" in payload)) {
    throw new Error("error" in payload && payload.error ? payload.error : params.fallbackError);
  }
  return payload;
}
