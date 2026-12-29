import { ObjectId, type Db } from "mongodb";
import { describe, expect, it } from "vitest";
import {
  buildBookingLogsFilter,
  buildFlexibleIdMatch,
  searchAdminBookingLogs,
} from "./adminBookingLogs.js";

function createFakeLogsDb(params: {
  logs: Array<Record<string, unknown>>;
  users?: Array<Record<string, unknown>>;
  workers?: Array<Record<string, unknown>>;
  centers?: Array<Record<string, unknown>>;
  treatments?: Array<Record<string, unknown>>;
}): Db {
  const collections: Record<string, Array<Record<string, unknown>>> = {
    "bookings-logs": params.logs,
    users: params.users ?? [],
    workers: params.workers ?? [],
    centers: params.centers ?? [],
    treatments: params.treatments ?? [],
  };

  return {
    collection: (name: string) => {
      const rows = collections[name] ?? [];
      return {
        countDocuments: async () => rows.length,
        find: () => {
          let current = [...rows];
          const cursor = {
            sort: () => cursor,
            skip: (n: number) => {
              current = current.slice(n);
              return cursor;
            },
            limit: (n: number) => {
              current = current.slice(0, n);
              return cursor;
            },
            toArray: async () => current,
          };
          return cursor;
        },
      };
    },
  } as unknown as Db;
}

describe("adminBookingLogs", () => {
  it("matches both string and ObjectId forms for 24-hex IDs", () => {
    const oid = new ObjectId();
    const match = buildFlexibleIdMatch(oid.toHexString()) as { $in: unknown[] };
    expect(match.$in).toHaveLength(2);
    expect(match.$in[0]).toBe(oid.toHexString());
    expect(match.$in[1]).toBeInstanceOf(ObjectId);
    expect((match.$in[1] as ObjectId).toHexString()).toBe(oid.toHexString());

    expect(buildFlexibleIdMatch("custom-id")).toBe("custom-id");
  });

  it("builds filters for bookingId, clientId, action, and Madrid date ranges", () => {
    const bookingId = new ObjectId().toHexString();
    const clientId = new ObjectId().toHexString();

    const byTimestamp = buildBookingLogsFilter({
      bookingId,
      clientId,
      action: "delete",
      fromDate: "2026-06-01",
      toDate: "2026-06-30",
      dateField: "timestamp",
    });

    expect(byTimestamp["event._id"]).toBeDefined();
    expect(byTimestamp["event.clientId"]).toBeDefined();
    expect(byTimestamp.action).toBe("delete");
    expect(byTimestamp.timestamp).toMatchObject({
      $gte: expect.any(Number),
      $lte: expect.any(Number),
    });

    const byBookingStart = buildBookingLogsFilter({
      fromDate: "2026-06-15",
      dateField: "bookingStart",
      action: "all",
    });
    expect(byBookingStart.action).toBeUndefined();
    expect(byBookingStart["event.start"]).toMatchObject({ $gte: expect.any(Number) });
  });

  it("enriches returned booking logs with client, worker, center, and treatment names", async () => {
    const bookingOid = new ObjectId();
    const clientOid = new ObjectId();
    const logOid = new ObjectId();

    const db = createFakeLogsDb({
      logs: [
        {
          _id: logOid,
          timestamp: Date.UTC(2026, 5, 10, 9, 30),
          action: "update",
          source: "admin-web",
          previousStart: Date.UTC(2026, 5, 11, 10, 0),
          motivation: "Cambio horario cliente",
          session: { userId: "salitre" },
          event: {
            _id: bookingOid,
            clientId: clientOid,
            workerId: "camila",
            centerIndex: 0,
            start: Date.UTC(2026, 5, 12, 11, 0),
            end: Date.UTC(2026, 5, 12, 11, 30),
            duration: 0.5,
            treatments: ["TRT-47"],
            summary: "Nota cita",
          },
        },
      ],
      users: [{ _id: clientOid, name: "Ana", surname: "López", email: "ana@example.com" }],
      workers: [{ id: "camila", index: 3, label: "Camila" }],
      centers: [{ index: 0, label: "Salitre" }],
      treatments: [{ id: "TRT-47", name: "Diseño de cejas" }],
    });

    const result = await searchAdminBookingLogs(db, { limit: 50, offset: 0 });
    expect(result.totalCount).toBe(1);
    expect(result.hasMore).toBe(false);
    expect(result.items[0]).toMatchObject({
      id: logOid.toHexString(),
      action: "update",
      source: "admin-web",
      actor: "salitre",
      bookingId: bookingOid.toHexString(),
      clientId: clientOid.toHexString(),
      clientLabel: "Ana López",
      clientEmail: "ana@example.com",
      workerName: "Camila",
      centerLabel: "Salitre",
      treatments: ["Diseño de cejas"],
      motivation: "Cambio horario cliente",
    });
  });
});
