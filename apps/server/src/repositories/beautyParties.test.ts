import type { BeautyPartyDoc } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import {
  buildPublicBeautyParties,
  fetchActiveBeautyParties,
  listPublicBeautyParties,
} from "./beautyParties.js";

function createFakeBeautyPartiesDb(docs: unknown[]): Db {
  return {
    collection(name: string) {
      if (name !== "beautyParties") {
        throw new Error(`Unexpected collection: ${name}`);
      }
      return {
        find() {
          return {
            sort() {
              return {
                toArray: async () => docs,
              };
            },
          };
        },
      };
    },
  } as unknown as Db;
}

describe("beautyParties repository", () => {
  it("projects public beauty parties sorted by price ascending and preserves translations", () => {
    const docs: BeautyPartyDoc[] = [
      {
        _id: "641f447ce6e56816dae57225",
        id: "BEA-3",
        photo: " /google/drive/beautyparties/desktop.packstar.jpg ",
        price: 80,
        title: " Pack Star ",
        description: "<ul><li><p>Diseño de cejas</p></li></ul>",
        translations: {
          en: {
            title: "Star Pack",
            description: "<ul><li><p>Eyebrow shaping & design</p></li></ul>",
          },
        },
        created: 1564610400000,
        deleted: false,
      },
      {
        _id: "641f447ce6e56816dae57224",
        id: "BEA-2",
        photo: "/google/drive/beautyparties/desktop.packbasic.jpg",
        price: 50,
        title: "Pack Basic",
        description: "<ul><li><p>Manicura permanente</p></li></ul>",
        created: 1564610400000,
        deleted: false,
      },
    ];

    const publicParties = buildPublicBeautyParties(docs);
    expect(publicParties).toEqual([
      {
        id: "BEA-2",
        title: "Pack Basic",
        description: "<ul><li><p>Manicura permanente</p></li></ul>",
        price: 50,
        photo: "/google/drive/beautyparties/desktop.packbasic.jpg",
      },
      {
        id: "BEA-3",
        title: "Pack Star",
        description: "<ul><li><p>Diseño de cejas</p></li></ul>",
        price: 80,
        photo: "/google/drive/beautyparties/desktop.packstar.jpg",
        translations: {
          en: {
            title: "Star Pack",
            description: "<ul><li><p>Eyebrow shaping & design</p></li></ul>",
          },
        },
      },
    ]);
  });

  it("skips malformed records and lists active beauty parties from MongoDB", async () => {
    const db = createFakeBeautyPartiesDb([
      {
        _id: "641f447ce6e56816dae57223",
        id: "BEA-1",
        photo: "/google/drive/beautyparties/desktop.makupparty.jpg",
        price: 60,
        title: "Pack Make up Party",
        description: "<ul><li><p>Automaquillaque</p></li><li><p>Manicura</p></li></ul>",
        created: 1564610400000,
        deleted: false,
      },
      {
        _id: "invalid",
        id: "INVALID",
      },
    ]);

    const active = await fetchActiveBeautyParties(db);
    expect(active).toHaveLength(1);
    expect(active[0]?.id).toBe("BEA-1");

    const listed = await listPublicBeautyParties(db);
    expect(listed).toEqual([
      {
        id: "BEA-1",
        title: "Pack Make up Party",
        description: "<ul><li><p>Automaquillaque</p></li><li><p>Manicura</p></li></ul>",
        price: 60,
        photo: "/google/drive/beautyparties/desktop.makupparty.jpg",
      },
    ]);
  });
});
