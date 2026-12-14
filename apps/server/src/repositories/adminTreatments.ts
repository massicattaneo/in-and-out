import {
  apiError,
  equipmentDocSchema,
  treatmentDocSchema,
  type AdminTreatmentDetail,
  type AdminTreatmentEquipmentOption,
  type ApiError,
  type CreateAdminTreatmentInput,
  type DeleteAdminTreatmentInput,
  type ListAdminTreatmentsOutput,
  type UpdateAdminTreatmentInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { sanitizeAdminHtml } from "./adminHtmlSanitizer.js";

function clampPosition(pos: number): number {
  if (!Number.isFinite(pos)) return 5;
  return Math.min(5, Math.max(1, Math.round(pos)));
}

function toTreatmentDetail(raw: ReturnType<typeof treatmentDocSchema.parse>): AdminTreatmentDetail {
  return {
    id: raw.id,
    type: raw.type,
    title: raw.title,
    price: raw.price,
    position: clampPosition(raw.position),
    photo: raw.photo,
    description: raw.description,
    translations: raw.translations,
    canBookOnline: raw.canBookOnline,
    active: raw.active,
    averageDuration: raw.averageDuration,
    equipments: [...raw.equipments],
    needRoom: raw.needRoom,
    creation: raw.creation,
  };
}

function sanitizeTranslations(
  translations: CreateAdminTreatmentInput["translations"],
): CreateAdminTreatmentInput["translations"] {
  if (!translations?.en) return undefined;
  return {
    en: {
      type: translations.en.type.trim(),
      title: translations.en.title.trim(),
      description: sanitizeAdminHtml(translations.en.description),
    },
  };
}

export async function listAdminTreatments(db: Db): Promise<ListAdminTreatmentsOutput> {
  const [rawTreatments, rawEquipments] = await Promise.all([
    db
      .collection("treatments")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("equipments")
      .find({ deleted: { $ne: true } })
      .toArray(),
  ]);

  const treatments: AdminTreatmentDetail[] = [];
  const typeSet = new Set<string>();
  for (const raw of rawTreatments) {
    const parsed = treatmentDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) continue;
    const detail = toTreatmentDetail(parsed.data);
    treatments.push(detail);
    if (detail.type.trim()) typeSet.add(detail.type.trim());
  }
  treatments.sort((a, b) => `${a.type} ${a.title}`.localeCompare(`${b.type} ${b.title}`, "es"));

  const equipments: AdminTreatmentEquipmentOption[] = [];
  for (const raw of rawEquipments) {
    const parsed = equipmentDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) continue;
    equipments.push({ id: parsed.data.id, label: parsed.data.label });
  }
  equipments.sort((a, b) => a.label.localeCompare(b.label, "es"));

  const types = Array.from(typeSet).sort((a, b) => a.localeCompare(b, "es"));
  return { treatments, equipments, types };
}

export function createAdminTreatment(
  db: Db,
  input: CreateAdminTreatmentInput,
): ResultAsync<AdminTreatmentDetail, ApiError> {
  return ResultAsync.fromPromise(db.collection("treatments").find({}).toArray(), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load treatments",
      service: "admin-treatments",
      originalError: error,
    }),
  ).andThen((rawTreatments) => {
    let maxNum = 0;
    for (const raw of rawTreatments) {
      const rawId = String((raw as { id?: unknown }).id ?? "");
      const num = Number(rawId.replace("TRT-", ""));
      if (Number.isFinite(num) && num > maxNum) {
        maxNum = num;
      }
    }

    const nextId = `TRT-${maxNum + 1}` as AdminTreatmentDetail["id"];
    const _id = new ObjectId();
    const translations = sanitizeTranslations(input.translations);
    const doc = {
      _id,
      id: nextId,
      type: input.type.trim(),
      title: input.title.trim(),
      price: input.price,
      position: clampPosition(input.position),
      photo: input.photo.trim(),
      description: sanitizeAdminHtml(input.description),
      ...(translations ? { translations } : {}),
      canBookOnline: input.canBookOnline,
      active: input.active,
      averageDuration: input.averageDuration,
      equipments: Array.from(new Set(input.equipments)),
      needRoom: input.needRoom,
      creation: Date.now(),
      deleted: false,
    };

    return ResultAsync.fromPromise(db.collection("treatments").insertOne(doc), (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create treatment",
        service: "admin-treatments",
        originalError: error,
      }),
    ).map(() => toTreatmentDetail(treatmentDocSchema.parse({ ...doc, _id: _id.toHexString() })));
  });
}

export function updateAdminTreatment(
  db: Db,
  input: UpdateAdminTreatmentInput,
): ResultAsync<AdminTreatmentDetail, ApiError> {
  return ResultAsync.fromPromise(db.collection("treatments").findOne({ id: input.id }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load treatment",
      service: "admin-treatments",
      originalError: error,
    }),
  ).andThen((existingRaw) => {
    const existingParsed = existingRaw ? treatmentDocSchema.safeParse(existingRaw) : null;
    if (!existingRaw || !existingParsed?.success) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Tratamiento no encontrado (${input.id})`,
          service: "admin-treatments",
        }),
      );
    }

    const translations = sanitizeTranslations(input.translations);
    const setFields = {
      type: input.type.trim(),
      title: input.title.trim(),
      price: input.price,
      position: clampPosition(input.position),
      photo: input.photo.trim(),
      description: sanitizeAdminHtml(input.description),
      canBookOnline: input.canBookOnline,
      active: input.active,
      averageDuration: input.averageDuration,
      equipments: Array.from(new Set(input.equipments)),
      needRoom: input.needRoom,
      ...(translations ? { translations } : {}),
    };

    const updateOp = translations
      ? { $set: setFields }
      : { $set: setFields, $unset: { translations: "" as const } };

    return ResultAsync.fromPromise(
      db.collection("treatments").updateOne({ _id: existingRaw._id }, updateOp),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update treatment",
          service: "admin-treatments",
          originalError: error,
        }),
    ).map(() =>
      toTreatmentDetail({
        ...existingParsed.data,
        ...setFields,
        translations,
      }),
    );
  });
}

export function softDeleteAdminTreatment(
  db: Db,
  input: DeleteAdminTreatmentInput,
): ResultAsync<{ deleted: true; id: string }, ApiError> {
  return ResultAsync.fromPromise(db.collection("treatments").findOne({ id: input.id }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load treatment",
      service: "admin-treatments",
      originalError: error,
    }),
  ).andThen((existingRaw) => {
    if (!existingRaw) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Tratamiento no encontrado (${input.id})`,
          service: "admin-treatments",
        }),
      );
    }

    return ResultAsync.fromPromise(
      db.collection("treatments").updateOne({ _id: existingRaw._id }, { $set: { deleted: true } }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to delete treatment",
          service: "admin-treatments",
          originalError: error,
        }),
    ).map(() => ({ deleted: true as const, id: input.id }));
  });
}
