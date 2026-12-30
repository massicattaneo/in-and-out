import {
  canonicalizePublicWebOrigin,
  publicGiftSchema,
  stripHtmlTags,
  trimChar,
  type PublicGift,
  type PublicTreatment,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";

export interface GiftPdfTreatmentItem {
  id: string;
  quantity: number;
  title: string;
  type: string;
  description: string;
  averageDuration: number;
  bookingUrl?: string;
}

function slugifyText(value: string): string {
  return trimChar(
    value
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-"),
    "-",
  );
}

/** Strips HTML tags and common entities from legacy treatment descriptions. */
export function stripHtmlToPlainText(raw: string): string {
  return stripHtmlTags(raw, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function buildTreatmentBookingUrl(
  treatment: PublicTreatment,
  allTreatments: readonly PublicTreatment[],
  locale: "es" | "en",
  siteOrigin: string,
): string {
  const basePath = locale === "en" ? "/en/treatments" : "/es/tratamientos";
  const localizedType =
    locale === "en" && treatment.translations?.en.type
      ? treatment.translations.en.type
      : treatment.type;
  const localizedTitle =
    locale === "en" && treatment.translations?.en.title
      ? treatment.translations.en.title
      : treatment.title;

  const categorySlug = slugifyText(localizedType);
  const baseSlug = slugifyText(localizedTitle) || slugifyText(treatment.id);
  const duplicates = allTreatments.filter((other) => {
    const otherType =
      locale === "en" && other.translations?.en.type ? other.translations.en.type : other.type;
    const otherTitle =
      locale === "en" && other.translations?.en.title ? other.translations.en.title : other.title;
    return (
      slugifyText(otherType) === categorySlug &&
      (slugifyText(otherTitle) || slugifyText(other.id)) === baseSlug
    );
  });

  const treatmentSlug =
    duplicates.length > 1 ? `${baseSlug}-${slugifyText(treatment.id)}` : baseSlug;
  const normalizedOrigin = canonicalizePublicWebOrigin(siteOrigin);
  return `${normalizedOrigin}${basePath}/${categorySlug}/${treatmentSlug}?booking=true`;
}

/** Fetches a single paid gift card embedded inside an order document. */
export async function fetchPublicGiftByOrderAndIndex(
  db: Db,
  orderId: string,
  index: number,
): Promise<PublicGift | null> {
  const cleanOrderId = orderId.trim();
  if (!cleanOrderId || !Number.isInteger(index) || index < 0) {
    return null;
  }

  const filter = ObjectId.isValid(cleanOrderId)
    ? { $or: [{ _id: new ObjectId(cleanOrderId) }, { _id: cleanOrderId as unknown as ObjectId }] }
    : { _id: cleanOrderId as unknown as ObjectId };

  const order = await db.collection("orders").findOne(filter);
  if (!order || order.payed !== true || !Array.isArray(order.gifts)) {
    return null;
  }

  const targetGiftId = `${cleanOrderId}-${index}`;
  const found = order.gifts.find(
    (gift: unknown) =>
      typeof gift === "object" &&
      gift !== null &&
      "id" in gift &&
      (gift as { id: unknown }).id === targetGiftId,
  );

  if (!found) {
    return null;
  }

  const parsed = publicGiftSchema.safeParse(found);
  return parsed.success ? parsed.data : null;
}

function countMatchingTreatmentIds(
  treatmentIds: readonly string[],
  treatmentsById: ReadonlyMap<string, PublicTreatment>,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const rawId of treatmentIds) {
    const id = rawId.trim();
    if (!id || !treatmentsById.has(id)) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

function localizeGiftTreatmentFields(
  treatment: PublicTreatment,
  locale: "es" | "en",
): { title: string; type: string; description: string } {
  const en = treatment.translations?.en;
  if (locale !== "en" || !en) {
    return {
      title: treatment.title,
      type: treatment.type,
      description: treatment.description,
    };
  }

  return {
    title: en.title || treatment.title,
    type: en.type || treatment.type,
    description: en.description !== undefined ? en.description : treatment.description,
  };
}

/** Groups selected treatment IDs by quantity and enriches them for gift PDF rendering. */
export function groupGiftTreatments(
  treatments: readonly PublicTreatment[],
  treatmentIds: readonly string[],
  locale: "es" | "en",
  siteOrigin: string,
): GiftPdfTreatmentItem[] {
  const byId = new Map<string, PublicTreatment>();
  for (const treatment of treatments) {
    byId.set(treatment.id, treatment);
  }

  const counts = countMatchingTreatmentIds(treatmentIds, byId);
  const result: GiftPdfTreatmentItem[] = [];
  for (const [id, quantity] of counts.entries()) {
    const treatment = byId.get(id);
    if (!treatment) continue;

    const localized = localizeGiftTreatmentFields(treatment, locale);
    result.push({
      id,
      quantity,
      title: localized.title,
      type: localized.type,
      description: stripHtmlToPlainText(localized.description),
      averageDuration: treatment.averageDuration,
      bookingUrl: buildTreatmentBookingUrl(treatment, treatments, locale, siteOrigin),
    });
  }

  return result;
}
