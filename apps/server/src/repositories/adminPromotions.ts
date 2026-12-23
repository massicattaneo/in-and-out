import {
  apiError,
  bonusCardDocSchema,
  getMadridDateStartEndMs,
  productDocSchema,
  promotionDocSchema,
  toMadridClosureDateSpan,
  treatmentDocSchema,
  type AdminPromotionDetail,
  type AdminPromotionTargetOption,
  type ApiError,
  type CreateAdminPromotionInput,
  type DeleteAdminPromotionInput,
  type ListAdminPromotionsOutput,
  type UpdateAdminPromotionInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { sanitizeAdminHtml } from "./adminHtmlSanitizer.js";

function toPromotionDetail(raw: ReturnType<typeof promotionDocSchema.parse>): AdminPromotionDetail {
  const { fromDate, toDate } = toMadridClosureDateSpan(raw.from, raw.to);
  return {
    id: raw.id,
    title: raw.title,
    description: raw.description,
    translations: raw.translations,
    photo: raw.photo,
    from: raw.from,
    to: raw.to,
    fromDate,
    toDate,
    discounts: raw.discounts.map((d) => ({ ...d })),
    created: raw.created,
  };
}

function sanitizeTranslations(
  translations: CreateAdminPromotionInput["translations"],
): CreateAdminPromotionInput["translations"] {
  if (!translations?.en) return undefined;
  return {
    en: {
      title: translations.en.title.trim(),
      description: sanitizeAdminHtml(translations.en.description),
    },
  };
}

function parseActivePromotions(rawPromos: unknown[]): AdminPromotionDetail[] {
  const promotions: AdminPromotionDetail[] = [];
  for (const raw of rawPromos) {
    const parsed = promotionDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) continue;
    promotions.push(toPromotionDetail(parsed.data));
  }
  promotions.sort((a, b) => b.from - a.from);
  return promotions;
}

function parseTreatmentTargets(rawTreatments: unknown[]): AdminPromotionTargetOption[] {
  const targets: AdminPromotionTargetOption[] = [];
  for (const raw of rawTreatments) {
    const parsed = treatmentDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) continue;
    targets.push({
      id: parsed.data.id,
      kind: "treatment",
      groupLabel: "Tratamientos",
      label: `${parsed.data.type}: ${parsed.data.title}`,
      price: parsed.data.price,
    });
  }
  return targets;
}

function parseProductTargets(rawProducts: unknown[]): AdminPromotionTargetOption[] {
  const targets: AdminPromotionTargetOption[] = [];
  for (const raw of rawProducts) {
    const parsed = productDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) continue;
    targets.push({
      id: parsed.data.id,
      kind: "product",
      groupLabel: "Productos",
      label: `${parsed.data.brand}: ${parsed.data.title}`,
      price: parsed.data.price,
    });
  }
  return targets;
}

function parseBonusTargets(rawBonuses: unknown[]): AdminPromotionTargetOption[] {
  const targets: AdminPromotionTargetOption[] = [];
  for (const raw of rawBonuses) {
    const parsed = bonusCardDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) continue;
    targets.push({
      id: parsed.data.id,
      kind: "bonus",
      groupLabel: "Bonos",
      label: parsed.data.title,
      price: parsed.data.price,
    });
  }
  return targets;
}

export async function listAdminPromotions(db: Db): Promise<ListAdminPromotionsOutput> {
  const [rawPromos, rawTreatments, rawProducts, rawBonuses] = await Promise.all([
    db
      .collection("promotions")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("treatments")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("products")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("bonusCards")
      .find({ deleted: { $ne: true } })
      .toArray(),
  ]);

  const promotions = parseActivePromotions(rawPromos);
  const targets: AdminPromotionTargetOption[] = [
    ...parseTreatmentTargets(rawTreatments),
    ...parseProductTargets(rawProducts),
    ...parseBonusTargets(rawBonuses),
  ];

  targets.sort((a, b) =>
    `${a.groupLabel} ${a.label}`.localeCompare(`${b.groupLabel} ${b.label}`, "es"),
  );

  return { promotions, targets };
}

