import {
  stripTrailingSlashes,
  type PublicBeautyParty,
  type PublicTreatment,
} from "@in-and-out/domain";
import { getBeautyPartyHref, getLocalizedBeautyPartyTitle } from "../beautyPartyHelpers";
import type { Locale } from "../i18n";
import { getLocalizedTreatmentTitle, getTreatmentHref } from "../treatmentHelpers";

export interface MosaicTileItem {
  src: string;
  fallback: string;
  alt: string;
  href?: string;
}

export interface BuildBeautyMosaicParams {
  beautyParties: PublicBeautyParty[];
  getTreatments: () => PublicTreatment[];
  locale: Locale;
  apiBaseUrl?: string;
}

interface MosaicPhotoCandidate {
  photo: string;
  alt: string;
  href: string;
}

export const MOSAIC_FALLBACK_IMAGES = [
  { fallback: "/assets/images/beauty-party.jpg", alt: "In&Out Beauty Parties Málaga" },
  { fallback: "/assets/images/treatment-facial.jpg", alt: "Facial cabin" },
  { fallback: "/assets/images/treatment-indiba.jpg", alt: "Indiba suite" },
] as const;

const DIRECT_PHOTO_PREFIXES = ["http://", "https://", "/assets/"] as const;
const API_PHOTO_PREFIXES = ["/google/drive/", "/uploads/", "/wp-uploads/"] as const;

export function resolveDbPhotoUrl(rawPhoto: string, apiBaseUrl?: string): string | null {
  const photo = rawPhoto.trim();
  if (!photo) return null;
  if (DIRECT_PHOTO_PREFIXES.some((prefix) => photo.startsWith(prefix))) {
    return photo;
  }
  if (API_PHOTO_PREFIXES.some((prefix) => photo.startsWith(prefix))) {
    const base = apiBaseUrl ? stripTrailingSlashes(apiBaseUrl.trim()) : undefined;
    return base ? `${base}${photo}` : photo;
  }
  return null;
}

function appendMosaicCandidates(params: {
  candidates: MosaicPhotoCandidate[];
  seen: Set<string>;
  result: MosaicTileItem[];
  apiBaseUrl?: string;
}): void {
  for (const candidate of params.candidates) {
    if (params.result.length >= 3) break;
    const resolved = resolveDbPhotoUrl(candidate.photo, params.apiBaseUrl);
    if (!resolved || params.seen.has(resolved)) continue;
    params.seen.add(resolved);
    params.result.push({
      src: resolved,
      fallback: MOSAIC_FALLBACK_IMAGES[params.result.length]!.fallback,
      alt: candidate.alt,
      href: candidate.href,
    });
  }
}

export function buildBeautyMosaicSlots(
  params: BuildBeautyMosaicParams,
): [MosaicTileItem, MosaicTileItem, MosaicTileItem] {
  const seen = new Set<string>();
  const result: MosaicTileItem[] = [];

  appendMosaicCandidates({
    candidates: params.beautyParties.map((party) => ({
      photo: party.photo,
      alt: getLocalizedBeautyPartyTitle(party, params.locale),
      href: getBeautyPartyHref(party, params.beautyParties, params.locale),
    })),
    seen,
    result,
    apiBaseUrl: params.apiBaseUrl,
  });

  if (result.length < 3) {
    const treatments = params.getTreatments();
    appendMosaicCandidates({
      candidates: treatments.map((treatment) => ({
        photo: treatment.photo,
        alt: getLocalizedTreatmentTitle(treatment, params.locale),
        href: getTreatmentHref(treatment, treatments, params.locale),
      })),
      seen,
      result,
      apiBaseUrl: params.apiBaseUrl,
    });
  }

  while (result.length < 3) {
    const fallbackItem = MOSAIC_FALLBACK_IMAGES[result.length]!;
    result.push({
      src: fallbackItem.fallback,
      fallback: fallbackItem.fallback,
      alt: fallbackItem.alt,
    });
  }

  return [result[0]!, result[1]!, result[2]!];
}
