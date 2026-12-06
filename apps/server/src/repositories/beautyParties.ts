import {
  beautyPartyDocSchema,
  publicBeautyPartySchema,
  type BeautyPartyDoc,
  type PublicBeautyParty,
} from "@in-and-out/domain";
import type { Db } from "mongodb";

/** Fetches and validates active, non-deleted beauty party packages from MongoDB. */
export async function fetchActiveBeautyParties(db: Db): Promise<BeautyPartyDoc[]> {
  const rawParties = await db
    .collection("beautyParties")
    .find({ deleted: { $ne: true } })
    .sort({ price: 1, title: 1 })
    .toArray();

  const parties: BeautyPartyDoc[] = [];
  for (const raw of rawParties) {
    const parsed = beautyPartyDocSchema.safeParse(raw);
    if (parsed.success) {
      parties.push(parsed.data);
    }
  }
  return parties;
}

/** Projects beauty party documents into public-facing DTOs (omitting internal metadata). */
export function buildPublicBeautyParties(parties: readonly BeautyPartyDoc[]): PublicBeautyParty[] {
  return [...parties]
    .sort((a, b) => a.price - b.price || a.title.localeCompare(b.title))
    .map((party) =>
      publicBeautyPartySchema.parse({
        id: party.id,
        title: party.title.trim(),
        description: party.description,
        price: party.price,
        photo: party.photo.trim(),
        ...(party.translations ? { translations: party.translations } : {}),
      }),
    );
}

/** Fetches active public beauty party packages from MongoDB. */
export async function listPublicBeautyParties(db: Db): Promise<PublicBeautyParty[]> {
  const parties = await fetchActiveBeautyParties(db);
  return buildPublicBeautyParties(parties);
}
