import type { PublicBeautyParty } from "@in-and-out/domain";
import type { Locale } from "./i18n";
import { formatTreatmentDescription, slugifyText } from "./treatmentHelpers";

const DEFAULT_BEAUTY_PARTY_IMAGE = "/assets/images/beauty-party.jpg";

/** Returns the localized beauty parties index path (`/es/beauty-parties` or `/en/beauty-parties`). */
export function getBeautyPartiesBasePath(locale: Locale): string {
  return locale === "en" ? "/en/beauty-parties" : "/es/beauty-parties";
}

/** Returns the beauty party title in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedBeautyPartyTitle(
  party: Pick<PublicBeautyParty, "title" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && party.translations?.en.title) {
    return party.translations.en.title;
  }
  return party.title;
}

/** Returns the beauty party HTML/text description in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedBeautyPartyDescription(
  party: Pick<PublicBeautyParty, "description" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && party.translations?.en.description !== undefined) {
    return party.translations.en.description;
  }
  return party.description;
}

/** Extracts individual included ritual/treatment items from a beauty party description HTML list. */
export function extractBeautyPartyInclusions(rawDescription: string): string[] {
  const listMatches = [...rawDescription.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)];
  if (listMatches.length > 0) {
    return listMatches
      .map((match) => formatTreatmentDescription(match[1] ?? ""))
      .filter((item) => item.length > 0);
  }

  const cleaned = formatTreatmentDescription(rawDescription);
  return cleaned ? [cleaned] : [];
}

/** Resolves a beauty party photo URL from MongoDB `photo`, supporting `/google/drive/*` media proxy and editorial fallback. */
export function resolveBeautyPartyImage(
  party: Pick<PublicBeautyParty, "photo">,
  apiBaseUrl?: string,
): string {
  const photo = party.photo.trim();
  if (photo) {
    if (
      photo.startsWith("http://") ||
      photo.startsWith("https://") ||
      photo.startsWith("/assets/")
    ) {
      return photo;
    }
    if (
      photo.startsWith("/google/drive/") ||
      photo.startsWith("/uploads/") ||
      photo.startsWith("/wp-uploads/")
    ) {
      const base = apiBaseUrl?.trim().replace(/\/+$/, "");
      return base ? `${base}${photo}` : photo;
    }
  }
  return DEFAULT_BEAUTY_PARTY_IMAGE;
}

/** Returns a deterministic, collision-safe SEO slug for a beauty party in the given locale. */
export function getBeautyPartySlug(
  party: Pick<PublicBeautyParty, "id" | "title" | "translations">,
  allParties: readonly Pick<PublicBeautyParty, "id" | "title" | "translations">[] = [],
  locale: Locale = "es",
): string {
  const localizedTitle = getLocalizedBeautyPartyTitle(party, locale);
  const baseSlug = slugifyText(localizedTitle) || slugifyText(party.id);
  const duplicates = allParties.filter((other) => {
    const otherTitle = getLocalizedBeautyPartyTitle(other, locale);
    return (slugifyText(otherTitle) || slugifyText(other.id)) === baseSlug;
  });
  if (duplicates.length > 1) {
    return `${baseSlug}-${slugifyText(party.id)}`;
  }
  return baseSlug;
}

/** Returns the canonical SEO path for a beauty party detail page in the given locale. */
export function getBeautyPartyHref(
  party: Pick<PublicBeautyParty, "id" | "title" | "translations">,
  allParties: readonly Pick<PublicBeautyParty, "id" | "title" | "translations">[] = [],
  locale: Locale = "es",
): string {
  return `${getBeautyPartiesBasePath(locale)}/${getBeautyPartySlug(party, allParties, locale)}`;
}

/** Finds a beauty party matching a URL slug (checking active locale first, then alternate locale and ID). */
export function findBeautyPartyBySlug(
  parties: readonly PublicBeautyParty[],
  partySlug: string,
  locale: Locale = "es",
): PublicBeautyParty | undefined {
  const normalized = partySlug.trim().toLowerCase();
  if (!normalized) return undefined;

  const altLocale: Locale = locale === "en" ? "es" : "en";

  const matchInLocale = (targetLocale: Locale) =>
    parties.find(
      (party) =>
        getBeautyPartySlug(party, parties, targetLocale) === normalized ||
        slugifyText(party.id) === normalized,
    );

  return matchInLocale(locale) ?? matchInLocale(altLocale);
}
