import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import {
  buildHomeHighlights,
  findNewsBySlug,
  listHomeHighlights,
  listNewsPage,
} from "./highlights.js";

function createFakeDb(collections: {
  promotions?: unknown[];
  news?: unknown[];
  treatments?: unknown[];
  bonusCards?: unknown[];
  products?: unknown[];
}): Db {
  return {
    collection(name: string) {
      const items =
        name === "promotions"
          ? (collections.promotions ?? [])
          : name === "news"
            ? (collections.news ?? [])
            : name === "treatments"
              ? (collections.treatments ?? [])
              : name === "bonusCards"
                ? (collections.bonusCards ?? [])
                : (collections.products ?? []);

      return {
        countDocuments: async (filter: Record<string, unknown> = {}) => {
          return (items as Record<string, unknown>[]).filter((doc) => {
            if (filter.deleted && doc.deleted === true) return false;
            return true;
          }).length;
        },
        find: (filter: Record<string, unknown> = {}) => {
          const filtered = (items as Record<string, unknown>[]).filter((doc) => {
            if (filter.deleted && doc.deleted === true) return false;
            if (
              filter.from &&
              typeof filter.from === "object" &&
              "$lte" in filter.from &&
              typeof doc.from === "number" &&
              doc.from > (filter.from.$lte as number)
            ) {
              return false;
            }
            if (
              filter.to &&
              typeof filter.to === "object" &&
              "$gte" in filter.to &&
              typeof doc.to === "number" &&
              doc.to < (filter.to.$gte as number)
            ) {
              return false;
            }
            if (
              filter.id &&
              typeof filter.id === "object" &&
              "$in" in filter.id &&
              Array.isArray(filter.id.$in) &&
              !filter.id.$in.includes(doc.id)
            ) {
              return false;
            }
            return true;
          });

          return {
            sort: (spec: Record<string, number>) => {
              const sorted = [...filtered].sort((a, b) => {
                for (const [key, dir] of Object.entries(spec)) {
                  const av = Number(a[key] ?? 0);
                  const bv = Number(b[key] ?? 0);
                  if (av !== bv) return dir < 0 ? bv - av : av - bv;
                }
                return 0;
              });
              return {
                toArray: async () => sorted,
                skip: (offset: number) => ({
                  limit: (n: number) => ({
                    toArray: async () => sorted.slice(offset, offset + n),
                  }),
                }),
                limit: (n: number) => ({
                  toArray: async () => sorted.slice(0, n),
                }),
              };
            },
            toArray: async () => filtered,
          };
        },
      };
    },
  } as unknown as Db;
}

const SAMPLE_NEWS = [
  {
    _id: "6658565cc92c250026a26003",
    id: "NOV-49",
    title: "Laminado de cejas Elan",
    description: "<p>Cejas perfectas y definidas.</p>",
    date: 1717065452022,
    photo: "/uploads/novedad-nuevo.png",
    deleted: false,
  },
  {
    _id: "65a16955c92c250026a26002",
    id: "NOV-48",
    title: "Extensiones de pestañas pelo a pelo",
    description: "<p>Pestañas diseñadas a medida.</p>",
    date: 1705077141310,
    photo: "",
    deleted: false,
  },
  {
    _id: "64c0eddac92c250026a26001",
    id: "NOV-47",
    title: "DiarioSur habla de nosotras",
    description: "<p>Tercer centro en Málaga.</p>",
    date: 1690365178847,
    photo: "/uploads/novedad-nuevo.png",
    deleted: false,
  },
  {
    _id: "6463b968c92c250026a26000",
    id: "NOV-45",
    title: "Nuevas tarjetas regalo",
    description: "<p>Regala belleza.</p>",
    date: 1684258440534,
    photo: "/uploads/novedad-regalo.png",
    deleted: false,
  },
];

