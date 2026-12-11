import {
  apiError,
  getMadridDateStartEndMs,
  newsDocSchema,
  toMadridClosureDateSpan,
  type AdminNewsDetail,
  type ApiError,
  type CreateAdminNewsInput,
  type DeleteAdminNewsInput,
  type ListAdminNewsOutput,
  type UpdateAdminNewsInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { sanitizeAdminHtml } from "./adminHtmlSanitizer.js";

function toNewsDetail(raw: ReturnType<typeof newsDocSchema.parse>): AdminNewsDetail {
  const { fromDate } = toMadridClosureDateSpan(raw.date, raw.date);
  return {
    id: raw.id,
    title: raw.title,
    description: raw.description,
    translations: raw.translations,
    photo: raw.photo,
    date: raw.date,
    dateStr: fromDate,
  };
}

function sanitizeTranslations(
  translations: CreateAdminNewsInput["translations"],
): CreateAdminNewsInput["translations"] {
  if (!translations?.en) return undefined;
  return {
    en: {
      title: translations.en.title.trim(),
      description: sanitizeAdminHtml(translations.en.description),
    },
  };
}

export async function listAdminNews(db: Db): Promise<ListAdminNewsOutput> {
  const rawDocs = await db
    .collection("news")
    .find({ deleted: { $ne: true } })
    .toArray();

  const news: AdminNewsDetail[] = [];
  for (const raw of rawDocs) {
    const parsed = newsDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) continue;
    news.push(toNewsDetail(parsed.data));
  }
  news.sort((a, b) => b.date - a.date);
  return { news };
}

export function createAdminNews(
  db: Db,
  input: CreateAdminNewsInput,
): ResultAsync<AdminNewsDetail, ApiError> {
  return ResultAsync.fromPromise(db.collection("news").find({}).toArray(), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load news",
      service: "admin-news",
      originalError: error,
    }),
  ).andThen((rawDocs) => {
    let maxNum = 0;
    for (const raw of rawDocs) {
      const rawId = String((raw as { id?: unknown }).id ?? "");
      const num = Number(rawId.replace("NOV-", ""));
      if (Number.isFinite(num) && num > maxNum) {
        maxNum = num;
      }
    }

    const nextId = `NOV-${maxNum + 1}` as AdminNewsDetail["id"];
    const _id = new ObjectId();
    const date = input.dateStr
      ? getMadridDateStartEndMs(input.dateStr).startMs
      : Date.now();
    const translations = sanitizeTranslations(input.translations);
    const doc = {
      _id,
      id: nextId,
      title: input.title.trim(),
      description: sanitizeAdminHtml(input.description),
      photo: input.photo.trim(),
      date,
      ...(translations ? { translations } : {}),
      deleted: false,
    };

    return ResultAsync.fromPromise(db.collection("news").insertOne(doc), (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create news",
        service: "admin-news",
        originalError: error,
      }),
    ).map(() => toNewsDetail(newsDocSchema.parse({ ...doc, _id: _id.toHexString() })));
  });
}

export function updateAdminNews(
  db: Db,
  input: UpdateAdminNewsInput,
): ResultAsync<AdminNewsDetail, ApiError> {
  return ResultAsync.fromPromise(db.collection("news").findOne({ id: input.id }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load news",
      service: "admin-news",
      originalError: error,
    }),
  ).andThen((existingRaw) => {
    const existingParsed = existingRaw ? newsDocSchema.safeParse(existingRaw) : null;
    if (!existingRaw || !existingParsed?.success) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Novedad no encontrada (${input.id})`,
          service: "admin-news",
        }),
      );
    }

    const date = input.dateStr
      ? getMadridDateStartEndMs(input.dateStr).startMs
      : existingParsed.data.date;
    const translations = sanitizeTranslations(input.translations);
    const setFields = {
      title: input.title.trim(),
      description: sanitizeAdminHtml(input.description),
      photo: input.photo.trim(),
      date,
      ...(translations ? { translations } : {}),
    };

    const updateOp = translations
      ? { $set: setFields }
      : { $set: setFields, $unset: { translations: "" as const } };

    return ResultAsync.fromPromise(
      db.collection("news").updateOne({ _id: existingRaw._id }, updateOp),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update news",
          service: "admin-news",
          originalError: error,
        }),
    ).map(() => toNewsDetail({ ...existingParsed.data, ...setFields, translations }));
  });
}

export function softDeleteAdminNews(
  db: Db,
  input: DeleteAdminNewsInput,
): ResultAsync<{ deleted: true; id: string }, ApiError> {
  return ResultAsync.fromPromise(db.collection("news").findOne({ id: input.id }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load news",
      service: "admin-news",
      originalError: error,
    }),
  ).andThen((existingRaw) => {
    if (!existingRaw) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Novedad no encontrada (${input.id})`,
          service: "admin-news",
        }),
      );
    }

    return ResultAsync.fromPromise(
      db.collection("news").updateOne({ _id: existingRaw._id }, { $set: { deleted: true } }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to delete news",
          service: "admin-news",
          originalError: error,
        }),
    ).map(() => ({ deleted: true as const, id: input.id }));
  });
}
