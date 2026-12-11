import { describe, expect, it } from "vitest";
import { COLLECTION_SCHEMAS, mongoIdSchema } from "../index.js";

const fakeObjectId = (hex: string) => ({
  _bsontype: "ObjectId",
  toString: () => hex,
});

describe("COLLECTION_SCHEMAS", () => {
  it("contains all canonical production collections", () => {
    expect(Object.keys(COLLECTION_SCHEMAS).sort()).toEqual([
      "bbva",
      "beautyParties",
      "bills",
      "bonus",
      "bonusCards",
      "bookings",
      "bookings-logs",
      "calendars",
      "cash",
      "centers",
      "closures",
      "communications",
      "equipments",
      "news",
      "orders",
      "processes",
      "products",
      "promotions",
      "reviews",
      "settings",
      "treatments",
      "users",
      "workerHolidays",
      "workers",
      "worktime",
    ]);
  });

  it("normalizes BSON ObjectId-like instances to strings", () => {
    expect(mongoIdSchema.parse(fakeObjectId("66d9f1fc52444d00279c6d9d"))).toBe(
      "66d9f1fc52444d00279c6d9d",
    );
    expect(mongoIdSchema.parse("66d9f1fc52444d00279c6d9d")).toBe("66d9f1fc52444d00279c6d9d");
    expect(() => mongoIdSchema.parse("")).toThrow();
  });

  it("validates clean sanitized documents across catalog, studio, scheduling, and commerce", () => {
    const center = COLLECTION_SCHEMAS.centers.parse({
      _id: fakeObjectId("61546afe46050e003668c1b2"),
      id: "salitre",
      index: 0,
      label: "SALITRE",
      color: "#d3edc4",
      address: "Calle Salitre, Málaga",
      phone: "952000000",
      mobile: "600000000",
      closed: false,
      physical: true,
      billRef: "SAL",
      bbvaRef: null,
      rooms: ["Cabina 1"],
      google: {
        latitude: "36.71",
        longitude: "-4.42",
        placeId: "place123",
        embedSrc: "https://maps.google.com",
      },
    });
    expect(center._id).toBe("61546afe46050e003668c1b2");

    const user = COLLECTION_SCHEMAS.users.parse({
      _id: fakeObjectId("61546afe46050e003668c1b3"),
      created: 1700000000000,
      email: "client@example.com",
      name: "Ana",
      surname: "García",
      tel: "600000000",
      lang: "es",
      deleted: true,
      user: "online",
      notifications: { bookReminder: "email", promotions: "none" },
    });
    expect(user.deleted).toBe(true);
    expect(user.lang).toBe("es");

    const treatment = COLLECTION_SCHEMAS.treatments.parse({
      _id: fakeObjectId("61546afe46050e003668c1b4"),
      id: "TRT-47",
      type: "Depilación con Hilo",
      title: "Cejas con hilo",
      price: 12,
      position: 1,
      photo: "cejas.jpg",
      description: "Diseño de cejas",
      translations: {
        en: {
          type: "Threading",
          title: "Eyebrow shaping & threading",
          description: "Millimetric eyebrow threading.",
        },
      },
      canBookOnline: true,
      creation: 1700000000000,
      active: true,
      averageDuration: 15,
      equipments: ["EQUI-1"],
      needRoom: false,
    });
    expect(treatment.id).toBe("TRT-47");
    expect(treatment.translations?.en.title).toBe("Eyebrow shaping & threading");

    const product = COLLECTION_SCHEMAS.products.parse({
      _id: fakeObjectId("641330445f758bb19ef320d2"),
      id: "PRD-84",
      created: 1583017200000,
      brand: "Biologique Recherche",
      category: "Labios",
      position: 3,
      title: "Biologique Recherche: Biokiss",
      quantity: "15ml",
      price: 54.37,
      description: "Bálsamo nutritivo, protector y reparador.",
      photo: "/google/drive/productos/desktop.biokiss-15ml.jpg",
      available: true,
      color: "",
      online: true,
      launchDate: 1583017200000,
      visibility: true,
      translations: {
        en: {
          brand: "Biologique Recherche",
          category: "Lips",
          title: "Biologique Recherche: Biokiss",
          quantity: "15ml",
          description: "Nourishing, protective, and repairing lip balm.",
        },
      },
    });
    expect(product.id).toBe("PRD-84");
    expect(product.translations?.en.category).toBe("Lips");

    const bonusCard = COLLECTION_SCHEMAS.bonusCards.parse({
      _id: fakeObjectId("641f447be6e56816dae57200"),
      id: "TAR-25",
      position: 1,
      title: "Hilo Cejas (5 sesiones)",
      description: "Bono de cinco sesiones de depilación con hilo de cejas.",
      translations: {
        en: {
          title: "Eyebrow Threading (5 sessions)",
          description: "Pack of five eyebrow threading sessions.",
        },
      },
      price: 40,
      from: 1514761200000,
      to: 4102527599000,
      credit: 0,
      treatments: [{ id: "TRT-47", quantity: 5 }],
    });
    expect(bonusCard.id).toBe("TAR-25");
    expect(bonusCard.translations?.en.title).toBe("Eyebrow Threading (5 sessions)");

    const beautyParty = COLLECTION_SCHEMAS.beautyParties.parse({
      _id: fakeObjectId("641f447ce6e56816dae57224"),
      id: "BEA-2",
      photo: "/google/drive/beautyparties/desktop.packbasic.jpg",
      price: 50,
      title: "Pack Basic",
      description: "<ul><li><p>Manicura permanente</p></li></ul>",
      translations: {
        en: {
          title: "Basic Pack",
          description: "<ul><li><p>Gel polish manicure</p></li></ul>",
        },
      },
      created: 1564610400000,
      deleted: false,
    });
    expect(beautyParty.id).toBe("BEA-2");
    expect(beautyParty.translations?.en.title).toBe("Basic Pack");

    const cashRow = COLLECTION_SCHEMAS.cash.parse({
      _id: fakeObjectId("5d19e6878d8327001dc6e80b"),
      amount: 0,
      clientId: "",
      date: 1700000000000,
      description: "Caja",
      type: "efectivo",
      user: "salitre",
      billNumber: "1204",
      isDeposit: true,
      cart: [],
    });
    expect(cashRow.billNumber).toBe("1204");

    const bonusRow = COLLECTION_SCHEMAS.bonus.parse({
      _id: fakeObjectId("5aef7fd1f28e19001f9f32b4"),
      clientId: fakeObjectId("5aef7fd1f28e19001f9f32b0"),
      created: 1700000000000,
      credit: 50,
      finished: false,
      price: 50,
      transactionId: "tx1",
      transactions: [{ amount: -10, note: "", created: 1700000001000 }],
      treatments: ["TRT-47"],
    });
    expect(bonusRow.price).toBe(50);

    const orderRow = COLLECTION_SCHEMAS.orders.parse({
      _id: fakeObjectId("5ee5479a62aa52001da6b257"),
      amount: 0,
      cart: [],
      created: "2020-06-14T00:00:00.000Z",
      timestamp: 1592092800000,
      email: "buyer@example.com",
      payed: false,
      userId: null,
      gifts: [],
    });
    expect(orderRow.amount).toBe(0);
  });
});
