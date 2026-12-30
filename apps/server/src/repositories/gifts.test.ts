import type { PublicTreatment } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { fetchPublicGiftByOrderAndIndex, groupGiftTreatments } from "./gifts.js";

function createOrdersDb(orderDoc: Record<string, unknown> | null): Db {
  return {
    collection(name: string) {
      if (name !== "orders") {
        throw new Error(`Unexpected collection ${name}`);
      }
      return {
        findOne: async () => orderDoc,
      };
    },
  } as unknown as Db;
}

describe("gifts repository", () => {
  it("returns null when the order does not exist or is not paid", async () => {
    const missing = await fetchPublicGiftByOrderAndIndex(createOrdersDb(null), "order-1", 0);
    expect(missing).toBeNull();

    const unpaid = await fetchPublicGiftByOrderAndIndex(
      createOrdersDb({
        _id: "order-1",
        payed: false,
        gifts: [
          {
            id: "order-1-0",
            name: "Lucia",
            amount: 80,
            cart: [],
            credit: { amount: 80, used: false },
          },
        ],
      }),
      "order-1",
      0,
    );
    expect(unpaid).toBeNull();
  });

  it("returns the matching paid gift by orderId and index", async () => {
    const gift = await fetchPublicGiftByOrderAndIndex(
      createOrdersDb({
        _id: "order-1",
        payed: true,
        gifts: [
          {
            id: "order-1-0",
            name: "Lucia",
            amount: 80,
            cart: [{ id: "TRT-1", used: false }],
            credit: { amount: 50, used: false },
          },
        ],
      }),
      "order-1",
      0,
    );

    expect(gift).toEqual({
      id: "order-1-0",
      name: "Lucia",
      amount: 80,
      cart: [{ id: "TRT-1", used: false }],
      credit: { amount: 50, used: false },
    });
  });

  it("groups duplicate treatment IDs, localizes labels, and strips HTML", () => {
    const treatments: PublicTreatment[] = [
      {
        id: "TRT-1",
        type: "Depilación con Hilo",
        title: "Cejas con hilo",
        price: 12,
        position: 1,
        photo: "",
        description: "<p>Diseño &amp; depilación <strong>suave</strong></p>",
        translations: {
          en: {
            type: "Threading",
            title: "Eyebrow threading",
            description: "<p>Gentle brow shaping</p>",
          },
        },
        canBookOnline: true,
        averageDuration: 20,
      },
    ];

    const groupedEs = groupGiftTreatments(
      treatments,
      ["TRT-1", "TRT-1", "TRT-MISSING"],
      "es",
      "https://inandoutbelleza.es",
    );
    expect(groupedEs).toEqual([
      {
        id: "TRT-1",
        quantity: 2,
        title: "Cejas con hilo",
        type: "Depilación con Hilo",
        description: "Diseño & depilación suave",
        averageDuration: 20,
        bookingUrl:
          "https://www.inandoutbelleza.es/es/tratamientos/depilacion-con-hilo/cejas-con-hilo?booking=true",
      },
    ]);

    const groupedEn = groupGiftTreatments(
      treatments,
      ["TRT-1"],
      "en",
      "https://inandoutbelleza.es",
    );
    expect(groupedEn[0]).toMatchObject({
      quantity: 1,
      title: "Eyebrow threading",
      type: "Threading",
      description: "Gentle brow shaping",
      bookingUrl:
        "https://www.inandoutbelleza.es/en/treatments/threading/eyebrow-threading?booking=true",
    });
  });
});
