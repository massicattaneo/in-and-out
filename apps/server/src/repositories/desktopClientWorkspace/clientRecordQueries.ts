import type { DesktopClientCashItem, DesktopUser, LegacyCenterId } from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { fetchActivePhysicalCenters } from "../centers.js";
import { resolveDesktopAllowedCenters } from "../desktopAuth.js";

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

export function buildMongoIdFilter(id: string) {
  const trimmed = id.trim();
  return ObjectId.isValid(trimmed)
    ? { $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed as unknown as ObjectId }] }
    : { _id: trimmed as unknown as ObjectId };
}

export function buildFieldIdMatch(field: string, id: string): Record<string, unknown> {
  const trimmed = id.trim();
  if (ObjectId.isValid(trimmed)) {
    return { $or: [{ [field]: trimmed }, { [field]: new ObjectId(trimmed) }] };
  }
  return { [field]: trimmed };
}

export function readFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function readString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function cloneOrderCart(rawCart: unknown): unknown[] {
  if (!Array.isArray(rawCart)) return [];
  return rawCart.map((entry) =>
    entry && typeof entry === "object" ? { ...(entry as Record<string, unknown>) } : entry,
  );
}

export function expandBonusCardTreatments(rawTreatments: unknown): string[] {
  if (!Array.isArray(rawTreatments)) return [];
  return rawTreatments.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const item = entry as Record<string, unknown>;
    if (typeof item.id !== "string" || typeof item.quantity !== "number") return [];
    return new Array<string>(Math.max(0, Math.trunc(item.quantity))).fill(item.id);
  });
}

export function resolveActorCenterId(
  desktopUser: DesktopUser,
  editableCenters: readonly { id: LegacyCenterId }[],
  explicitCenterId?: LegacyCenterId,
): LegacyCenterId {
  if (explicitCenterId && editableCenters.some((c) => c.id === explicitCenterId)) {
    return explicitCenterId;
  }
  if (desktopUser.kind === "center") {
    return desktopUser.id as LegacyCenterId;
  }
  return editableCenters[0]?.id ?? "salitre";
}

export async function resolveEditableCenterList(db: Db, desktopUser: DesktopUser) {
  const allPhysical = await fetchActivePhysicalCenters(db);
  const allowed = resolveDesktopAllowedCenters(desktopUser);
  const visible =
    allowed.length === 0 ? allPhysical : allPhysical.filter((c) => allowed.includes(c.id));
  return visible.map((c) => ({ id: c.id as LegacyCenterId, label: c.label }));
}

export function normalizeCashType(value: unknown): DesktopClientCashItem["type"] {
  if (value === "tarjeta" || value === "efectivo" || value === "stripe" || value === "sabadell") {
    return value;
  }
  return "efectivo";
}
