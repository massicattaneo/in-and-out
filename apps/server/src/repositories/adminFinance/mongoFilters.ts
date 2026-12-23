import { ObjectId } from "mongodb";
import { getMadridDateParts } from "../booking.js";

export const BANK_DEPOSIT_DESCRIPTION = "Deposito en Banco";
export const ONE_DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_BILL_REF = "14";
export const CARD_PAYMENT_TYPES = new Set(["tarjeta", "stripe", "sabadell"]);

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function parseFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function parseOptionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export function normalizeBillNumber(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value) && value !== 0) return String(value);
  return null;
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

export function formatShortDateEs(timestampMs: number): string {
  const parts = getMadridDateParts(timestampMs);
  const day = String(parts.day).padStart(2, "0");
  const month = String(parts.month).padStart(2, "0");
  return `${day}/${month}/${parts.year}`;
}