export function createAdminPromotion(
  db: Db,
  input: CreateAdminPromotionInput,
): ResultAsync<AdminPromotionDetail, ApiError> {
  if (input.fromDate > input.toDate) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "La fecha de inicio no puede ser posterior a la fecha de fin.",
        service: "admin-promotions",
      }),
    );
  }

  return ResultAsync.fromPromise(db.collection("promotions").find({}).toArray(), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load promotions",
      service: "admin-promotions",
      originalError: error,
    }),
  ).andThen((rawDocs) => {
    let maxNum = 0;
    for (const raw of rawDocs) {
      const rawId = String((raw as { id?: unknown }).id ?? "");
      const num = Number(rawId.replace("PROM-", ""));
      if (Number.isFinite(num) && num > maxNum) {
        maxNum = num;
      }
    }

    const nextId = `PROM-${maxNum + 1}` as AdminPromotionDetail["id"];
    const _id = new ObjectId();
    const from = getMadridDateStartEndMs(input.fromDate).startMs;
    const to = getMadridDateStartEndMs(input.toDate).endMs;
    const translations = sanitizeTranslations(input.translations);
    const doc = {
      _id,
      id: nextId,
      created: Date.now(),
      title: input.title.trim(),
      from,
      to,
      hashtags: "",
      photo: input.photo.trim(),
      discounts: input.discounts.map((d) => ({ ...d })),
      description: sanitizeAdminHtml(input.description),
      ...(translations ? { translations } : {}),
      deleted: false,
    };

    return ResultAsync.fromPromise(db.collection("promotions").insertOne(doc), (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create promotion",
        service: "admin-promotions",
        originalError: error,
      }),
    ).map(() => toPromotionDetail(promotionDocSchema.parse({ ...doc, _id: _id.toHexString() })));
  });
}

export function updateAdminPromotion(
  db: Db,
  input: UpdateAdminPromotionInput,
): ResultAsync<AdminPromotionDetail, ApiError> {
  if (input.fromDate > input.toDate) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "La fecha de inicio no puede ser posterior a la fecha de fin.",
        service: "admin-promotions",
      }),
    );
  }

  return ResultAsync.fromPromise(db.collection("promotions").findOne({ id: input.id }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load promotion",
      service: "admin-promotions",
      originalError: error,
    }),
  ).andThen((existingRaw) => {
    const existingParsed = existingRaw ? promotionDocSchema.safeParse(existingRaw) : null;
    if (!existingRaw || !existingParsed?.success) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Promoción no encontrada (${input.id})`,
          service: "admin-promotions",
        }),
      );
    }

    const from = getMadridDateStartEndMs(input.fromDate).startMs;
    const to = getMadridDateStartEndMs(input.toDate).endMs;
    const translations = sanitizeTranslations(input.translations);
    const setFields = {
      title: input.title.trim(),
      from,
      to,
      photo: input.photo.trim(),
      discounts: input.discounts.map((d) => ({ ...d })),
      description: sanitizeAdminHtml(input.description),
      ...(translations ? { translations } : {}),
    };

    const updateOp = translations
      ? { $set: setFields }
      : { $set: setFields, $unset: { translations: "" as const } };

    return ResultAsync.fromPromise(
      db.collection("promotions").updateOne({ _id: existingRaw._id }, updateOp),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update promotion",
          service: "admin-promotions",
          originalError: error,
        }),
    ).map(() => toPromotionDetail({ ...existingParsed.data, ...setFields, translations }));
  });
}

export function softDeleteAdminPromotion(
  db: Db,
  input: DeleteAdminPromotionInput,
): ResultAsync<{ deleted: true; id: string }, ApiError> {
  return ResultAsync.fromPromise(db.collection("promotions").findOne({ id: input.id }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load promotion",
      service: "admin-promotions",
      originalError: error,
    }),
  ).andThen((existingRaw) => {
    if (!existingRaw) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Promoción no encontrada (${input.id})`,
          service: "admin-promotions",
        }),
      );
    }

    return ResultAsync.fromPromise(
      db.collection("promotions").updateOne({ _id: existingRaw._id }, { $set: { deleted: true } }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to delete promotion",
          service: "admin-promotions",
          originalError: error,
        }),
    ).map(() => ({ deleted: true as const, id: input.id }));
  });
}
