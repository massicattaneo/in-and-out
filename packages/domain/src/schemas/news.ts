import { z } from "zod";
import { trimChar } from "../formatting/strings.js";
import { mongoIdSchema, newsCodeSchema } from "./primitives.js";

/** Localized news fields stored for additional languages (e.g. English). */
export const newsTranslationSchema = z.object({
  title: z.string().min(1),
  description: z.string(),
});
export type NewsTranslation = z.infer<typeof newsTranslationSchema>;

export const newsTranslationsSchema = z.object({
  en: newsTranslationSchema,
});
export type NewsTranslations = z.infer<typeof newsTranslationsSchema>;

/** Document schema for the `news` collection. */
export const newsDocSchema = z.object({
  _id: mongoIdSchema,
  id: newsCodeSchema,
  description: z.string(),
  date: z.number(),
  photo: z.string(),
  title: z.string().min(1),
  translations: newsTranslationsSchema.optional(),
  deleted: z.boolean().optional(),
});
export type NewsDoc = z.infer<typeof newsDocSchema>;

/** Public-facing news/novedad DTO exposed on the home page highlights section. */
export const publicNewsSchema = z.object({
  id: newsCodeSchema,
  title: z.string().min(1),
  description: z.string(),
  photo: z.string(),
  date: z.number(),
  translations: newsTranslationsSchema.optional(),
});
export type PublicNews = z.infer<typeof publicNewsSchema>;

/** Input parameters for paginated news listing. */
export const newsPageInputSchema = z.object({
  offset: z.number().int().nonnegative().default(0),
  limit: z.number().int().min(1).max(30).default(12),
});
export type NewsPageInput = z.infer<typeof newsPageInputSchema>;

/** Paginated public news response with total count and next offset for infinite scrolling. */
export const newsPageSchema = z.object({
  items: z.array(publicNewsSchema),
  total: z.number().int().nonnegative(),
  nextOffset: z.number().int().nonnegative().nullable(),
});
export type NewsPage = z.infer<typeof newsPageSchema>;

/** Public news detail response including the article, canonical slugs per locale, and related items. */
export const newsDetailSchema = z.object({
  item: publicNewsSchema,
  related: z.array(publicNewsSchema),
  slug: z.string().min(1),
  slugs: z
    .object({
      es: z.string().min(1),
      en: z.string().min(1),
    })
    .optional(),
});
export type NewsDetail = z.infer<typeof newsDetailSchema>;

/** Normalizes arbitrary text into a clean URL-safe ASCII slug. */
export function slugifyCatalogText(value: string): string {
  return trimChar(
    value
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-"),
    "-",
  );
}

/** Returns a deterministic, collision-safe SEO slug for a news article in the given locale. */
export function getNewsItemSlug(
  item: Pick<PublicNews, "id" | "title" | "translations">,
  allNews: readonly Pick<PublicNews, "id" | "title" | "translations">[] = [],
  locale: "es" | "en" = "es",
): string {
  const localizedTitle =
    locale === "en" && item.translations?.en.title ? item.translations.en.title : item.title;
  const baseSlug = slugifyCatalogText(localizedTitle) || slugifyCatalogText(item.id);
  const duplicates = allNews.filter((other) => {
    const otherTitle =
      locale === "en" && other.translations?.en.title ? other.translations.en.title : other.title;
    return (slugifyCatalogText(otherTitle) || slugifyCatalogText(other.id)) === baseSlug;
  });
  if (duplicates.length > 1) {
    return `${baseSlug}-${slugifyCatalogText(item.id)}`;
  }
  return baseSlug;
}
