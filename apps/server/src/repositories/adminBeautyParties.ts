import {
  apiError,
  beautyPartyDocSchema,
  type AdminBeautyPartyDetail,
  type ApiError,
  type CreateAdminBeautyPartyInput,
  type DeleteAdminBeautyPartyInput,
  type ListAdminBeautyPartiesOutput,
  type UpdateAdminBeautyPartyInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { sanitizeAdminHtml } from "./adminHtmlSanitizer.js";

function toBeautyPartyDetail(
  raw: ReturnType<typeof beautyPartyDocSchema.parse>,
): AdminBeautyPartyDetail {
  return {
    id: raw.id,
    title: raw.title,
    price: raw.price,
    photo: raw.photo,
    description: raw.description,
    translations: raw.translations,
    created: raw.created,
  };
}

function sanitizeTranslations(
  translations: CreateAdminBeautyPartyInput["translations"],
): CreateAdminBeautyPartyInput["translations"] {
  if (!translations?.en) return undefined;
  return {
    en: {
      title: translations.en.title.trim(),
      description: sanitizeAdminHtml(translations.en.description),
    },
  };
}

export async function listAdminBeautyParties(db: Db): Promise<ListAdminBeautyPartiesOutput> {
  const rawDocs = await db
    .collection("beautyParties")
    .find({ deleted: { $ne: true } })
    .toArray();

  const beautyParties: AdminBeautyPartyDetail[] = [];
  for (const raw of rawDocs) {
    const parsed = beautyPartyDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) continue;
    beautyParties.push(toBeautyPartyDetail(parsed.data));
  }
  beautyParties.sort((a, b) => a.title.localeCompare(b.title, "es"));
  return { beautyParties };
}

export function createAdminBeautyParty(
  db: Db,
  input: CreateAdminBeautyPartyInput,
): ResultAsync<AdminBeautyPartyDetail, ApiError> {
  return ResultAsync.fromPromise(db.collection("beautyParties").find({}).toArray(), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load beauty parties",
      service: "admin-beauty-parties",
      originalError: error,
    }),
  ).andThen((rawDocs) => {
    let maxNum = 0;
    for (const raw of rawDocs) {
      const rawId = String((raw as { id?: unknown }).id ?? "");
      const num = Number(rawId.replace("BEA-", ""));
      if (Number.isFinite(num) && num > maxNum) {
        maxNum = num;
      }
    }

    const nextId = `BEA-${maxNum + 1}` as AdminBeautyPartyDetail["id"];
    const _id = new ObjectId();
    const translations = sanitizeTranslations(input.translations);
    const doc = {
      _id,
      id: nextId,
      title: input.title.trim(),
      price: input.price,
      photo: input.photo.trim(),
      description: sanitizeAdminHtml(input.description),
      ...(translations ? { translations } : {}),
      created: Date.now(),
      deleted: false,
    };

    return ResultAsync.fromPromise(db.collection("beautyParties").insertOne(doc), (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create beauty party",
        service: "admin-beauty-parties",
        originalError: error,
      }),
    ).map(() =>
      toBeautyPartyDetail(beautyPartyDocSchema.parse({ ...doc, _id: _id.toHexString() })),
    );
  });
}

export function updateAdminBeautyParty(
  db: Db,
  input: UpdateAdminBeautyPartyInput,
): ResultAsync<AdminBeautyPartyDetail, ApiError> {
  return ResultAsync.fromPromise(
    db.collection("beautyParties").findOne({ id: input.id }),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load beauty party",
        service: "admin-beauty-parties",
        originalError: error,
      }),
  ).andThen((existingRaw) => {
    const existingParsed = existingRaw ? beautyPartyDocSchema.safeParse(existingRaw) : null;
    if (!existingRaw || !existingParsed?.success) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Beauty Party no encontrada (${input.id})`,
          service: "admin-beauty-parties",
        }),
      );
    }

    const translations = sanitizeTranslations(input.translations);
    const setFields = {
      title: input.title.trim(),
      price: input.price,
      photo: input.photo.trim(),
      description: sanitizeAdminHtml(input.description),
      ...(translations ? { translations } : {}),
    };

    const updateOp = translations
      ? { $set: setFields }
      : { $set: setFields, $unset: { translations: "" as const } };

    return ResultAsync.fromPromise(
      db.collection("beautyParties").updateOne({ _id: existingRaw._id }, updateOp),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update beauty party",
          service: "admin-beauty-parties",
          originalError: error,
        }),
    ).map(() => toBeautyPartyDetail({ ...existingParsed.data, ...setFields, translations }));
  });
}

export function softDeleteAdminBeautyParty(
  db: Db,
  input: DeleteAdminBeautyPartyInput,
): ResultAsync<{ deleted: true; id: string }, ApiError> {
  return ResultAsync.fromPromise(
    db.collection("beautyParties").findOne({ id: input.id }),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load beauty party",
        service: "admin-beauty-parties",
        originalError: error,
      }),
  ).andThen((existingRaw) => {
    if (!existingRaw) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Beauty Party no encontrada (${input.id})`,
          service: "admin-beauty-parties",
        }),
      );
    }

    return ResultAsync.fromPromise(
      db
        .collection("beautyParties")
        .updateOne({ _id: existingRaw._id }, { $set: { deleted: true } }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to delete beauty party",
          service: "admin-beauty-parties",
          originalError: error,
        }),
    ).map(() => ({ deleted: true as const, id: input.id }));
  });
}
