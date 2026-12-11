import {
  apiError,
  productDocSchema,
  type AdminProductDetail,
  type ApiError,
  type CreateAdminProductInput,
  type DeleteAdminProductInput,
  type ListAdminProductsOutput,
  type UpdateAdminProductInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { sanitizeAdminHtml } from "./adminHtmlSanitizer.js";

function clampPosition(pos: number): number {
  if (!Number.isFinite(pos)) return 5;
  return Math.min(5, Math.max(1, Math.round(pos)));
}

function toProductDetail(raw: ReturnType<typeof productDocSchema.parse>): AdminProductDetail {
  return {
    id: raw.id,
    brand: raw.brand,
    category: raw.category,
    title: raw.title,
    quantity: raw.quantity,
    price: raw.price,
    position: clampPosition(raw.position),
    photo: raw.photo,
    description: raw.description,
    online: raw.online,
    available: raw.available,
    translations: raw.translations,
    created: raw.created,
  };
}

function sanitizeTranslations(
  translations: CreateAdminProductInput["translations"],
): CreateAdminProductInput["translations"] {
  if (!translations?.en) return undefined;
  return {
    en: {
      brand: translations.en.brand.trim(),
      category: translations.en.category.trim(),
      title: translations.en.title.trim(),
      quantity: translations.en.quantity.trim(),
      description: sanitizeAdminHtml(translations.en.description),
    },
  };
}

export async function listAdminProducts(db: Db): Promise<ListAdminProductsOutput> {
  const rawProducts = await db
    .collection("products")
    .find({ deleted: { $ne: true } })
    .toArray();

  const products: AdminProductDetail[] = [];
  const brandSet = new Set<string>();
  const categorySet = new Set<string>();

  for (const raw of rawProducts) {
    const parsed = productDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) continue;
    const detail = toProductDetail(parsed.data);
    products.push(detail);
    if (detail.brand.trim()) brandSet.add(detail.brand.trim());
    if (detail.category.trim()) categorySet.add(detail.category.trim());
  }

  products.sort((a, b) =>
    `${a.brand} ${a.title}`.localeCompare(`${b.brand} ${b.title}`, "es"),
  );

  return {
    products,
    brands: Array.from(brandSet).sort((a, b) => a.localeCompare(b, "es")),
    categories: Array.from(categorySet).sort((a, b) => a.localeCompare(b, "es")),
  };
}

export function createAdminProduct(
  db: Db,
  input: CreateAdminProductInput,
): ResultAsync<AdminProductDetail, ApiError> {
  return ResultAsync.fromPromise(db.collection("products").find({}).toArray(), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load products",
      service: "admin-products",
      originalError: error,
    }),
  ).andThen((rawProducts) => {
    let maxNum = 0;
    for (const raw of rawProducts) {
      const rawId = String((raw as { id?: unknown }).id ?? "");
      const num = Number(rawId.replace("PRD-", ""));
      if (Number.isFinite(num) && num > maxNum) {
        maxNum = num;
      }
    }

    const now = Date.now();
    const nextId = `PRD-${maxNum + 1}` as AdminProductDetail["id"];
    const _id = new ObjectId();
    const translations = sanitizeTranslations(input.translations);
    const doc = {
      _id,
      id: nextId,
      created: now,
      brand: input.brand.trim(),
      category: input.category.trim(),
      position: clampPosition(input.position),
      title: input.title.trim(),
      quantity: input.quantity.trim(),
      price: input.price,
      description: sanitizeAdminHtml(input.description),
      photo: input.photo.trim(),
      available: input.available,
      color: "",
      online: input.online,
      launchDate: now,
      visibility: true,
      ...(translations ? { translations } : {}),
      deleted: false,
    };

    return ResultAsync.fromPromise(db.collection("products").insertOne(doc), (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create product",
        service: "admin-products",
        originalError: error,
      }),
    ).map(() => toProductDetail(productDocSchema.parse({ ...doc, _id: _id.toHexString() })));
  });
}

export function updateAdminProduct(
  db: Db,
  input: UpdateAdminProductInput,
): ResultAsync<AdminProductDetail, ApiError> {
  return ResultAsync.fromPromise(db.collection("products").findOne({ id: input.id }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load product",
      service: "admin-products",
      originalError: error,
    }),
  ).andThen((existingRaw) => {
    const existingParsed = existingRaw ? productDocSchema.safeParse(existingRaw) : null;
    if (!existingRaw || !existingParsed?.success) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Producto no encontrado (${input.id})`,
          service: "admin-products",
        }),
      );
    }

    const translations = sanitizeTranslations(input.translations);
    const setFields = {
      brand: input.brand.trim(),
      category: input.category.trim(),
      position: clampPosition(input.position),
      title: input.title.trim(),
      quantity: input.quantity.trim(),
      price: input.price,
      description: sanitizeAdminHtml(input.description),
      photo: input.photo.trim(),
      available: input.available,
      online: input.online,
      ...(translations ? { translations } : {}),
    };

    const updateOp = translations
      ? { $set: setFields }
      : { $set: setFields, $unset: { translations: "" as const } };

    return ResultAsync.fromPromise(
      db.collection("products").updateOne({ _id: existingRaw._id }, updateOp),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update product",
          service: "admin-products",
          originalError: error,
        }),
    ).map(() =>
      toProductDetail({
        ...existingParsed.data,
        ...setFields,
        translations,
      }),
    );
  });
}

export function softDeleteAdminProduct(
  db: Db,
  input: DeleteAdminProductInput,
): ResultAsync<{ deleted: true; id: string }, ApiError> {
  return ResultAsync.fromPromise(db.collection("products").findOne({ id: input.id }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load product",
      service: "admin-products",
      originalError: error,
    }),
  ).andThen((existingRaw) => {
    if (!existingRaw) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Producto no encontrado (${input.id})`,
          service: "admin-products",
        }),
      );
    }

    return ResultAsync.fromPromise(
      db.collection("products").updateOne({ _id: existingRaw._id }, { $set: { deleted: true } }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to delete product",
          service: "admin-products",
          originalError: error,
        }),
    ).map(() => ({ deleted: true as const, id: input.id }));
  });
}
