import {
  apiError,
  bonusCardDocSchema,
  getMadridDateStartEndMs,
  toMadridClosureDateSpan,
  treatmentDocSchema,
  type AdminBonusDetail,
  type AdminBonusTreatmentOption,
  type ApiError,
  type CreateAdminBonusInput,
  type DeleteAdminBonusInput,
  type ListAdminBonusesOutput,
  type UpdateAdminBonusInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { sanitizeAdminHtml } from "./adminHtmlSanitizer.js";

function clampPosition(pos: number): number {
  if (!Number.isFinite(pos)) return 5;
  return Math.min(5, Math.max(1, Math.round(pos)));
}

function toBonusDetail(raw: ReturnType<typeof bonusCardDocSchema.parse>): AdminBonusDetail {
  const { fromDate, toDate } = toMadridClosureDateSpan(raw.from, raw.to);
  return {
    id: raw.id,
    position: clampPosition(raw.position),
    title: raw.title,
    description: raw.description,
    translations: raw.translations,
    price: raw.price,
    credit: raw.credit,
    from: raw.from,
    to: raw.to,
    fromDate,
    toDate,
    treatments: raw.treatments.map((t) => ({ id: t.id, quantity: t.quantity })),
  };
}

function sanitizeTranslations(
  translations: CreateAdminBonusInput["translations"],
): CreateAdminBonusInput["translations"] {
  if (!translations?.en) return undefined;
  return {
    en: {
      title: translations.en.title.trim(),
      description: sanitizeAdminHtml(translations.en.description),
    },
  };
}

export async function listAdminBonuses(db: Db): Promise<ListAdminBonusesOutput> {
  const [rawBonuses, rawTreatments] = await Promise.all([
    db
      .collection("bonusCards")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("treatments")
      .find({ deleted: { $ne: true } })
      .toArray(),
  ]);

  const bonuses: AdminBonusDetail[] = [];
  for (const raw of rawBonuses) {
    const parsed = bonusCardDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) continue;
    bonuses.push(toBonusDetail(parsed.data));
  }
  bonuses.sort((a, b) => a.title.localeCompare(b.title, "es"));

  const treatments: AdminBonusTreatmentOption[] = [];
  for (const raw of rawTreatments) {
    const parsed = treatmentDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) continue;
    treatments.push({
      id: parsed.data.id,
      type: parsed.data.type,
      title: parsed.data.title,
      price: parsed.data.price,
    });
  }
  treatments.sort((a, b) => `${a.type}: ${a.title}`.localeCompare(`${b.type}: ${b.title}`, "es"));

  return { bonuses, treatments };
}

export function createAdminBonus(
  db: Db,
  input: CreateAdminBonusInput,
): ResultAsync<AdminBonusDetail, ApiError> {
  if (input.fromDate > input.toDate) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "La fecha de inicio no puede ser posterior a la fecha de fin.",
        service: "admin-bonuses",
      }),
    );
  }

  return ResultAsync.fromPromise(db.collection("bonusCards").find({}).toArray(), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load bonuses",
      service: "admin-bonuses",
      originalError: error,
    }),
  ).andThen((rawBonuses) => {
    let maxNum = 0;
    for (const raw of rawBonuses) {
      const rawId = String((raw as { id?: unknown }).id ?? "");
      const num = Number(rawId.replace("TAR-", ""));
      if (Number.isFinite(num) && num > maxNum) {
        maxNum = num;
      }
    }

    const nextId = `TAR-${maxNum + 1}` as AdminBonusDetail["id"];
    const _id = new ObjectId();
    const from = getMadridDateStartEndMs(input.fromDate).startMs;
    const to = getMadridDateStartEndMs(input.toDate).endMs;
    const translations = sanitizeTranslations(input.translations);
    const doc = {
      _id,
      id: nextId,
      position: clampPosition(input.position),
      title: input.title.trim(),
      description: sanitizeAdminHtml(input.description),
      ...(translations ? { translations } : {}),
      price: input.price,
      credit: input.credit,
      from,
      to,
      treatments: input.treatments.map((t) => ({ id: t.id, quantity: Math.max(1, t.quantity) })),
      deleted: false,
    };

    return ResultAsync.fromPromise(db.collection("bonusCards").insertOne(doc), (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create bonus",
        service: "admin-bonuses",
        originalError: error,
      }),
    ).map(() => toBonusDetail(bonusCardDocSchema.parse({ ...doc, _id: _id.toHexString() })));
  });
}

export function updateAdminBonus(
  db: Db,
  input: UpdateAdminBonusInput,
): ResultAsync<AdminBonusDetail, ApiError> {
  if (input.fromDate > input.toDate) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "La fecha de inicio no puede ser posterior a la fecha de fin.",
        service: "admin-bonuses",
      }),
    );
  }

  return ResultAsync.fromPromise(db.collection("bonusCards").findOne({ id: input.id }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load bonus",
      service: "admin-bonuses",
      originalError: error,
    }),
  ).andThen((existingRaw) => {
    const existingParsed = existingRaw ? bonusCardDocSchema.safeParse(existingRaw) : null;
    if (!existingRaw || !existingParsed?.success) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Bono no encontrado (${input.id})`,
          service: "admin-bonuses",
        }),
      );
    }

    const from = getMadridDateStartEndMs(input.fromDate).startMs;
    const to = getMadridDateStartEndMs(input.toDate).endMs;
    const translations = sanitizeTranslations(input.translations);
    const setFields = {
      position: clampPosition(input.position),
      title: input.title.trim(),
      description: sanitizeAdminHtml(input.description),
      price: input.price,
      credit: input.credit,
      from,
      to,
      treatments: input.treatments.map((t) => ({ id: t.id, quantity: Math.max(1, t.quantity) })),
      ...(translations ? { translations } : {}),
    };

    const updateOp = translations
      ? { $set: setFields }
      : { $set: setFields, $unset: { translations: "" as const } };

    return ResultAsync.fromPromise(
      db.collection("bonusCards").updateOne({ _id: existingRaw._id }, updateOp),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update bonus",
          service: "admin-bonuses",
          originalError: error,
        }),
    ).map(() => toBonusDetail({ ...existingParsed.data, ...setFields, translations }));
  });
}

export function softDeleteAdminBonus(
  db: Db,
  input: DeleteAdminBonusInput,
): ResultAsync<{ deleted: true; id: string }, ApiError> {
  return ResultAsync.fromPromise(db.collection("bonusCards").findOne({ id: input.id }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load bonus",
      service: "admin-bonuses",
      originalError: error,
    }),
  ).andThen((existingRaw) => {
    if (!existingRaw) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Bono no encontrado (${input.id})`,
          service: "admin-bonuses",
        }),
      );
    }

    return ResultAsync.fromPromise(
      db.collection("bonusCards").updateOne({ _id: existingRaw._id }, { $set: { deleted: true } }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to delete bonus",
          service: "admin-bonuses",
          originalError: error,
        }),
    ).map(() => ({ deleted: true as const, id: input.id }));
  });
}