describe("highlights repository", () => {
  it("returns only active promotions when promotions are active", async () => {
    const nowMs = 1790000000000;
    const db = createFakeDb({
      promotions: [
        {
          _id: "6b06dfb43c87546d3aeb9710",
          id: "PROM-136",
          created: 1789900000000,
          title: "Booster VipO2 Biologique Recherche",
          from: nowMs - 10000,
          to: nowMs + 10000,
          hashtags: "",
          photo: "/uploads/promo-oct.png",
          discounts: [{ quantity: 1, id: "TRT-128", multiplier: 0.8, operator: "and" }],
          description: "<p>Tratamiento oxigenante facial.</p>",
          deleted: false,
        },
        {
          _id: "6b06dfb43c87546d3aeb9711",
          id: "PROM-135",
          created: 1780000000000,
          title: "Expired Promo",
          from: nowMs - 50000,
          to: nowMs - 10000,
          hashtags: "",
          photo: "/uploads/expired.png",
          discounts: [],
          description: "<p>Expired</p>",
          deleted: false,
        },
      ],
      news: SAMPLE_NEWS,
      treatments: [
        {
          _id: "641f447ae6e56816dae570cd",
          id: "TRT-128",
          type: "Biologique Recherche",
          title: "Booster VipO2",
          price: 90,
          position: 1,
          photo: "/uploads/trt-128.png",
          description: "Booster",
          canBookOnline: true,
          creation: 1511391600000,
          active: true,
          averageDuration: 60,
          equipments: [],
          needRoom: true,
          deleted: false,
        },
      ],
    });

    const result = await listHomeHighlights(db, { nowMs });

    expect(result.promotions).toHaveLength(1);
    expect(result.promotions[0]).toMatchObject({
      id: "PROM-136",
      title: "Booster VipO2 Biologique Recherche",
      discountPercent: 20,
      originalPrice: 90,
      price: 72,
      targetKind: "treatment",
      targetId: "TRT-128",
    });

    expect(result.news).toHaveLength(0);
  });

  it("includes the latest news created within the past month alongside an active promotion", async () => {
    const nowMs = 1796582028480;
    const tenDaysAgoMs = nowMs - 10 * 24 * 60 * 60 * 1000;
    const db = createFakeDb({
      promotions: [
        {
          _id: "6b06dfb43c87546d3aeb9709",
          id: "PROM-136",
          created: 1795612596241,
          title: "Booster VipO2 Biologique Recherche",
          from: 1796000000000,
          to: 1798757999000,
          hashtags: "",
          photo: "/uploads/promo-136.png",
          discounts: [{ quantity: 1, id: "TRT-128", multiplier: 0.8, operator: "or" }],
          description: "<p>Promo diciembre</p>",
          deleted: false,
        },
      ],
      news: [
        {
          _id: "6658487c0767fa05926f1111",
          id: "NOV-55",
          title: "Nuevo Ritual Invierno",
          description: "<p>Estrenamos ritual facial de temporada.</p>",
          photo: "/uploads/nov-55.jpg",
          date: tenDaysAgoMs,
          deleted: false,
        },
        ...SAMPLE_NEWS,
      ],
    });

    const result = await listHomeHighlights(db, { nowMs });

    expect(result.promotions).toHaveLength(1);
    expect(result.news).toHaveLength(1);
    expect(result.news[0]?.id).toBe("NOV-55");
  });

  it("returns 3 latest news when no promotions are active", async () => {
    const nowMs = 1796582028480;
    const db = createFakeDb({
      promotions: [
        {
          _id: "6b06dfb43c87546d3aeb9710",
          id: "PROM-138",
          created: 1795612596241,
          title: "Black Friday In&Out",
          from: 1795719600000,
          to: 1795820399000,
          hashtags: "",
          photo: "/uploads/bf.png",
          discounts: [{ quantity: 1, id: "TAR-3", multiplier: 0.85, operator: "or" }],
          description: "<p>Ended promo</p>",
          deleted: false,
        },
      ],
      news: SAMPLE_NEWS,
    });

    const result = await listHomeHighlights(db, { nowMs });

    expect(result.promotions).toHaveLength(0);
    expect(result.news).toHaveLength(3);
    expect(result.news.map((n) => n.id)).toEqual(["NOV-49", "NOV-48", "NOV-47"]);
  });

  it("handles multi-rule promotions without exposing a single item price", () => {
    const result = buildHomeHighlights(
      [
        {
          _id: "6b06dfb43c87546d3aeb9710",
          id: "PROM-138",
          created: 1795612596241,
          title: "Black Friday In&Out",
          from: 1795719600000,
          to: 1795820399000,
          hashtags: "",
          photo: "/uploads/bf.png",
          discounts: [
            { quantity: 1, id: "TAR-3", multiplier: 0.85, operator: "or" },
            { quantity: 1, id: "TAR-38", multiplier: 0.85, operator: "or" },
          ],
          description: "<p>15% en bonos</p>",
        },
      ],
      SAMPLE_NEWS as never,
    );

    expect(result.promotions).toHaveLength(1);
    expect(result.promotions[0]?.discountPercent).toBe(15);
    expect(result.promotions[0]?.price).toBeUndefined();
    expect(result.promotions[0]?.targetId).toBeUndefined();
    expect(result.news).toHaveLength(0);
  });

  it("paginates non-deleted news items with offset, limit, total, and nextOffset", async () => {
    const db = createFakeDb({
      news: [
        ...SAMPLE_NEWS,
        {
          _id: "6463b968c92c250026a25999",
          id: "NOV-42",
          title: "Deleted item",
          description: "<p>Should be excluded.</p>",
          date: 1717065452999,
          photo: "",
          deleted: true,
        },
      ],
    });

    const page1 = await listNewsPage(db, { offset: 0, limit: 2 });
    expect(page1.total).toBe(4);
    expect(page1.items.map((n) => n.id)).toEqual(["NOV-49", "NOV-48"]);
    expect(page1.nextOffset).toBe(2);

    const page2 = await listNewsPage(db, { offset: 2, limit: 2 });
    expect(page2.total).toBe(4);
    expect(page2.items.map((n) => n.id)).toEqual(["NOV-47", "NOV-45"]);
    expect(page2.nextOffset).toBeNull();
  });

  it("finds a news article by SEO slug along with related items", async () => {
    const db = createFakeDb({ news: SAMPLE_NEWS });

    const detail = await findNewsBySlug(db, "laminado-de-cejas-elan");
    expect(detail).not.toBeNull();
    expect(detail?.item.id).toBe("NOV-49");
    expect(detail?.slug).toBe("laminado-de-cejas-elan");
    expect(detail?.slugs).toEqual({
      es: "laminado-de-cejas-elan",
      en: "laminado-de-cejas-elan",
    });
    expect(detail?.related.map((n) => n.id)).toEqual(["NOV-48", "NOV-47", "NOV-45"]);

    const missing = await findNewsBySlug(db, "does-not-exist");
    expect(missing).toBeNull();
  });

  it("resolves translated English slugs when translations.en is present", async () => {
    const db = createFakeDb({
      news: [
        {
          ...SAMPLE_NEWS[0],
          translations: {
            en: {
              title: "Elan Brow Lamination",
              description: "<p>Flawless brows.</p>",
            },
          },
        },
        ...SAMPLE_NEWS.slice(1),
      ],
    });

    const detail = await findNewsBySlug(db, "elan-brow-lamination");
    expect(detail?.item.id).toBe("NOV-49");
    expect(detail?.slugs).toEqual({
      es: "laminado-de-cejas-elan",
      en: "elan-brow-lamination",
    });
  });

  it("preserves English translations on active promotions", () => {
    const result = buildHomeHighlights(
      [
        {
          _id: "6b170c75950cd6002771b2d3",
          id: "PROM-139",
          created: 1796672565583,
          title: "3D Collagen Shock de Natura Bissè",
          from: 1796079600000,
          to: 1798757999999,
          hashtags: "",
          photo: "/uploads/promocione-diciembre-de-2026-nuevo.png",
          discounts: [{ quantity: 1, id: "TRT-102", multiplier: 0.8571111111, operator: "and" }],
          description: "<p>Promoción especial por solo 60 €.</p>",
          translations: {
            en: {
              title: "3D Collagen Shock by Natura Bissé",
              description: "<p>Special promotion for just €60.</p>",
            },
          },
        },
      ],
      SAMPLE_NEWS as never,
    );

    expect(result.promotions).toHaveLength(1);
    expect(result.promotions[0]?.translations?.en).toEqual({
      title: "3D Collagen Shock by Natura Bissé",
      description: "<p>Special promotion for just €60.</p>",
    });
  });
});
