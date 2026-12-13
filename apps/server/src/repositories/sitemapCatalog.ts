import {
  newsDocSchema,
  publicNewsSchema,
  type PublicBeautyParty,
  type PublicBonus,
  type PublicNews,
  type PublicProduct,
  type PublicTreatment,
} from "@in-and-out/domain";
import { loadServerEnv } from "../config/env.js";
import { connectMongo } from "../db/mongo.js";
import { buildPublicBeautyParties, fetchActiveBeautyParties } from "./beautyParties.js";
import {
  buildPublicBonuses,
  fetchActiveBonusCards,
  fetchAllNonDeletedTreatments,
} from "./bonuses.js";
import { buildPublicProducts, fetchActiveProducts } from "./products.js";
import { buildPublicTreatments, fetchActiveTreatments } from "./treatments.js";

export interface SitemapCatalogData {
  treatments: PublicTreatment[];
  products: PublicProduct[];
  bonuses: PublicBonus[];
  beautyParties: PublicBeautyParty[];
  news: PublicNews[];
}

export interface LoadSitemapCatalogOptions {
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
}

/** Fetches active public catalog entries from MongoDB for build-time sitemap generation. */
export async function loadSitemapCatalog(
  options: LoadSitemapCatalogOptions = {},
): Promise<SitemapCatalogData> {
  const timeoutMs = options.timeoutMs ?? 2000;
  const serverEnv = loadServerEnv(options.env);
  const { client, db } = await connectMongo(serverEnv.mongoUri, serverEnv.mongoDbName, {
    serverSelectionTimeoutMS: timeoutMs,
    connectTimeoutMS: timeoutMs,
  });

  try {
    const [treatmentDocs, allTreatmentDocs, bonusDocs, productDocs, partyDocs, rawNews] =
      await Promise.all([
        fetchActiveTreatments(db),
        fetchAllNonDeletedTreatments(db),
        fetchActiveBonusCards(db),
        fetchActiveProducts(db),
        fetchActiveBeautyParties(db),
        db
          .collection("news")
          .find({ deleted: { $ne: true } })
          .sort({ date: -1, _id: -1 })
          .toArray(),
      ]);

    const news: PublicNews[] = [];
    for (const raw of rawNews) {
      const parsed = newsDocSchema.safeParse(raw);
      if (!parsed.success) continue;
      news.push(
        publicNewsSchema.parse({
          id: parsed.data.id,
          title: parsed.data.title.trim(),
          description: parsed.data.description,
          photo: parsed.data.photo.trim(),
          date: parsed.data.date,
          ...(parsed.data.translations ? { translations: parsed.data.translations } : {}),
        }),
      );
    }

    return {
      treatments: buildPublicTreatments(treatmentDocs),
      products: buildPublicProducts(productDocs, [], { authenticated: false }),
      bonuses: buildPublicBonuses(bonusDocs, allTreatmentDocs),
      beautyParties: buildPublicBeautyParties(partyDocs),
      news,
    };
  } finally {
    await client.close();
  }
}
