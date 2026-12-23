import type { PublicGift, PublicTreatment } from "@in-and-out/domain";

export interface ParsedGiftParam {
  orderId: string;
  index: number;
  valid: boolean;
}

export interface GroupedGiftTreatment {
  id: string;
  quantity: number;
  usedCount: number;
  treatment?: PublicTreatment;
}

export function parseGiftParam(rawParam: string): ParsedGiftParam {
  const trimmed = rawParam.trim();
  const dashIndex = trimmed.lastIndexOf("-");
  if (!trimmed || dashIndex <= 0 || dashIndex >= trimmed.length - 1) {
    return { orderId: "", index: -1, valid: false };
  }
  const orderId = trimmed.slice(0, dashIndex);
  const index = Number(trimmed.slice(dashIndex + 1));
  if (!orderId || !Number.isInteger(index) || index < 0) {
    return { orderId: "", index: -1, valid: false };
  }
  return { orderId, index, valid: true };
}

export function groupGiftTreatments(
  gift: PublicGift | null | undefined,
  treatments: PublicTreatment[],
): GroupedGiftTreatment[] {
  if (!gift) return [];

  const byId = new Map<string, PublicTreatment>();
  for (const treatment of treatments) {
    byId.set(treatment.id, treatment);
  }

  const buckets = new Map<string, GroupedGiftTreatment>();
  for (const item of gift.cart) {
    const existing = buckets.get(item.id) ?? {
      id: item.id,
      quantity: 0,
      usedCount: 0,
      treatment: byId.get(item.id),
    };
    existing.quantity += 1;
    if (item.used) {
      existing.usedCount += 1;
    }
    buckets.set(item.id, existing);
  }

  return Array.from(buckets.values());
}
