import type { AuthSessionUser } from "@in-and-out/domain";
import { ObjectId } from "mongodb";
import { getMadridDateParts } from "../booking.js";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildMongoIdFilter(id: string): Record<string, unknown> {
  const trimmed = id.trim();
  if (ObjectId.isValid(trimmed)) {
    return {
      $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed }, { id: trimmed }],
    };
  }
  return {
    $or: [{ _id: trimmed }, { id: trimmed }],
  };
}

export function buildLegacyUserIdClauses(id: string): Record<string, unknown>[] {
  if (ObjectId.isValid(id)) {
    return [{ _id: new ObjectId(id) }, { _id: id as unknown as ObjectId }];
  }
  return [{ _id: id as unknown as ObjectId }];
}

export function buildLegacyUserIdFilter(id: string): Record<string, unknown> {
  const clauses = buildLegacyUserIdClauses(id);
  return clauses.length === 1 ? clauses[0]! : { $or: clauses };
}

export function parseLocale(value: unknown): "es" | "en" | null {
  if (value === "es" || value === "en") return value;
  return null;
}

export function parseRole(value: unknown): "customer" | "worker" | "admin" {
  if (value === "worker" || value === "admin" || value === "customer") return value;
  return "customer";
}

export function cleanOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function formatMadridDateStr(timestampMs: number): string | null {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return null;
  const parts = getMadridDateParts(timestampMs);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

export function buildBookingClientMatch(customer: AuthSessionUser): Record<string, unknown> | null {
  if (!customer.emailVerified) return null;
  const clauses: Record<string, unknown>[] = [{ email: customer.email }];
  if (customer.legacyUserId) {
    clauses.push({ clientId: customer.legacyUserId });
  }
  return clauses.length === 1 ? clauses[0]! : { $or: clauses };
}

export function buildOrderClientMatch(customer: AuthSessionUser): Record<string, unknown> | null {
  if (!customer.emailVerified) return null;
  const clauses: Record<string, unknown>[] = [{ email: customer.email }];
  if (customer.legacyUserId) {
    clauses.push({ userId: customer.legacyUserId });
    if (ObjectId.isValid(customer.legacyUserId)) {
      clauses.push({ userId: new ObjectId(customer.legacyUserId) });
    }
  }
  return { $or: clauses };
}

export function buildCaseInsensitiveBookingClientMatch(customer: {
  email: string;
  emailVerified: boolean;
  legacyUserId: string | null;
}): Record<string, unknown> | null {
  if (!customer.emailVerified) return null;
  const normalized = normalizeEmail(customer.email);
  const clauses: Record<string, unknown>[] = [];
  if (normalized) {
    const caseInsensitive = new RegExp(`^${escapeRegex(normalized)}$`, "i");
    clauses.push({ email: normalized }, { email: caseInsensitive });
  }
  if (customer.legacyUserId) {
    clauses.push({ clientId: customer.legacyUserId });
  }
  if (clauses.length === 0) return null;
  return clauses.length === 1 ? clauses[0]! : { $or: clauses };
}
