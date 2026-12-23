import {
  desktopBillInfoSchema,
  legacyCenterIdSchema,
  type DesktopBillInfo,
  type LegacyCenterId,
} from "@in-and-out/domain";
import { ObjectId } from "mongodb";

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function asIdString(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    value !== null &&
    typeof value === "object" &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString();
  }
  return "";
}

export function buildMongoIdFilter(id: string): Record<string, unknown> {
  const trimmed = id.trim();
  return ObjectId.isValid(trimmed)
    ? { $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed as unknown as ObjectId }] }
    : { _id: trimmed as unknown as ObjectId };
}

export function buildClientIdMatch(clientId: string): Record<string, unknown> {
  const trimmed = clientId.trim();
  if (ObjectId.isValid(trimmed)) {
    return { $or: [{ clientId: trimmed }, { clientId: new ObjectId(trimmed) }] };
  }
  return { clientId: trimmed };
}

export function normalizeBillNumber(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

export function normalizeCenterId(value: unknown): LegacyCenterId {
  const parsed = legacyCenterIdSchema.safeParse(value);
  return parsed.success ? parsed.data : "salitre";
}

export function readFiniteAmount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function readTrimmedField(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === "string" ? value.trim() : "";
}

export function normalizeBillRecipient(raw: unknown): DesktopBillInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const recipient = {
    name: readTrimmedField(record, "name"),
    nif: readTrimmedField(record, "nif"),
    address: readTrimmedField(record, "address"),
    city: readTrimmedField(record, "city"),
    cap: readTrimmedField(record, "cap"),
  };
  if (Object.values(recipient).every((value) => value.length === 0)) return null;
  return desktopBillInfoSchema.parse(recipient);
}

export function trimBillRecipient(recipient: DesktopBillInfo): DesktopBillInfo {
  return {
    name: recipient.name.trim(),
    nif: recipient.nif.trim(),
    address: recipient.address.trim(),
    city: recipient.city.trim(),
    cap: recipient.cap.trim(),
  };
}

export function hasCompleteBillRecipient(
  recipient: DesktopBillInfo | null,
): recipient is DesktopBillInfo {
  return Boolean(
    recipient &&
    recipient.name &&
    recipient.nif &&
    recipient.address &&
    recipient.city &&
    recipient.cap,
  );
}

/** Builds a signed inline-preview URL path for a client's daily invoice PDF. */
export function buildSignedBillPdfViewPath(
  clientId: string,
  dateStr: string,
  token: string,
): string {
  const params = new URLSearchParams({ token });
  return `/api/pdf/bill/${encodeURIComponent(clientId)}/${encodeURIComponent(dateStr)}?${params.toString()}`;
}

/** Builds a signed attachment-download URL path for a client's daily invoice PDF. */
export function buildSignedBillPdfDownloadPath(
  clientId: string,
  dateStr: string,
  token: string,
): string {
  const params = new URLSearchParams({ token, download: "1" });
  return `/api/pdf/bill/${encodeURIComponent(clientId)}/${encodeURIComponent(dateStr)}?${params.toString()}`;
}
