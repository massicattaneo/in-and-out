import { getPinoLogger } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { resolveMongoUri } from "./config/env.js";
import { appRouter } from "./trpc/router.js";

function createTestCaller(db: Db | null = null) {
  return appRouter.createCaller({
    headers: new Headers(),
    session: null,
    db,
    requestId: "test-request-id",
    logger: getPinoLogger({ prettier: false }),
  });
}

function createFakeDb(): Db {
  return {
    collection(name: string) {
      if (name === "centers") {
        return {
          find: () => ({
            sort: () => ({
              toArray: async () => [
                {
                  _id: "640f8baea6ec0f3ec1f7132d",
                  id: "salitre",
                  index: 0,
                  label: "Salitre",
                  color: "#cdfaff",
                  address: "C. Salitre, 11",
                  phone: "951 131 460",
                  mobile: "633 909 103",
                  closed: false,
                  physical: true,
                  billRef: "14",
                  bbvaRef: "14",
                  rooms: ["Cera"],
                  google: { latitude: "36.7", longitude: "-4.4", placeId: "p0", embedSrc: "e0" },
                },
              ],
            }),
          }),
        };
      }
      if (name === "calendars") {
        return {
          find: () => ({
            sort: () => ({
              limit: () => ({
                next: async () => null,
              }),
            }),
          }),
        };
      }
      if (name === "treatments") {
        return {
          find: () => ({
            sort: () => ({
              toArray: async () => [
                {
                  _id: "641f447ae6e56816dae570cd",
                  id: "TRT-101",
                  type: "Lpg",
                  title: "Lpg Corporal",
                  price: 65,
                  position: 1,
                  photo: "",
                  description: "Tratamiento corporal",
                  canBookOnline: true,
                  creation: 1511391600000,
                  active: true,
                  averageDuration: 90,
                  equipments: ["EQUI-2"],
                  needRoom: true,
                  deleted: false,
                },
              ],
            }),
          }),
        };
      }
      if (name === "promotions") {
        return {
          find: () => ({
            toArray: async () => [],
          }),
        };
      }
      if (name === "bookings") {
        return {
          aggregate: () => ({
            toArray: async () => [{ _id: "TRT-101", count: 12 }],
          }),
        };
      }
      if (name === "orders") {
        return {
          findOne: async () => ({
            _id: "order-99",
            payed: true,
            gifts: [
              {
                id: "order-99-0",
                name: "Lucia",
                amount: 115,
                message: "Feliz cumple!",
                cart: [{ id: "TRT-101", used: false }],
                credit: { amount: 50, used: false },
              },
            ],
          }),
        };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;
}

describe("server app", () => {
  it("responds to /health", async () => {
    const app = createApp();
    const res = await app.request("/health");

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, service: "in-and-out-server" });
  });

  it("throws INTERNAL_SERVER_ERROR on centers.list when db is unavailable", async () => {
    const caller = createTestCaller();

    await expect(caller.centers.list()).rejects.toThrow("Database connection unavailable");
  });

  it("loads centers.list via orchestrator parallel steps when db is available", async () => {
    const caller = createTestCaller(createFakeDb());

    await expect(caller.centers.list()).resolves.toEqual([
      {
        id: "salitre",
        index: 0,
        label: "Salitre",
        color: "#cdfaff",
        address: "C. Salitre, 11",
        phone: "951 131 460",
        mobile: "633 909 103",
        rooms: ["Cera"],
        google: { latitude: "36.7", longitude: "-4.4", placeId: "p0", embedSrc: "e0" },
        weeklyHours: [],
      },
    ]);
  });

  it("loads treatments.list via orchestrator parallel steps when db is available", async () => {
    const caller = createTestCaller(createFakeDb());

    await expect(caller.treatments.list()).resolves.toEqual([
      {
        id: "TRT-101",
        type: "Lpg",
        title: "Lpg Corporal",
        price: 65,
        position: 1,
        photo: "",
        description: "Tratamiento corporal",
        canBookOnline: true,
        averageDuration: 90,
      },
    ]);
  });

  it("loads treatments.mostRequested via orchestrator parallel steps", async () => {
    const caller = createTestCaller(createFakeDb());

    await expect(caller.treatments.mostRequested()).resolves.toEqual([
      {
        id: "TRT-101",
        type: "Lpg",
        title: "Lpg Corporal",
        price: 65,
        position: 1,
        photo: "",
        description: "Tratamiento corporal",
        canBookOnline: true,
        averageDuration: 90,
      },
    ]);
  });

  it("loads gifts.byId via orchestrator when order is paid", async () => {
    const caller = createTestCaller(createFakeDb());

    await expect(caller.gifts.byId({ orderId: "order-99", index: 0 })).resolves.toEqual({
      id: "order-99-0",
      name: "Lucia",
      amount: 115,
      message: "Feliz cumple!",
      cart: [{ id: "TRT-101", used: false }],
      credit: { amount: 50, used: false },
    });
  });

  it("serves a PDF gift preview from /api/gift-pdf/preview", async () => {
    const app = createApp({ db: createFakeDb() });

    const pdfRes = await app.request(
      "/api/gift-pdf/preview?name=Lucia&credit=50&cart=TRT-101&lang=es",
    );
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get("content-type")).toBe("application/pdf");
    const pdfBytes = new Uint8Array(await pdfRes.arrayBuffer());
    expect(Buffer.from(pdfBytes.subarray(0, 5)).toString("ascii")).toBe("%PDF-");
  });

  it("parses EvenNode APP_CONFIG for MongoDB connection string", () => {
    const uri = resolveMongoUri({
      APP_CONFIG: JSON.stringify({
        mongo: {
          user: "dbuser",
          hostString: "host1:27017,host2:27017/mydb?replicaSet=rs0",
        },
      }),
      MONGO_PASSWORD: "s3cr3t@value",
    });

    expect(uri).toBe("mongodb://dbuser:s3cr3t%40value@host1:27017,host2:27017/mydb?replicaSet=rs0");
  });
});
