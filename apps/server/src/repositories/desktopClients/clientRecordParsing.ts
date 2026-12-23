import { desktopClientSummarySchema, type DesktopClientSummary } from "@in-and-out/domain";
import { ObjectId } from "mongodb";

export function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

export function asStringOrEmpty(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function asCleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function asOptionalNonEmptyString(value: unknown): string | null {
  const trimmed = asCleanString(value);
  return trimmed.length > 0 ? trimmed : null;
}

export function asOptionalTimestamp(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

export function asNonNegativeInt(value: unknown): number {
  return typeof value === "number" && value >= 0 ? Math.trunc(value) : 0;
}

export function asOptionalFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function asIdString(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    isObjectRecord(value) &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString();
  }
  return "";
}

export function buildDesktopClientIdFilter(trimmedId: string) {
  return ObjectId.isValid(trimmedId)
    ? { $or: [{ _id: new ObjectId(trimmedId) }, { _id: trimmedId as unknown as ObjectId }] }
    : { _id: trimmedId as unknown as ObjectId };
}

export function normalizeClientDoc(raw: Record<string, unknown>): DesktopClientSummary | null {
  const id = asIdString(raw._id);
  if (!id) return null;

  return desktopClientSummarySchema.parse({
    id,
    name: asStringOrEmpty(raw.name),
    surname: asStringOrEmpty(raw.surname),
    tel: asStringOrEmpty(raw.tel),
    email: asStringOrEmpty(raw.email),
    user: asStringOrEmpty(raw.user),
  });
}
