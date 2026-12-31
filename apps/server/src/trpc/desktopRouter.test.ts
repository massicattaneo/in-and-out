import { getPinoLogger } from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";
import { getMadridDateParts, madridLocalToUtcMs } from "../repositories/booking.js";
import { resolveDesktopAllowedCenters } from "../repositories/desktopAuth.js";
import { fetchDesktopTodayBookings } from "../repositories/desktopClients.js";
import { desktopRouter } from "./desktopRouter.js";
import type { TrpcContext } from "./trpc.js";

function createDesktopCaller(
  db: Db | null = null,
  overrides: Partial<
    Pick<
      TrpcContext,
      | "desktopSession"
      | "desktopSessionTokens"
      | "mailer"
      | "webmasterEmail"
      | "isProduction"
      | "authSecret"
    >
  > = {},
) {
  return desktopRouter.createCaller({
    headers: new Headers(),
    session: null,
    desktopSession: overrides.desktopSession ?? null,
    desktopSessionTokens: overrides.desktopSessionTokens,
    mailer: overrides.mailer,
    webmasterEmail: overrides.webmasterEmail,
    isProduction: overrides.isProduction ?? false,
    authSecret: overrides.authSecret ?? "test-desktop-secret",
    db,
    requestId: "desktop-test-request",
    logger: getPinoLogger({ prettier: false }),
  });
}

function createDesktopFakeDb(): Db {
  const otpChallenges = new Map<string, Record<string, unknown>>();
  const desktopSessions = new Map<string, Record<string, unknown>>();
  const cashDocs: Array<Record<string, unknown>> = [
    {
      _id: "cash-prev-salitre",
      amount: 1000,
      clientId: "",
      date: Date.UTC(2026, 11, 1, 10, 0),
      description: "Saldo previo",
      type: "efectivo",
      user: "salitre",
      cart: [],
    },
    {
      _id: "cash-prev-buena",
      amount: 300,
      clientId: "",
      date: Date.UTC(2026, 11, 1, 10, 0),
      description: "Saldo previo buena",
      type: "efectivo",
      user: "buenaventura",
      cart: [],
    },
    {
      _id: "cash-day-billed",
      amount: 55,
      clientId: "cli-2",
      date: Date.UTC(2026, 11, 7, 11, 0),
      description: "Limpieza facial",
      type: "tarjeta",
      user: "salitre",
      billNumber: "14000123",
      cart: ["TRT-101"],
    },
    {
      _id: "cash-day-online",
      amount: 80,
      clientId: "cli-1",
      date: Date.UTC(2026, 11, 7, 12, 0),
      description: "Compra online",
      type: "sabadell",
      user: "online",
      cart: ["PRD-1"],
    },
  ];
  const bonusDocs: Array<Record<string, unknown>> = [
    {
      _id: "bonus-trt-1",
      clientId: "cli-2",
      created: Date.now(),
      price: 100,
      credit: 0,
      payed: 50,
      finished: false,
      title: "2 Lpg Corporal",
      transactionId: "cash-day-billed",
      transactions: [],
      treatments: ["TRT-101", "TRT-101"],
    },
    {
      _id: "bonus-credit-1",
      clientId: "cli-2",
      created: Date.now() - 86_400_000,
      price: 50,
      credit: 50,
      payed: 50,
      finished: false,
      title: "Tarjeta Regalo 50",
      transactionId: "",
      transactions: [],
      treatments: [],
    },
  ];
  const orderDocs: Array<Record<string, unknown>> = [
    {
      _id: "order-1",
      amount: 14500,
      created: "2026-12-07T10:00:00.000Z",
      timestamp: Date.now() - 3_600_000,
      email: "lucia@example.com",
      payed: true,
      userId: "cli-2",
      sendTo: {
        name: "Lucía Gómez",
        address: "C. Larios 1",
        city: "Málaga",
        cap: "29001",
        tel: "600111222",
        isGift: 0,
      },
      cart: [
        { id: "TRT-101", used: false },
        { id: "TRT-101", used: false },
        { id: "PRD-1", used: false },
        { id: "TAR-1", used: false },
      ],
      gifts: [],
    },
  ];
  const activeClients: Array<Record<string, unknown> & { _id: string; name: string }> = [
    {
      _id: "cli-2",
      name: "Lucía",
      surname: "gómez",
      tel: "600111222",
      email: "lucia@example.com",
      user: "salitre",
      notes: "Prefiere cita por la tarde",
      notifications: { bookReminder: "email", promotions: "email" },
      created: Date.UTC(2025, 4, 10),
      lastVisited: Date.UTC(2026, 2, 1),
      lastVisitedCenterIndex: 0,
      lastActionOnline: Date.UTC(2026, 3, 2),
    },
    {
      _id: "cli-1",
      name: "Aaron",
      surname: "",
      tel: "625380633",
      email: "aaron@example.com",
      user: "online",
      notifications: { bookReminder: "email", promotions: "none" },
      created: Date.UTC(2025, 1, 5),
    },
  ];
  return {
    collection(name: string) {
      if (name === "centers") {
        const centerDocs = [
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
            rooms: ["Cera", "Cabina 1"],
            google: { latitude: "36.7", longitude: "-4.4", placeId: "p0", embedSrc: "e0" },
          },
          {
            _id: "640f8baea6ec0f3ec1f7132e",
            id: "buenaventura",
            index: 1,
            label: "Buenaventura",
            color: "#ffe1f0",
            address: "C. Buenaventura, 5",
            phone: "951 000 001",
            mobile: "633 000 001",
            closed: false,
            physical: true,
            billRef: "15",
            bbvaRef: null,
            rooms: ["Manicura"],
            google: { latitude: "36.7", longitude: "-4.4", placeId: "p1", embedSrc: "e1" },
          },
        ];
        return {
          find: () => ({
            toArray: async () => centerDocs,
            sort: () => ({
              toArray: async () => centerDocs,
            }),
          }),
        };
      }
      if (name === "calendars") {
        return {
          find: () => ({
            sort: () => ({
              toArray: async () => [
                {
                  _id: "cal-1",
                  from: Date.UTC(2026, 0, 1),
                  to: Date.UTC(2027, 0, 1),
                  weeks: [
                    {
                      created: Date.UTC(2026, 0, 1),
                      days: [0, 1, 2, 3, 4, 5, 6].map(() => [
                        { centerIndex: 0, workerIndex: 0, from: 9, to: 20, created: 1 },
                        { centerIndex: 1, workerIndex: 1, from: 9, to: 20, created: 1 },
                      ]),
                    },
                  ],
                  exceptions: [],
                },
              ],
              limit: () => ({ next: async () => null }),
            }),
          }),
        };
      }
      if (name === "treatments") {
        const treatmentRows = [
          {
            id: "TRT-101",
            title: "Lpg Corporal",
            price: 50,
            type: "Corporales",
            active: true,
            canBookOnline: true,
            needRoom: true,
            equipments: ["EQUI-2"],
          },
        ];
        return {
          findOne: async (filter: { id?: string }) =>
            treatmentRows.find((t) => t.id === filter.id) ?? null,
          find: () => ({
            toArray: async () => treatmentRows,
          }),
        };
      }
      if (name === "products") {
        return {
          find: () => ({
            toArray: async () => [
              {
                id: "PRD-1",
                title: "Crema Hidratante",
                price: 25,
                available: true,
                quantity: "3 uds",
              },
            ],
          }),
        };
      }
      if (name === "promotions") {
        return {
          find: () => ({
            toArray: async () => [
              {
                _id: "promo-1",
                id: "PROMO-1",
                title: "Promo Lpg x2",
                from: 0,
                to: Date.UTC(2028, 0, 1),
                discounts: [{ operator: "and", id: "TRT-101", quantity: 2, multiplier: 0.9 }],
              },
            ],
          }),
        };
      }
      if (name === "bonusCards") {
        return {
          find: () => ({
            toArray: async () => [
              {
                id: "TAR-1",
                title: "Bono 3 Lpg",
                price: 120,
                credit: 0,
                treatments: [{ id: "TRT-101", quantity: 3 }],
                from: 0,
                to: Date.UTC(2028, 0, 1),
                position: 0,
                description: "",
                deleted: false,
              },
              {
                id: "TAR-CREDIT",
                title: "Tarjeta Regalo",
                price: 0,
                credit: 50,
                treatments: [],
                from: 0,
                to: Date.UTC(2028, 0, 1),
                position: 1,
                description: "",
                deleted: false,
              },
            ],
          }),
        };
      }
      if (name === "processes") {
        return {
          find: () => ({
            toArray: async () => [{ processId: 3, treatments: ["TRT-101"] }],
          }),
        };
      }
      if (name === "users") {
        const matchesFilter = (
          doc: Record<string, unknown>,
          filter: Record<string, unknown>,
        ): boolean => {
          const andClauses = filter.$and;
          if (!Array.isArray(andClauses)) return true;
          return andClauses.every((clause) => {
            const orList = (clause as { $or?: Array<Record<string, RegExp>> }).$or ?? [];
            return orList.some((cond) => {
              const entry = Object.entries(cond)[0];
              if (!entry) return false;
              const [field, rx] = entry;
              const val = doc[field];
              return typeof val === "string" && rx.test(val);
            });
          });
        };
        return {
          findOne: async (filter: {
            $or?: Array<{ _id?: unknown; email?: unknown }>;
            _id?: unknown;
          }) => {
            if (filter.$or) {
              for (const entry of filter.$or) {
                if (entry._id !== undefined) {
                  const found = activeClients.find((c) => c._id === String(entry._id));
                  if (found) return found;
                }
                if (entry.email !== undefined) {
                  const found = activeClients.find((c) => {
                    const emailVal = typeof c.email === "string" ? c.email : "";
                    if (entry.email instanceof RegExp) return entry.email.test(emailVal);
                    return emailVal.toLowerCase() === String(entry.email).toLowerCase();
                  });
                  if (found) return found;
                }
              }
              return null;
            }
            if (filter._id !== undefined) {
              return activeClients.find((c) => c._id === String(filter._id)) ?? null;
            }
            return null;
          },
          insertOne: async (doc: Record<string, unknown>) => {
            const idStr = String(doc._id);
            activeClients.push({
              ...doc,
              _id: idStr,
              name: String(doc.name ?? ""),
            });
            return { insertedId: doc._id };
          },
          updateOne: async (
            filter: { $or?: Array<{ _id?: unknown }>; _id?: unknown },
            update: { $set?: Record<string, unknown> },
          ) => {
            const ids = filter.$or
              ? filter.$or.map((entry) => String(entry._id))
              : filter._id
                ? [String(filter._id)]
                : [];
            const index = activeClients.findIndex((c) => ids.includes(c._id));
            if (index === -1) return { matchedCount: 0, modifiedCount: 0 };
            activeClients[index] = {
              ...activeClients[index]!,
              ...(update.$set ?? {}),
            };
            return { matchedCount: 1, modifiedCount: 1 };
          },
          countDocuments: async (filter: Record<string, unknown>) =>
            activeClients.filter((c) => matchesFilter(c, filter)).length,
          find: (filter: Record<string, unknown>) => {
            if ("$or" in filter) {
              return { toArray: async () => activeClients };
            }
            const matched = activeClients.filter((c) => matchesFilter(c, filter));
            const makeCursor = (list: typeof activeClients, skipN = 0, limitN = list.length) => ({
              sort: () =>
                makeCursor(
                  [...list].sort((a, b) => a.name.localeCompare(b.name, "es")),
                  skipN,
                  limitN,
                ),
              skip: (n: number) => makeCursor(list, n, limitN),
              limit: (n: number) => makeCursor(list, skipN, n),
              toArray: async () => list.slice(skipN, skipN + limitN),
            });
            return makeCursor(matched);
          },
        };
      }
      if (name === "bookings") {
        const todayStr = getMadridDateParts(Date.now()).dateStr;
        const futureStart = madridLocalToUtcMs(todayStr, 22);
        const futureEnd = madridLocalToUtcMs(todayStr, 23);
        const pastStart = Date.UTC(2026, 10, 1, 10, 0);
        const pastEnd = Date.UTC(2026, 10, 1, 11, 0);
        const bookingRows = [
          {
            _id: "book-future-1",
            workerId: "w-1",
            summary: "Cita futura",
            start: Date.now() + 86_400_000,
            end: Date.now() + 86_400_000 + 3_600_000,
            label: "",
            processId: 98,
            clientId: "cli-2",
            treatments: ["TRT-101"],
            email: "lucia@example.com",
            blockedWith: "",
          },
          {
            _id: "book-1",
            workerId: "w-1",
            summary: "",
            start: futureStart,
            end: futureEnd,
            label: "",
            processId: 98,
            clientId: "cli-2",
            treatments: ["TRT-101"],
            email: "lucia@example.com",
            blockedWith: "",
          },
          {
            _id: "book-past-1",
            workerId: "w-1",
            summary: "Visita pasada",
            start: pastStart,
            end: pastEnd,
            label: "",
            processId: 98,
            clientId: "cli-2",
            treatments: ["TRT-101"],
            email: "lucia@example.com",
            blockedWith: "",
          },
          {
            _id: "book-2",
            workerId: "w-2",
            summary: "",
            start: futureStart,
            end: futureEnd,
            label: "",
            processId: 98,
            clientId: "cli-1",
            treatments: ["TRT-101"],
            email: "aaron@example.com",
            blockedWith: "",
          },
          {
            _id: "book-ignored",
            workerId: "w-1",
            summary: "Bloqueo",
            start: futureStart,
            end: futureEnd,
            label: "Bloqueo",
            processId: 99,
            clientId: "",
            treatments: [],
            email: "",
            blockedWith: "",
          },
        ];
        return {
          find: (filter: Record<string, unknown> = {}) => {
            const matched = bookingRows.filter((b) => {
              if (typeof filter.clientId === "string" && b.clientId !== filter.clientId) {
                return false;
              }
              if (Array.isArray(filter.$or)) {
                const ok = filter.$or.some((clause) => {
                  if (!clause || typeof clause !== "object") return false;
                  return Object.entries(clause as Record<string, unknown>).some(
                    ([k, v]) => String((b as Record<string, unknown>)[k]) === String(v),
                  );
                });
                if (!ok) return false;
              }
              const startFilter = filter.start as { $lt?: number } | undefined;
              if (startFilter?.$lt !== undefined && !(b.start < startFilter.$lt)) return false;
              const endFilter = filter.end as { $gt?: number } | undefined;
              if (endFilter?.$gt !== undefined && !(b.end > endFilter.$gt)) return false;
              return true;
            });
            return {
              sort: () => ({
                toArray: async () => [...matched].sort((a, b) => b.start - a.start),
              }),
              toArray: async () => matched,
            };
          },
        };
      }
      if (name === "closures") {
        return {
          find: () => ({
            toArray: async () => [],
          }),
        };
      }
      if (name === "workers") {
        return {
          find: () => ({
            sort: () => ({
              toArray: async () => [
                {
                  _id: "641f447ae6e56816dae57001",
                  id: "w-1",
                  index: 0,
                  label: "Elena",
                  fullName: "Elena Ruiz",
                  email: "elena@inandoutbelleza.es",
                  photo: "",
                  breakTimeDuration: 30,
                  isWaitingList: false,
                  autoAcceptHours: true,
                  totalHolidays: 22,
                  treatments: [{ id: "TRT-101", duration: 60 }],
                },
                {
                  _id: "641f447ae6e56816dae57002",
                  id: "w-2",
                  index: 1,
                  label: "Sofia",
                  fullName: "Sofia Perez",
                  email: "sofia@inandoutbelleza.es",
                  photo: "",
                  breakTimeDuration: 30,
                  isWaitingList: false,
                  autoAcceptHours: true,
                  totalHolidays: 22,
                  treatments: [{ id: "TRT-101", duration: 60 }],
                },
              ],
            }),
          }),
        };
      }
      if (name === "settings") {
        return {
          findOne: async () => ({
            _id: "settings-1",
            freeChargeLimit: 50,
            sendingCharge: 6,
            bookingOnlineEnabled: true,
            cashAdjustments: {
              salitre: 3500,
              buenaventura: 200,
            },
            minDaysHolidayRequest: 7,
          }),
        };
      }
      if (name === "cash") {
        const matchesIdFilter = (
          doc: Record<string, unknown>,
          filter: { $or?: Array<{ _id?: unknown }>; _id?: unknown },
        ) => {
          const ids = filter.$or
            ? filter.$or.map((entry) => String(entry._id))
            : filter._id
              ? [String(filter._id)]
              : [];
          return ids.includes(String(doc._id));
        };
        const matchesCashQuery = (
          doc: Record<string, unknown>,
          filter: Record<string, unknown>,
        ): boolean => {
          for (const [key, val] of Object.entries(filter)) {
            if (key === "$or" && Array.isArray(val)) {
              const orMatched = val.some((clause) => {
                if (!clause || typeof clause !== "object") return false;
                return Object.entries(clause as Record<string, unknown>).some(
                  ([k, v]) => String(doc[k]) === String(v),
                );
              });
              if (!orMatched) return false;
            } else if (key === "user" && val && typeof val === "object" && "$in" in val) {
              const allowed = (val as { $in: string[] }).$in;
              if (!allowed.includes(String(doc.user))) return false;
            } else if (key === "date" && val && typeof val === "object") {
              const range = val as { $gte?: number; $lte?: number };
              const docDate = Number(doc.date);
              if (range.$gte !== undefined && docDate < range.$gte) return false;
              if (range.$lte !== undefined && docDate > range.$lte) return false;
            } else if (doc[key] !== val) {
              return false;
            }
          }
          return true;
        };
        return {
          findOne: async (filter: { $or?: Array<{ _id?: unknown }>; _id?: unknown }) =>
            cashDocs.find((c) => matchesIdFilter(c, filter)) ?? null,
          insertOne: async (doc: Record<string, unknown>) => {
            cashDocs.push({ ...doc, _id: String(doc._id) });
            return { insertedId: doc._id };
          },
          updateOne: async (
            filter: { $or?: Array<{ _id?: unknown }>; _id?: unknown },
            update: { $set?: Record<string, unknown> },
          ) => {
            const index = cashDocs.findIndex((c) => matchesIdFilter(c, filter));
            if (index === -1) return { matchedCount: 0, modifiedCount: 0 };
            cashDocs[index] = { ...cashDocs[index]!, ...(update.$set ?? {}) };
            return { matchedCount: 1, modifiedCount: 1 };
          },
          deleteOne: async (filter: { $or?: Array<{ _id?: unknown }>; _id?: unknown }) => {
            const index = cashDocs.findIndex((c) => matchesIdFilter(c, filter));
            if (index === -1) return { deletedCount: 0 };
            cashDocs.splice(index, 1);
            return { deletedCount: 1 };
          },
          find: (filter: Record<string, unknown>) => {
            const matched = cashDocs.filter((c) => matchesCashQuery(c, filter));
            return {
              toArray: async () => [...matched],
              sort: () => ({
                toArray: async () => [...matched].sort((a, b) => Number(b.date) - Number(a.date)),
              }),
            };
          },
          aggregate: (pipeline: Array<{ $match?: Record<string, unknown> }>) => ({
            toArray: async () => {
              const match = pipeline.find((stage) => stage.$match)?.$match ?? {};
              const matched = cashDocs.filter((c) => matchesCashQuery(c, match));
              const total = matched.reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
              return matched.length > 0 ? [{ _id: null, total }] : [];
            },
          }),
        };
      }
      if (name === "bonus") {
        const matchesId = (
          doc: Record<string, unknown>,
          filter: { $or?: Array<{ _id?: unknown }>; _id?: unknown },
        ) => {
          const ids = filter.$or
            ? filter.$or.map((e) => String(e._id))
            : filter._id
              ? [String(filter._id)]
              : [];
          return ids.includes(String(doc._id));
        };
        return {
          findOne: async (filter: { $or?: Array<{ _id?: unknown }>; _id?: unknown }) =>
            bonusDocs.find((b) => matchesId(b, filter)) ?? null,
          insertOne: async (doc: Record<string, unknown>) => {
            bonusDocs.push({ ...doc, _id: String(doc._id) });
            return { insertedId: doc._id };
          },
          updateOne: async (
            filter: { $or?: Array<{ _id?: unknown }>; _id?: unknown },
            update: { $set?: Record<string, unknown> },
          ) => {
            const idx = bonusDocs.findIndex((b) => matchesId(b, filter));
            if (idx === -1) return { matchedCount: 0, modifiedCount: 0 };
            bonusDocs[idx] = { ...bonusDocs[idx]!, ...(update.$set ?? {}) };
            return { matchedCount: 1, modifiedCount: 1 };
          },
          deleteOne: async (filter: { $or?: Array<{ _id?: unknown }>; _id?: unknown }) => {
            const idx = bonusDocs.findIndex((b) => matchesId(b, filter));
            if (idx === -1) return { deletedCount: 0 };
            bonusDocs.splice(idx, 1);
            return { deletedCount: 1 };
          },
          find: (filter: { clientId?: unknown }) => {
            const matched = filter.clientId
              ? bonusDocs.filter((b) => String(b.clientId) === String(filter.clientId))
              : bonusDocs;
            return {
              toArray: async () => [...matched],
              sort: () => ({
                toArray: async () =>
                  [...matched].sort((a, b) => Number(b.created) - Number(a.created)),
              }),
            };
          },
        };
      }
      if (name === "orders") {
        const matchesId = (
          doc: Record<string, unknown>,
          filter: { $or?: Array<{ _id?: unknown }>; _id?: unknown },
        ) => {
          const ids = filter.$or
            ? filter.$or.map((e) => String(e._id))
            : filter._id
              ? [String(filter._id)]
              : [];
          return ids.includes(String(doc._id));
        };
        return {
          findOne: async (filter: { $or?: Array<{ _id?: unknown }>; _id?: unknown }) =>
            orderDocs.find((o) => matchesId(o, filter)) ?? null,
          updateOne: async (
            filter: { $or?: Array<{ _id?: unknown }>; _id?: unknown },
            update: { $set?: Record<string, unknown> },
          ) => {
            const idx = orderDocs.findIndex((o) => matchesId(o, filter));
            if (idx === -1) return { matchedCount: 0, modifiedCount: 0 };
            orderDocs[idx] = { ...orderDocs[idx]!, ...(update.$set ?? {}) };
            return { matchedCount: 1, modifiedCount: 1 };
          },
          find: (filter: { userId?: unknown }) => {
            const matched = filter.userId
              ? orderDocs.filter((o) => String(o.userId) === String(filter.userId))
              : orderDocs;
            return {
              sort: () => ({
                toArray: async () =>
                  [...matched].sort((a, b) => Number(b.timestamp) - Number(a.timestamp)),
              }),
            };
          },
        };
      }
      if (name === "desktop_sessions") {
        return {
          findOne: async (filter: { sid?: string }) =>
            filter.sid ? (desktopSessions.get(filter.sid) ?? null) : null,
          insertOne: async (doc: Record<string, unknown>) => {
            const sid = typeof doc.sid === "string" ? doc.sid : "";
            if (sid) desktopSessions.set(sid, doc);
            return { insertedId: sid };
          },
          updateOne: async (
            filter: { sid?: string },
            update: { $set?: Record<string, unknown> },
          ) => {
            const sid = filter.sid;
            const existing = sid ? desktopSessions.get(sid) : undefined;
            if (!sid || !existing) return { matchedCount: 0, modifiedCount: 0 };
            desktopSessions.set(sid, { ...existing, ...(update.$set ?? {}) });
            return { matchedCount: 1, modifiedCount: 1 };
          },
        };
      }
      if (name === "desktop_otp_challenges") {
        return {
          findOne: async (filter: { userId?: string }) =>
            filter.userId ? (otpChallenges.get(filter.userId) ?? null) : null,
          updateOne: async (
            filter: { userId: string },
            update: { $set?: Record<string, unknown> },
            opts?: { upsert?: boolean },
          ) => {
            const existing = otpChallenges.get(filter.userId);
            if (!existing && !opts?.upsert) return { matchedCount: 0, modifiedCount: 0 };
            otpChallenges.set(filter.userId, {
              ...(existing ?? {}),
              ...(update.$set ?? {}),
            });
            return { matchedCount: existing ? 1 : 0, modifiedCount: existing ? 1 : 0 };
          },
          deleteOne: async (filter: { userId: string }) => {
            const deleted = otpChallenges.delete(filter.userId);
            return { deletedCount: deleted ? 1 : 0 };
          },
        };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;
}

describe("desktopRouter", () => {
  it("reports health when database is connected and fails when unavailable", async () => {
    const noDbCaller = createDesktopCaller();
    await expect(noDbCaller.health()).rejects.toThrow("Database connection unavailable");

    const caller = createDesktopCaller(createDesktopFakeDb());
    await expect(caller.health()).resolves.toEqual({
      ok: true,
      service: "in-and-out-desktop",
    });
  });

  it("lists legacy serverInfo admin accounts plus active workers with empty permissions", async () => {
    const caller = createDesktopCaller(createDesktopFakeDb());
    const accounts = await caller.auth.accounts();

    expect(accounts.map((a) => a.id)).toEqual([
      "salitre",
      "buenaventura",
      "portanueva",
      "maxi",
      "carmen",
      "641f447ae6e56816dae57001",
      "641f447ae6e56816dae57002",
    ]);
    for (const account of accounts) {
      expect(account.permissions).toEqual({ pages: [], centers: [] });
    }
    expect(accounts[0]).toMatchObject({
      id: "salitre",
      name: "Salitre",
      kind: "center",
      subject: "center:salitre",
      adminLevel: 0,
      otp: ["carmencitamr26@hotmail.com", "massi.cattaneo.it@gmail.com"],
    });
    expect(accounts[3]).toMatchObject({
      id: "maxi",
      name: "Maxi",
      kind: "admin",
      subject: "admin:maxi",
      adminLevel: 2,
      otp: ["massi.cattaneo.it@gmail.com"],
    });
    expect(accounts[5]).toMatchObject({
      id: "641f447ae6e56816dae57001",
      name: "Elena Ruiz",
      kind: "worker",
      subject: "worker:641f447ae6e56816dae57001",
      adminLevel: 1,
      otp: ["elena@inandoutbelleza.es"],
    });
  });

  it("blocks unauthenticated desktop routes and authenticates via single-use OTP flow", async () => {
    const db = createDesktopFakeDb();
    const sentEmails: SendEmailPayload[] = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: async (payload) => {
        sentEmails.push(payload);
      },
    };
    const tokenService = createDesktopSessionTokenService("desktop-test-secret");

    const anonCaller = createDesktopCaller(db, {
      mailer,
      desktopSessionTokens: tokenService,
      authSecret: "desktop-test-secret",
      isProduction: false,
    });

    await expect(anonCaller.auth.me()).resolves.toEqual({
      authenticated: false,
      user: null,
    });
    await expect(anonCaller.centers.list()).rejects.toThrow("Desktop authentication required");
    await expect(anonCaller.workers.list()).rejects.toThrow("Desktop authentication required");
    await expect(
      anonCaller.clients.update({
        id: "cli-2",
        name: "Lucía",
        surname: "Gómez",
        tel: "600111222",
        email: "lucia@example.com",
        notes: "",
        wantsNewsletter: false,
      }),
    ).rejects.toThrow("Desktop authentication required");
    await expect(
      anonCaller.clients.create({
        name: "Nuevo",
        surname: "",
        tel: "",
        email: "",
        notes: "",
        wantsNewsletter: true,
      }),
    ).rejects.toThrow("Desktop authentication required");

    // Request OTP in dev mode -> routes to webmasterEmail and logs center OTP
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const requested = await anonCaller.auth.requestOtp({ userId: "salitre" });
    expect(requested).toEqual({ sent: true, userId: "salitre" });
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.to).toBe("massi.cattaneo.it@gmail.com");

    const otpMatch = sentEmails[0]?.text.match(/\b(\d{6})\b/);
    expect(otpMatch?.[1]).toBeTruthy();
    const validOtp = otpMatch![1]!;
    expect(infoSpy).toHaveBeenCalledWith(`[desktop-auth] Salitre: ${validOtp}`);

    // Wrong OTP fails
    await expect(anonCaller.auth.verifyOtp({ userId: "salitre", code: "000000" })).rejects.toThrow(
      "Invalid or expired OTP code",
    );

    // Valid OTP returns bearer token + user with unique actor subject & sid
    const verified = await anonCaller.auth.verifyOtp({ userId: "salitre", code: validOtp });
    expect(verified.user.id).toBe("salitre");
    expect(verified.user.kind).toBe("center");
    expect(verified.user.subject).toBe("center:salitre");
    expect(verified.user.permissions).toEqual({ pages: [], centers: [] });
    expect(verified.token).toBeTruthy();

    const verifiedPayload = tokenService.verifyToken(verified.token);
    expect(verifiedPayload).toMatchObject({
      userId: "salitre",
      kind: "center",
      adminLevel: 0,
      subject: "center:salitre",
    });
    expect(verifiedPayload?.sid).toBeTruthy();

    // OTP cannot be reused
    await expect(anonCaller.auth.verifyOtp({ userId: "salitre", code: validOtp })).rejects.toThrow(
      "Invalid or expired OTP code",
    );

    // Production mode routes OTP to adminUser.otp: center OTP is logged, worker OTP is NOT logged
    try {
      infoSpy.mockClear();
      const prodCaller = createDesktopCaller(db, {
        mailer,
        desktopSessionTokens: tokenService,
        authSecret: "desktop-test-secret",
        isProduction: true,
      });
      await prodCaller.auth.requestOtp({ userId: "salitre" });
      const prodCenterOtp = sentEmails[1]?.text.match(/\b(\d{6})\b/)?.[1];
      expect(infoSpy).toHaveBeenCalledWith(`[desktop-auth] Salitre: ${prodCenterOtp}`);

      infoSpy.mockClear();
      await prodCaller.auth.requestOtp({ userId: "641f447ae6e56816dae57001" });
      expect(sentEmails[2]?.to).toBe("elena@inandoutbelleza.es");
      expect(infoSpy).not.toHaveBeenCalled();
    } finally {
      infoSpy.mockRestore();
    }

    // Authenticated desktop caller can access centers, workers, clients, and revoke on logout
    const staffCaller = createDesktopCaller(db, {
      desktopSession: verifiedPayload,
      desktopSessionTokens: tokenService,
    });

    const me = await staffCaller.auth.me();
    expect(me.authenticated).toBe(true);
    expect(me.user?.id).toBe("salitre");
    expect(me.user?.subject).toBe("center:salitre");

    const centers = await staffCaller.centers.list();
    expect(centers).toHaveLength(2);
    expect(centers[0]).toMatchObject({
      id: "salitre",
      label: "Salitre",
      billRef: "14",
      bbvaRef: "14",
      rooms: ["Cera", "Cabina 1"],
    });

    const workers = await staffCaller.workers.list();
    expect(workers).toHaveLength(2);
    expect(workers[0]?.fullName).toBe("Elena Ruiz");

    const page1 = await staffCaller.clients.list({ offset: 0, limit: 1 });
    expect(page1).toEqual({
      items: [expect.objectContaining({ id: "cli-1", name: "Aaron" })],
      total: 2,
      nextOffset: 1,
    });

    const page2 = await staffCaller.clients.list({ offset: 1, limit: 1 });
    expect(page2).toEqual({
      items: [expect.objectContaining({ id: "cli-2", name: "Lucía" })],
      total: 2,
      nextOffset: null,
    });

    const searched = await staffCaller.clients.list({ search: "lucia" });
    expect(searched.total).toBe(1);
    expect(searched.items[0]?.id).toBe("cli-2");
    expect(searched.nextOffset).toBeNull();

    const detail = await staffCaller.clients.byId({ id: "cli-2" });
    expect(detail).toMatchObject({
      id: "cli-2",
      name: "Lucía",
      surname: "gómez",
      tel: "600111222",
      email: "lucia@example.com",
      user: "salitre",
      notes: "Prefiere cita por la tarde",
      wantsNewsletter: true,
      inactive: false,
      lastVisitedCenterLabel: "Salitre",
    });
    await expect(staffCaller.clients.byId({ id: "nonexistent" })).rejects.toThrow(
      "Cliente no encontrado",
    );

    const updatedClient = await staffCaller.clients.update({
      id: "cli-2",
      name: "Lucía María",
      surname: "Gómez Pérez",
      tel: "600999888",
      email: "LUCIA.NUEVO@EXAMPLE.COM",
      notes: "Prefiere cita por la mañana",
      wantsNewsletter: false,
    });
    expect(updatedClient).toMatchObject({
      id: "cli-2",
      name: "Lucía María",
      surname: "Gómez Pérez",
      tel: "600999888",
      email: "lucia.nuevo@example.com",
      notes: "Prefiere cita por la mañana",
      wantsNewsletter: false,
      lastVisitedCenterLabel: "Salitre",
    });

    const reloadedClient = await staffCaller.clients.byId({ id: "cli-2" });
    expect(reloadedClient).toEqual(updatedClient);

    await expect(
      staffCaller.clients.update({
        id: "nonexistent",
        name: "Test",
        surname: "",
        tel: "",
        email: "",
        notes: "",
        wantsNewsletter: false,
      }),
    ).rejects.toThrow("Cliente no encontrado");

    await expect(
      staffCaller.clients.update({
        id: "cli-2",
        name: "   ",
        surname: "",
        tel: "",
        email: "",
        notes: "",
        wantsNewsletter: true,
      }),
    ).rejects.toThrow();

    await expect(
      staffCaller.clients.update({
        id: "cli-2",
        name: "Lucía",
        surname: "",
        tel: "",
        email: "not-an-email",
        notes: "",
        wantsNewsletter: true,
      }),
    ).rejects.toThrow();

    // Creating a client with duplicate email is rejected with CONFLICT
    await expect(
      staffCaller.clients.create({
        name: "Duplicada",
        surname: "",
        tel: "",
        email: "LUCIA.NUEVO@EXAMPLE.COM",
        notes: "",
        wantsNewsletter: true,
      }),
    ).rejects.toThrow("Ya existe un cliente con este email");

    // Creating a new client persists in users with center origin and returns detail DTO
    const createdClient = await staffCaller.clients.create({
      name: "Sofía",
      surname: "Martínez",
      tel: "622333444",
      email: "SOFIA@EXAMPLE.COM",
      notes: "Cliente nueva",
      wantsNewsletter: true,
    });
    expect(createdClient).toMatchObject({
      name: "Sofía",
      surname: "Martínez",
      tel: "622333444",
      email: "sofia@example.com",
      user: "salitre",
      notes: "Cliente nueva",
      wantsNewsletter: true,
      inactive: false,
    });
    expect(await staffCaller.clients.byId({ id: createdClient.id })).toEqual(createdClient);

    // Creating a walk-in client without email succeeds
    const walkInClient = await staffCaller.clients.create({
      name: "Sin Email",
      surname: "",
      tel: "699888777",
      email: "",
      notes: "",
      wantsNewsletter: false,
    });
    expect(walkInClient).toMatchObject({
      name: "Sin Email",
      email: "",
      wantsNewsletter: false,
      user: "salitre",
    });

    const todayStr = getMadridDateParts(Date.now()).dateStr;
    const salitreToday = await fetchDesktopTodayBookings(db, {
      nowMs: madridLocalToUtcMs(todayStr, 9),
      allowedCenters: resolveDesktopAllowedCenters(verified.user),
    });
    expect(salitreToday.centers.map((c) => c.id)).toEqual(["salitre"]);
    expect(salitreToday.bookings).toEqual([
      expect.objectContaining({
        id: "book-1",
        processId: 3,
        workerLabel: "Elena",
        centerId: "salitre",
        centerColor: "#cdfaff",
        clientId: "cli-2",
        clientName: "Lucía María",
        clientSurname: "Gómez Pérez",
        clientTel: "600999888",
        description: "Lpg Corporal",
        timeLabel: "22:00",
        endTimeLabel: "23:00",
        usesRoom: true,
        treatments: ["TRT-101"],
        isPaid: false,
      }),
    ]);

    // Online payments must NOT mark an in-center booking as paid
    await db.collection("cash").insertOne({
      _id: new ObjectId(),
      amount: 55,
      clientId: "cli-2",
      date: madridLocalToUtcMs(todayStr, 10),
      description: "Compra online",
      type: "sabadell",
      user: "online",
      cart: ["TRT-101"],
    });
    const afterOnline = await fetchDesktopTodayBookings(db, {
      nowMs: madridLocalToUtcMs(todayStr, 9),
      allowedCenters: resolveDesktopAllowedCenters(verified.user),
    });
    expect(afterOnline.bookings[0]?.isPaid).toBe(false);

    // In-center payment today covering the booking's treatment marks it as paid
    await db.collection("cash").insertOne({
      _id: new ObjectId(),
      amount: 55,
      clientId: "cli-2",
      date: madridLocalToUtcMs(todayStr, 11),
      description: "Lpg Corporal",
      type: "tarjeta",
      user: "salitre",
      cart: ["TRT-101"],
    });
    const afterInCenterPay = await fetchDesktopTodayBookings(db, {
      nowMs: madridLocalToUtcMs(todayStr, 9),
      allowedCenters: resolveDesktopAllowedCenters(verified.user),
    });
    expect(afterInCenterPay.bookings[0]?.isPaid).toBe(true);
    expect(afterInCenterPay.bookings[0]?.paidVia).toBe("cash");

    const adminToday = await fetchDesktopTodayBookings(db, {
      nowMs: madridLocalToUtcMs(todayStr, 9),
    });
    expect(adminToday.centers.map((c) => c.id)).toEqual(["salitre", "buenaventura"]);
    expect(adminToday.bookings.map((b) => b.centerId)).toEqual(["salitre", "buenaventura"]);
    expect(adminToday.bookings.find((b) => b.id === "book-2")?.isPaid).toBe(false);

    // Redeeming a bonus session today marks the booking as paid via "bonus"
    await db.collection("bonus").insertOne({
      _id: new ObjectId(),
      clientId: "cli-1",
      created: madridLocalToUtcMs(todayStr, 8),
      price: 100,
      credit: 0,
      payed: 100,
      title: "Bono 3 Lpg",
      treatments: ["TRT-101", "TRT-101", "TRT-101"],
      transactions: [{ treatmentId: "TRT-101", created: madridLocalToUtcMs(todayStr, 11) }],
    });
    const adminTodayAfterBonus = await fetchDesktopTodayBookings(db, {
      nowMs: madridLocalToUtcMs(todayStr, 9),
    });
    expect(adminTodayAfterBonus.bookings.find((b) => b.id === "book-2")?.isPaid).toBe(true);
    expect(adminTodayAfterBonus.bookings.find((b) => b.id === "book-2")?.paidVia).toBe("bonus");

    // Paying via bookingId marks the exact booking as paid via "cash" even without a clientId (walk-in)
    await db.collection("cash").insertOne({
      _id: new ObjectId(),
      bookingId: "book-2",
      amount: 55,
      clientId: "",
      date: madridLocalToUtcMs(todayStr, 12),
      description: "Lpg Corporal",
      type: "efectivo",
      user: "buenaventura",
      cart: ["TRT-101"],
    });
    const adminTodayAfterBookingIdPay = await fetchDesktopTodayBookings(db, {
      nowMs: madridLocalToUtcMs(todayStr, 9),
    });
    expect(adminTodayAfterBookingIdPay.bookings.find((b) => b.id === "book-2")?.isPaid).toBe(true);
    expect(adminTodayAfterBookingIdPay.bookings.find((b) => b.id === "book-2")?.paidVia).toBe(
      "cash",
    );

    // Fallback: a free-text booking (no treatments) matches an unconsumed manual cash entry by clientId
    const { applyPaidFlagsToBookings } = await import(
      "../repositories/desktopBookings/paidMatching.js"
    );
    const manualBookings: Array<{
      id: string;
      start: number;
      clientId: string;
      treatments: string[];
      isPaid?: boolean;
      paidVia?: "cash" | "bonus" | "clientCash" | null;
      paidHint?: string | null;
    }> = [
      {
        id: "b-free",
        start: madridLocalToUtcMs(todayStr, 12),
        clientId: "cli-manual",
        treatments: [],
      },
      {
        id: "b-trt",
        start: madridLocalToUtcMs(todayStr, 13),
        clientId: "cli-manual",
        treatments: ["TRT-101"],
      },
    ];
    applyPaidFlagsToBookings(manualBookings, {
      cashRows: [
        {
          clientId: "cli-manual",
          amount: 55,
          description: "Lpg Corporal",
          user: "salitre",
          cart: ["TRT-101"],
        },
        {
          clientId: "cli-manual",
          amount: 22,
          description: "Manicura",
          user: "salitre",
          cart: [],
        },
      ],
      bonusRows: [],
      dayStartMs: madridLocalToUtcMs(todayStr, 0),
      dayEndMs: madridLocalToUtcMs(todayStr, 23),
    });
    expect(manualBookings[1]).toMatchObject({ isPaid: true, paidVia: "cash", paidHint: null });
    expect(manualBookings[0]).toMatchObject({
      isPaid: true,
      paidVia: "clientCash",
      paidHint: "22,00 € · Manicura",
    });

    // Logout revokes the session token server-side
    await expect(staffCaller.auth.logout()).resolves.toEqual({ loggedOut: true });
    await expect(staffCaller.auth.me()).resolves.toEqual({
      authenticated: false,
      user: null,
    });
    await expect(staffCaller.centers.list()).rejects.toThrow("Desktop session expired or revoked");
  });

  it("mounts desktopRouter separately at /trpc-desktop and verifies stateful Bearer tokens", async () => {
    const db = createDesktopFakeDb();
    const tokenService = createDesktopSessionTokenService("http-desktop-secret");
    const app = createApp({
      db,
      authSecret: "http-desktop-secret",
      desktopSessionTokens: tokenService,
    });

    const desktopHealthRes = await app.request("/trpc-desktop/health");
    expect(desktopHealthRes.status).toBe(200);
    await expect(desktopHealthRes.json()).resolves.toEqual({
      result: {
        data: { ok: true, service: "in-and-out-desktop" },
      },
    });

    const customerHealthRes = await app.request("/trpc/health");
    expect(customerHealthRes.status).toBe(404);

    const desktopCentersAnonRes = await app.request("/trpc-desktop/centers.list");
    expect(desktopCentersAnonRes.status).toBe(401);

    // Forged/unpersisted token without desktop_sessions row is rejected
    const unpersistedBearer = tokenService.signToken({ userId: "maxi", adminLevel: 2 });
    const rejectedRes = await app.request("/trpc-desktop/centers.list", {
      headers: { Authorization: `Bearer ${unpersistedBearer}` },
    });
    expect(rejectedRes.status).toBe(401);

    // Persisted session token works
    const signed = tokenService.signSession({ userId: "maxi", adminLevel: 2 });
    await db.collection("desktop_sessions").insertOne({
      sid: signed.payload.sid,
      userId: signed.payload.userId,
      kind: signed.payload.kind,
      subject: signed.payload.subject,
      adminLevel: signed.payload.adminLevel,
      createdAtMs: signed.payload.iat,
      expiresAtMs: signed.payload.exp,
      revokedAtMs: null,
    });

    const desktopCentersAuthRes = await app.request("/trpc-desktop/centers.list", {
      headers: { Authorization: `Bearer ${signed.token}` },
    });
    expect(desktopCentersAuthRes.status).toBe(200);
    const body = (await desktopCentersAuthRes.json()) as {
      result: { data: Array<{ id: string }> };
    };
    expect(body.result.data.map((c) => c.id)).toEqual(["salitre", "buenaventura"]);
  });

  it("enforces center/admin access on cash routes and computes drawer summaries, CRUD, and deposits", async () => {
    const db = createDesktopFakeDb();
    const tokenService = createDesktopSessionTokenService("cash-test-secret");

    const anonCaller = createDesktopCaller(db, { desktopSessionTokens: tokenService });
    await expect(anonCaller.cash.day({ date: "2026-12-07" })).rejects.toThrow(
      "Desktop authentication required",
    );

    // Worker account is blocked from cash routes
    const workerSigned = tokenService.signSession({
      userId: "641f447ae6e56816dae57001",
      adminLevel: 1,
    });
    await db.collection("desktop_sessions").insertOne({
      sid: workerSigned.payload.sid,
      userId: workerSigned.payload.userId,
      kind: workerSigned.payload.kind,
      subject: workerSigned.payload.subject,
      adminLevel: workerSigned.payload.adminLevel,
      createdAtMs: workerSigned.payload.iat,
      expiresAtMs: workerSigned.payload.exp,
      revokedAtMs: null,
    });
    const workerCaller = createDesktopCaller(db, {
      desktopSession: workerSigned.payload,
      desktopSessionTokens: tokenService,
    });
    await expect(workerCaller.cash.day({ date: "2026-12-07" })).rejects.toThrow(
      "Insufficient desktop permissions",
    );

    // Center account (salitre) only sees salitre and cannot touch buenaventura or billed/online entries
    const salitreSigned = tokenService.signSession({ userId: "salitre", adminLevel: 0 });
    await db.collection("desktop_sessions").insertOne({
      sid: salitreSigned.payload.sid,
      userId: salitreSigned.payload.userId,
      kind: salitreSigned.payload.kind,
      subject: salitreSigned.payload.subject,
      adminLevel: salitreSigned.payload.adminLevel,
      createdAtMs: salitreSigned.payload.iat,
      expiresAtMs: salitreSigned.payload.exp,
      revokedAtMs: null,
    });
    const salitreCaller = createDesktopCaller(db, {
      desktopSession: salitreSigned.payload,
      desktopSessionTokens: tokenService,
    });

    const initialDay = await salitreCaller.cash.day({ date: "2026-12-07" });
    expect(initialDay.isMultipleCenter).toBe(false);
    expect(initialDay.editableCenters.map((c) => c.id)).toEqual(["salitre"]);
    expect(initialDay.summaries).toHaveLength(1);
    // Salitre prior cash = 1000 + adjustment 3500 = 4500 -> capped at 4000
    expect(initialDay.summaries[0]).toMatchObject({
      centerId: "salitre",
      card: 55,
      cash: 0,
      actualCashBeforeToday: 4000,
      totalDrawerCash: 4000,
    });
    expect(initialDay.entries[0]?.canModify).toBe(false); // billed entry

    // Cannot create cash in another center
    await expect(
      salitreCaller.cash.create({
        amount: 20,
        clientId: "",
        date: madridLocalToUtcMs("2026-12-07", 14),
        description: "Test",
        type: "efectivo",
        user: "buenaventura",
      }),
    ).rejects.toThrow("No tienes permisos");

    // Cannot edit/delete billed entry
    await expect(
      salitreCaller.cash.update({
        id: "cash-day-billed",
        amount: 60,
        date: madridLocalToUtcMs("2026-12-07", 11),
        description: "Edit billed",
        type: "tarjeta",
        user: "salitre",
      }),
    ).rejects.toThrow("No se puede modificar un movimiento facturado u online");
    await expect(salitreCaller.cash.delete({ id: "cash-day-billed" })).rejects.toThrow(
      "No se puede eliminar un movimiento facturado u online",
    );

    // Create cash inflow, expense, and deposit in salitre
    const createdCash = await salitreCaller.cash.create({
      amount: 40,
      clientId: "cli-2",
      date: madridLocalToUtcMs("2026-12-07", 15),
      description: "Manicura",
      type: "efectivo",
      user: "salitre",
    });
    expect(createdCash.clientName).toBe("Lucía gómez");
    expect(createdCash.canModify).toBe(true);

    const createdExpense = await salitreCaller.cash.create({
      amount: -15,
      clientId: "",
      date: madridLocalToUtcMs("2026-12-07", 16),
      description: "Compra material",
      type: "efectivo",
      user: "salitre",
    });

    const createdDeposit = await salitreCaller.cash.createDeposit({
      amount: 200,
      date: madridLocalToUtcMs("2026-12-07", 17),
      user: "salitre",
    });
    expect(createdDeposit.amount).toBe(-200);
    expect(createdDeposit.description).toBe("Deposito en Banco");

    // Update the cash inflow
    const updatedCash = await salitreCaller.cash.update({
      id: createdCash.id,
      amount: 50,
      date: madridLocalToUtcMs("2026-12-07", 15.5),
      description: "Manicura semi",
      type: "efectivo",
      user: "salitre",
    });
    expect(updatedCash.amount).toBe(50);
    expect(updatedCash.clientId).toBe("cli-2");

    // Delete the expense
    await expect(salitreCaller.cash.delete({ id: createdExpense.id })).resolves.toEqual({
      deleted: true,
      id: createdExpense.id,
    });

    // Admin sees all centers + online and combined totalEntradas
    const adminSigned = tokenService.signSession({ userId: "maxi", adminLevel: 2 });
    await db.collection("desktop_sessions").insertOne({
      sid: adminSigned.payload.sid,
      userId: adminSigned.payload.userId,
      kind: adminSigned.payload.kind,
      subject: adminSigned.payload.subject,
      adminLevel: adminSigned.payload.adminLevel,
      createdAtMs: adminSigned.payload.iat,
      expiresAtMs: adminSigned.payload.exp,
      revokedAtMs: null,
    });
    const adminCaller = createDesktopCaller(db, {
      desktopSession: adminSigned.payload,
      desktopSessionTokens: tokenService,
    });

    const adminDay = await adminCaller.cash.day({ date: "2026-12-07" });
    expect(adminDay.isMultipleCenter).toBe(true);
    expect(adminDay.summaries.map((s) => s.centerId)).toEqual([
      "salitre",
      "buenaventura",
      "online",
    ]);
    expect(adminDay.summaries[0]).toMatchObject({
      centerId: "salitre",
      card: 55,
      debit: 0,
      deposit: 200,
      cash: 50,
      actualCashBeforeToday: 4000,
      totalDrawerCash: 4000,
    });
    expect(adminDay.summaries[1]).toMatchObject({
      centerId: "buenaventura",
      actualCashBeforeToday: 500,
      totalDrawerCash: 500,
    });
    expect(adminDay.summaries[2]).toMatchObject({
      centerId: "online",
      isOnline: true,
      sabadell: 80,
    });
    expect(adminDay.totalEntradas).toBe(185); // 55 card + 50 cash + 80 sabadell

    // Today's deposit in buenaventura reduces totalDrawerCash without making actualCashBeforeToday negative
    await adminCaller.cash.create({
      amount: 304,
      clientId: "",
      date: Date.UTC(2026, 11, 7, 15, 0),
      description: "Servicios efectivo",
      type: "efectivo",
      user: "buenaventura",
    });
    await adminCaller.cash.createDeposit({
      amount: 300,
      date: Date.UTC(2026, 11, 7, 15, 5),
      user: "buenaventura",
    });
    const afterBuenaDeposit = await adminCaller.cash.day({ date: "2026-12-07" });
    expect(afterBuenaDeposit.summaries[1]).toMatchObject({
      centerId: "buenaventura",
      cash: 304,
      deposit: 300,
      actualCashBeforeToday: 500,
      totalDrawerCash: 504,
    });
  });

  it("loads client workspace tabs (bonuses, orders, cash, bookings) and runs bonus/order mutations", async () => {
    const db = createDesktopFakeDb();
    const tokenService = createDesktopSessionTokenService("workspace-test-secret");
    const salitreSigned = tokenService.signSession({ userId: "salitre", adminLevel: 0 });
    await db.collection("desktop_sessions").insertOne({
      sid: salitreSigned.payload.sid,
      userId: salitreSigned.payload.userId,
      kind: salitreSigned.payload.kind,
      subject: salitreSigned.payload.subject,
      adminLevel: salitreSigned.payload.adminLevel,
      createdAtMs: salitreSigned.payload.iat,
      expiresAtMs: salitreSigned.payload.exp,
      revokedAtMs: null,
    });
    const caller = createDesktopCaller(db, {
      desktopSession: salitreSigned.payload,
      desktopSessionTokens: tokenService,
    });

    const ws = await caller.clients.workspace({ id: "cli-2" });
    expect(ws.clientId).toBe("cli-2");
    expect(ws.bonuses).toHaveLength(2);
    expect(ws.bonuses[0]).toMatchObject({
      id: "bonus-trt-1",
      price: 100,
      payed: 50,
      remainingAmountToPay: 50,
      canDeleteWithCash: true,
    });
    expect(ws.bonuses[0]?.treatments.map((t) => t.unpaid)).toEqual([false, true]);
    expect(ws.orders[0]).toMatchObject({
      id: "order-1",
      amountEur: 145,
      hasUnusedItems: true,
    });
    expect(ws.bookings).toHaveLength(3);
    expect(ws.bookings.some((b) => b.isFuture && b.summary === "Cita futura")).toBe(true);
    expect(ws.bookings.some((b) => !b.isFuture && b.summary === "Visita pasada")).toBe(true);

    // Complete payment on treatment bonus
    await expect(
      caller.clients.completeBonusPayment({
        bonusId: "bonus-trt-1",
        amount: 50,
        type: "efectivo",
      }),
    ).resolves.toEqual({ ok: true });

    // Use a session, reject wrong reactivation code, reactivate with "carmen"
    await expect(
      caller.clients.useBonusSession({ bonusId: "bonus-trt-1", treatmentId: "TRT-101" }),
    ).resolves.toEqual({ ok: true });
    await expect(
      caller.clients.reactivateBonusSession({
        bonusId: "bonus-trt-1",
        treatmentId: "TRT-101",
        code: "wrong",
      }),
    ).rejects.toThrow("Código de reactivación incorrecto");
    await expect(
      caller.clients.reactivateBonusSession({
        bonusId: "bonus-trt-1",
        treatmentId: "TRT-101",
        code: "carmen",
      }),
    ).resolves.toEqual({ ok: true });

    // Delete same-day unused bonus with linked cash
    await expect(caller.clients.deleteBonusWithCash({ bonusId: "bonus-trt-1" })).resolves.toEqual({
      ok: true,
    });

    // Use credit bonus
    await expect(
      caller.clients.useBonusCredit({
        bonusId: "bonus-credit-1",
        amount: 20,
        note: "Manicura",
      }),
    ).resolves.toEqual({ ok: true });

    // Convert online treatments (>1) to bonus, mark product sent, gift bonusCard to cli-1
    await expect(
      caller.clients.convertOrderTreatmentBonus({
        orderId: "order-1",
        treatmentId: "TRT-101",
      }),
    ).resolves.toEqual({ ok: true });
    await expect(
      caller.clients.markOrderProductSent({ orderId: "order-1", cartIndex: 2 }),
    ).resolves.toEqual({ ok: true });
    await expect(
      caller.clients.giftOrderItemToClient({
        orderId: "order-1",
        cartIndex: 3,
        targetClientId: "cli-1",
      }),
    ).resolves.toEqual({ recipientClientId: "cli-1" });

    const updatedCli1Ws = await caller.clients.workspace({ id: "cli-1" });
    expect(updatedCli1Ws.bonuses.some((b) => b.title.startsWith("REGALO DESDE Lucía"))).toBe(true);

    // Finder catalog + cart purchase + sell bonus
    const catalog = await caller.clients.catalog();
    expect(catalog.items.map((item) => item.type)).toEqual([
      "promotions",
      "bonusCards",
      "bonusCards",
      "treatments",
      "products",
    ]);
    expect(catalog.items[0]).toMatchObject({
      type: "promotions",
      label: "Promo Lpg x2",
      price: 90,
      cart: ["TRT-101", "TRT-101"],
    });
    expect(catalog.items[2]).toMatchObject({
      type: "bonusCards",
      label: "Tarjeta Regalo",
      credit: 50,
    });
    expect(catalog.items[3]).toMatchObject({
      type: "treatments",
      label: "Corporales: Lpg Corporal",
      price: 50,
      canBookOnline: true,
    });
    expect(catalog.items[4]).toMatchObject({
      type: "products",
      label: "Crema Hidratante",
      price: 25,
      available: true,
      quantity: "3 uds",
    });

    await expect(
      caller.clients.purchaseCart({
        clientId: "cli-2",
        cart: ["TRT-101", "PRD-1"],
        description: "COMPRA MANUAL: Lpg Corporal + Crema Hidratante",
        amount: 75,
        type: "tarjeta",
        centerId: "salitre",
      }),
    ).resolves.toEqual({ ok: true });

    await expect(
      caller.clients.sellBonus({
        clientId: "cli-2",
        title: "Tarjeta Regalo 50",
        cashDescription: "TARJETA REGALO: Tarjeta Regalo 50",
        amount: 50,
        price: 50,
        credit: 50,
        type: "efectivo",
        cart: [],
        treatments: [],
        centerId: "salitre",
      }),
    ).resolves.toEqual({ ok: true });

    const finalCli2Ws = await caller.clients.workspace({ id: "cli-2" });
    expect(
      finalCli2Ws.cash.some(
        (c) =>
          c.description === "COMPRA MANUAL: Lpg Corporal + Crema Hidratante (75.00 Euro)" &&
          c.amount === 75,
      ),
    ).toBe(true);
    expect(
      finalCli2Ws.cash.some(
        (c) => c.description === "TARJETA REGALO: Tarjeta Regalo 50" && c.amount === 50,
      ),
    ).toBe(true);
    expect(
      finalCli2Ws.bonuses.some((b) => b.title === "Tarjeta Regalo 50" && b.credit === 50),
    ).toBe(true);
  });

  it("supports full Citas calendar day, create/email/conflict, update, delete, and schedule exceptions", async () => {
    const calendarDocs: Array<Record<string, unknown>> = [
      {
        _id: "cal-citas-1",
        from: Date.UTC(2026, 0, 1),
        to: Date.UTC(2027, 0, 1),
        weeks: [
          {
            created: Date.UTC(2026, 0, 1),
            days: [0, 1, 2, 3, 4, 5, 6].map(() => [
              { centerIndex: 0, workerIndex: 0, from: 9.5, to: 20, created: 1 },
              { centerIndex: 1, workerIndex: 1, from: 9.5, to: 20, created: 1 },
            ]),
          },
        ],
        exceptions: [],
      },
    ];
    const bookingDocs: Array<Record<string, unknown>> = [];
    const bookingLogs: Array<Record<string, unknown>> = [];
    const desktopSessions: Array<Record<string, unknown>> = [];
    const sentEmails: SendEmailPayload[] = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      async sendEmail(payload) {
        sentEmails.push(payload);
      },
    };

    const db = {
      collection(name: string) {
        if (name === "desktop_sessions") {
          return {
            findOne: async (q: { sid: string }) =>
              desktopSessions.find((s) => s.sid === q.sid) ?? null,
          };
        }
        if (name === "centers") {
          const rows = [
            {
              _id: "c0",
              id: "salitre",
              index: 0,
              label: "Salitre",
              color: "#cdfaff",
              address: "C. Salitre, 11",
              phone: "951131460",
              mobile: "633909103",
              closed: false,
              physical: true,
              billRef: "14",
              bbvaRef: "14",
              rooms: ["Cabina 1"],
              google: { latitude: "36.7", longitude: "-4.4", placeId: "p0", embedSrc: "e0" },
            },
            {
              _id: "c1",
              id: "buenaventura",
              index: 1,
              label: "Buenaventura",
              color: "#ffe1f0",
              address: "C. Buenaventura, 5",
              phone: "951000001",
              mobile: "633000001",
              closed: false,
              physical: true,
              billRef: "15",
              bbvaRef: null,
              rooms: ["Cabina 2"],
              google: { latitude: "36.7", longitude: "-4.4", placeId: "p1", embedSrc: "e1" },
            },
          ];
          return {
            find: () => ({
              sort: () => ({ toArray: async () => rows }),
              toArray: async () => rows,
            }),
          };
        }
        if (name === "workers") {
          const rows = [
            {
              _id: "641f447ae6e56816dae57001",
              id: "w-1",
              index: 0,
              label: "Elena",
              fullName: "Elena Ruiz",
              email: "elena@inandoutbelleza.es",
              photo: "",
              breakTimeDuration: 0.5,
              isWaitingList: false,
              treatments: [{ id: "TRT-101", duration: 60 }],
            },
            {
              _id: "641f447ae6e56816dae57002",
              id: "w-2",
              index: 1,
              label: "Sofia",
              fullName: "Sofia Perez",
              email: "sofia@inandoutbelleza.es",
              photo: "",
              breakTimeDuration: 0.5,
              isWaitingList: false,
              treatments: [{ id: "TRT-101", duration: 60 }],
            },
          ];
          return {
            find: () => ({
              sort: () => ({ toArray: async () => rows }),
              toArray: async () => rows,
            }),
          };
        }
        if (name === "processes") {
          return {
            find: () => ({
              toArray: async () => [
                {
                  _id: "p3",
                  processId: 3,
                  summary: "LPG",
                  duration: 1,
                  treatments: ["TRT-101"],
                },
                {
                  _id: "p98",
                  processId: 98,
                  summary: "Otros",
                  duration: 0.5,
                  treatments: [],
                },
              ],
            }),
          };
        }
        if (name === "treatments") {
          return {
            find: () => ({
              toArray: async () => [
                {
                  _id: "t1",
                  id: "TRT-101",
                  title: "Lpg Corporal",
                  type: "Corporales",
                  price: 50,
                  averageDuration: 60,
                  needRoom: false,
                  equipments: [],
                },
              ],
            }),
          };
        }
        if (
          name === "equipments" ||
          name === "promotions" ||
          name === "bonusCards" ||
          name === "closures"
        ) {
          return { find: () => ({ toArray: async () => [] }) };
        }
        if (name === "calendars") {
          return {
            find: () => ({ sort: () => ({ toArray: async () => calendarDocs }) }),
            findOne: async (filter: { _id?: unknown }) =>
              calendarDocs.find((c) => String(c._id) === String(filter._id)) ?? null,
            updateOne: async (
              filter: { _id?: unknown },
              update: { $set?: Record<string, unknown> },
            ) => {
              const idx = calendarDocs.findIndex((c) => String(c._id) === String(filter._id));
              if (idx !== -1) {
                calendarDocs[idx] = { ...calendarDocs[idx]!, ...(update.$set ?? {}) };
              }
              return { matchedCount: idx === -1 ? 0 : 1, modifiedCount: 1 };
            },
          };
        }
        if (name === "users") {
          const clientDocs = [
            {
              _id: "cli-2",
              name: "Lucía",
              surname: "Gómez",
              tel: "600111222",
              email: "lucia@example.com",
            },
          ];
          return {
            find: () => ({ toArray: async () => clientDocs }),
          };
        }
        if (name === "bookings") {
          const matchId = (doc: Record<string, unknown>, filter: Record<string, unknown>) => {
            if (Array.isArray(filter.$or)) {
              return filter.$or.some(
                (clause) => String(doc._id) === String((clause as { _id?: unknown })._id),
              );
            }
            return String(doc._id) === String(filter._id);
          };
          return {
            findOne: async (filter: Record<string, unknown>) =>
              bookingDocs.find((b) => matchId(b, filter)) ?? null,
            find: (filter: Record<string, unknown> = {}) => {
              const matched = bookingDocs.filter((b) => {
                if (typeof filter.workerId === "string" && b.workerId !== filter.workerId) {
                  return false;
                }
                const s = filter.start as { $lt?: number } | undefined;
                if (s?.$lt !== undefined && !(Number(b.start) < s.$lt)) return false;
                const e = filter.end as { $gt?: number } | undefined;
                if (e?.$gt !== undefined && !(Number(b.end) > e.$gt)) return false;
                return true;
              });
              return { toArray: async () => matched };
            },
            insertOne: async (doc: Record<string, unknown>) => {
              bookingDocs.push({ ...doc, _id: String(doc._id) });
              return { insertedId: doc._id };
            },
            updateOne: async (
              filter: Record<string, unknown>,
              update: { $set?: Record<string, unknown> },
            ) => {
              const idx = bookingDocs.findIndex((b) => matchId(b, filter));
              if (idx !== -1) {
                bookingDocs[idx] = { ...bookingDocs[idx]!, ...(update.$set ?? {}) };
              }
              return { matchedCount: idx === -1 ? 0 : 1, modifiedCount: 1 };
            },
            deleteOne: async (filter: Record<string, unknown>) => {
              const idx = bookingDocs.findIndex((b) => matchId(b, filter));
              if (idx !== -1) bookingDocs.splice(idx, 1);
              return { deletedCount: idx === -1 ? 0 : 1 };
            },
          };
        }
        if (name === "bookings-logs") {
          const inRange = (value: unknown, range: { $gte: number; $lte: number }) =>
            typeof value === "number" && value >= range.$gte && value <= range.$lte;
          return {
            insertOne: async (doc: Record<string, unknown>) => {
              bookingLogs.push(doc);
              return { insertedId: "log-1" };
            },
            aggregate: (pipeline: Array<Record<string, unknown>>) => {
              const match = pipeline[0]?.$match as {
                $or: [
                  { "event.start": { $gte: number; $lte: number } },
                  { previousStart: { $gte: number; $lte: number } },
                ];
              };
              const [byStart, byPrevious] = match.$or;
              const matched = bookingLogs.filter(
                (log) =>
                  inRange((log.event as { start?: unknown }).start, byStart["event.start"]) ||
                  inRange(log.previousStart, byPrevious.previousStart),
              );
              const rows =
                matched.length === 0
                  ? []
                  : [
                      {
                        _id: null,
                        latest: Math.max(...matched.map((l) => Number(l.timestamp))),
                        count: matched.length,
                      },
                    ];
              return { toArray: async () => rows };
            },
          };
        }
        if (name === "cash" || name === "bonus") {
          return {
            find: () => ({ toArray: async () => [] }),
          };
        }
        throw new Error(`Unexpected collection ${name}`);
      },
    } as unknown as Db;

    const tokenService = createDesktopSessionTokenService("citas-test-secret");
    const maxiSigned = tokenService.signSession({ userId: "maxi", adminLevel: 2 });
    const workerSigned = tokenService.signSession({
      userId: "641f447ae6e56816dae57001",
      adminLevel: 1,
    });
    for (const s of [maxiSigned, workerSigned]) {
      desktopSessions.push({
        sid: s.payload.sid,
        userId: s.payload.userId,
        kind: s.payload.kind,
        subject: s.payload.subject,
        adminLevel: s.payload.adminLevel,
        createdAtMs: s.payload.iat,
        expiresAtMs: s.payload.exp,
        revokedAtMs: null,
      });
    }

    const adminCaller = createDesktopCaller(db, {
      desktopSession: maxiSigned.payload,
      desktopSessionTokens: tokenService,
      mailer,
    });
    const workerCaller = createDesktopCaller(db, {
      desktopSession: workerSigned.payload,
      desktopSessionTokens: tokenService,
      mailer,
    });

    const dateStr = "2026-12-08";
    const start10 = madridLocalToUtcMs(dateStr, 10);
    const end11 = madridLocalToUtcMs(dateStr, 11);

    // Empty day has a stable zero revision
    await expect(adminCaller.bookings.dayRevision({ date: dateStr })).resolves.toEqual({
      date: dateStr,
      revision: "0-0",
    });

    // Create booking with confirmation email
    const created = await adminCaller.bookings.create({
      workerId: "w-1",
      start: start10,
      end: end11,
      summary: "Lpg sesión",
      label: "Traer ropa cómoda",
      processId: 98,
      clientId: "cli-2",
      email: "lucia@example.com",
      treatments: ["TRT-101"],
      blockedWith: "w-1",
      sendConfirmationEmail: true,
      skipCheckAvailability: false,
    });
    expect(created).toMatchObject({
      workerId: "w-1",
      resolvedProcessId: 3,
      clientName: "Lucía",
      blockedWith: "w-1",
    });
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.to).toBe("lucia@example.com");

    // Overlapping create fails with CONFLICT
    await expect(
      adminCaller.bookings.create({
        workerId: "w-1",
        start: madridLocalToUtcMs(dateStr, 10.5),
        end: madridLocalToUtcMs(dateStr, 11.5),
        summary: "Solapada",
        label: "",
        processId: 98,
        clientId: "",
        email: "",
        treatments: [],
        blockedWith: "",
        sendConfirmationEmail: false,
        skipCheckAvailability: false,
      }),
    ).rejects.toThrow("Parece que ya hay una cita en esas horas");

    // Note (processId 96) with skipCheckAvailability succeeds outside shift hours
    const note = await adminCaller.bookings.create({
      workerId: "w-1",
      start: madridLocalToUtcMs(dateStr, 20.5),
      end: madridLocalToUtcMs(dateStr, 21.5),
      summary: "Llamar a proveedora",
      label: "",
      processId: 96,
      clientId: "",
      email: "",
      treatments: [],
      blockedWith: "",
      sendConfirmationEmail: false,
      skipCheckAvailability: true,
    });
    expect(note.processId).toBe(96);

    // Day query returns bookings & metadata for center/admin; workers are blocked from /trpc-desktop
    const adminDay = await adminCaller.bookings.day({ date: dateStr });
    expect(adminDay.bookings).toHaveLength(2);
    expect(adminDay.calendarId).toBe("cal-citas-1");

    await expect(workerCaller.bookings.day({ date: dateStr })).rejects.toThrow(
      "Insufficient desktop permissions",
    );
    await expect(workerCaller.clients.list()).rejects.toThrow("Insufficient desktop permissions");

    // Fetch single booking by id
    const loaded = await adminCaller.bookings.byId({ id: created.id });
    expect(loaded.id).toBe(created.id);

    // Move booking to w-2 at 12:00..13:00
    const updated = await adminCaller.bookings.update({
      id: created.id,
      workerId: "w-2",
      start: madridLocalToUtcMs(dateStr, 12),
      end: madridLocalToUtcMs(dateStr, 13),
      summary: "Movida",
      label: "",
      processId: 3,
      clientId: "cli-2",
      email: "lucia@example.com",
      treatments: ["TRT-101"],
      blockedWith: "",
      skipCheckAvailability: false,
    });
    expect(updated.workerId).toBe("w-2");
    expect(bookingLogs[2]?.previousStart).toBe(start10);

    // Every logged change for the day bumps the revision; workers are blocked from desktop polling
    const revAfterUpdate = await adminCaller.bookings.dayRevision({ date: dateStr });
    expect(revAfterUpdate.revision).toMatch(/^\d+-3$/);
    await expect(workerCaller.bookings.dayRevision({ date: dateStr })).rejects.toThrow(
      "Insufficient desktop permissions",
    );
    await expect(adminCaller.bookings.dayRevision({ date: "2026-12-09" })).resolves.toEqual({
      date: "2026-12-09",
      revision: "0-0",
    });

    // Moving a booking to another day changes the revision of both days
    const moved = await adminCaller.bookings.update({
      id: note.id,
      workerId: "w-1",
      start: madridLocalToUtcMs("2026-12-09", 20.5),
      end: madridLocalToUtcMs("2026-12-09", 21.5),
      summary: "Llamar a proveedora",
      label: "",
      processId: 96,
      clientId: "",
      email: "",
      treatments: [],
      blockedWith: "",
      skipCheckAvailability: true,
    });
    expect(moved.start).toBe(madridLocalToUtcMs("2026-12-09", 20.5));
    expect((await adminCaller.bookings.dayRevision({ date: dateStr })).revision).toMatch(/-4$/);
    expect((await adminCaller.bookings.dayRevision({ date: "2026-12-09" })).revision).toMatch(
      /-1$/,
    );

    // Upsert schedule exception for w-1
    await expect(
      adminCaller.bookings.upsertException({
        calendarId: "cal-citas-1",
        date: dateStr,
        workerIndex: 0,
        centerIndex: 1,
        from: 10,
        to: 18,
      }),
    ).resolves.toEqual({ ok: true });

    const dayAfterExc = await adminCaller.bookings.day({ date: dateStr });
    expect(dayAfterExc.dayShifts.find((s) => s.workerIndex === 0)).toMatchObject({
      centerIndex: 1,
      from: 10,
      to: 18,
      hasException: true,
    });

    // Worker cannot mutate or read byId
    await expect(workerCaller.bookings.byId({ id: created.id })).rejects.toThrow(
      "Insufficient desktop permissions",
    );
    await expect(
      workerCaller.bookings.delete({ id: created.id, motivation: "Test" }),
    ).rejects.toThrow("Insufficient desktop permissions");

    // Delete booking with motivation logs to bookings-logs
    await expect(
      adminCaller.bookings.delete({ id: created.id, motivation: "Carmen - cancelada por cliente" }),
    ).resolves.toEqual({ deleted: true, id: created.id });

    expect(bookingLogs.map((l) => l.action)).toEqual([
      "insert",
      "insert",
      "update",
      "update",
      "delete",
    ]);
    expect(bookingLogs[4]?.motivation).toBe("Carmen - cancelada por cliente");
  });

  it("groups client bill days, assigns sequential billNumber, sends dayBill email, and enforces PDF route access control", async () => {
    const authSecret = "test-bills-secret";
    const sessionTokens = createDesktopSessionTokenService(authSecret);
    const adminSigned = sessionTokens.signSession({
      sid: "sess-admin-bills",
      userId: "maxi",
      adminLevel: 2,
    });
    const workerSigned = sessionTokens.signSession({
      sid: "sess-worker-bills",
      userId: "w-1",
      adminLevel: 1,
    });
    const activeSessions = new Map<string, Record<string, unknown>>([
      [
        adminSigned.payload.sid,
        {
          sid: adminSigned.payload.sid,
          userId: adminSigned.payload.userId,
          kind: adminSigned.payload.kind,
          subject: adminSigned.payload.subject,
          adminLevel: adminSigned.payload.adminLevel,
          createdAtMs: adminSigned.payload.iat,
          expiresAtMs: adminSigned.payload.exp,
          revokedAtMs: null,
        },
      ],
      [
        workerSigned.payload.sid,
        {
          sid: workerSigned.payload.sid,
          userId: workerSigned.payload.userId,
          kind: workerSigned.payload.kind,
          subject: workerSigned.payload.subject,
          adminLevel: workerSigned.payload.adminLevel,
          createdAtMs: workerSigned.payload.iat,
          expiresAtMs: workerSigned.payload.exp,
          revokedAtMs: null,
        },
      ],
    ]);

    const centers = [
      {
        _id: "c-1",
        id: "salitre",
        index: 0,
        label: "Salitre",
        color: "#56ab29",
        address: "C/ Salitre 11",
        phone: "951 131 460",
        mobile: "600 000 001",
        closed: false,
        physical: true,
        billRef: "14",
        bbvaRef: null,
        rooms: ["1"],
        google: { latitude: "0", longitude: "0", placeId: "", embedSrc: "" },
      },
    ];

    const workers = [
      {
        _id: "w-doc-1",
        id: "w-1",
        index: 0,
        label: "Ana",
        fullName: "Ana López",
        email: "ana@example.com",
        photo: "",
        breakTimeDuration: 15,
        isWaitingList: false,
        treatments: [],
      },
    ];

    const users = [
      {
        _id: "cli-bills-1",
        name: "Lucía",
        surname: "Gómez",
        tel: "600111222",
        email: "lucia@example.com",
      },
      {
        _id: "cli-no-email",
        name: "Marta",
        surname: "Sin Email",
        tel: "600222333",
        email: "",
      },
    ];

    const day1 = "2026-12-10";
    const day2 = "2026-12-11";
    const cashDocs: Array<Record<string, unknown>> = [
      {
        _id: "cash-existing-other",
        amount: 40,
        clientId: "other-cli",
        date: madridLocalToUtcMs("2026-12-01", 10),
        description: "Factura previa",
        type: "tarjeta",
        user: "salitre",
        billNumber: "14000010",
        cart: [],
      },
      {
        _id: "cash-b-1",
        amount: 60.5,
        clientId: "cli-bills-1",
        date: madridLocalToUtcMs(day1, 11),
        description: "Higiene Facial",
        type: "tarjeta",
        user: "salitre",
        cart: ["TRT-101"],
      },
      {
        _id: "cash-b-2",
        amount: 60.5,
        clientId: "cli-bills-1",
        date: madridLocalToUtcMs(day1, 16),
        description: "Crema Facial",
        type: "efectivo",
        user: "salitre",
        cart: ["PRD-1"],
      },
      {
        _id: "cash-b-3",
        amount: 50,
        clientId: "cli-no-email",
        date: madridLocalToUtcMs(day2, 12),
        description: "Manicura",
        type: "efectivo",
        user: "salitre",
        billNumber: "14000011",
        billInfo: {
          name: "Marta",
          nif: "87654321B",
          address: "Calle Sol 2",
          city: "Málaga",
          cap: "29001",
        },
        cart: [],
      },
    ];

    const ordersDocs: Array<Record<string, unknown>> = [{ _id: "ord-1", billNumber: "14000012" }];
    const communications: Array<Record<string, unknown>> = [];
    const sentEmails: SendEmailPayload[] = [];

    const mailer: AuthMailer = {
      isConfigured: true,
      async sendEmail(payload) {
        sentEmails.push(payload);
      },
    };

    const matchesCashFilter = (doc: Record<string, unknown>, filter: Record<string, unknown>) => {
      for (const [key, cond] of Object.entries(filter)) {
        if (key === "$or" && Array.isArray(cond)) {
          if (!cond.some((sub) => matchesCashFilter(doc, sub as Record<string, unknown>))) {
            return false;
          }
          continue;
        }
        const val = doc[key];
        if (cond instanceof RegExp) {
          if (typeof val !== "string" || !cond.test(val)) return false;
          continue;
        }
        if (cond && typeof cond === "object" && !Array.isArray(cond)) {
          const ops = cond as Record<string, unknown>;
          if ("$ne" in ops && val === ops.$ne) return false;
          if ("$gte" in ops && !(typeof val === "number" && val >= (ops.$gte as number)))
            return false;
          if ("$lte" in ops && !(typeof val === "number" && val <= (ops.$lte as number)))
            return false;
          if ("$lt" in ops && !(typeof val === "number" && val < (ops.$lt as number))) return false;
          if ("$in" in ops && Array.isArray(ops.$in) && !ops.$in.includes(val)) return false;
          continue;
        }
        if (val !== cond) return false;
      }
      return true;
    };

    const fakeDb = {
      collection(name: string) {
        if (name === "desktop_sessions") {
          return {
            findOne: async (filter: { sid?: string }) =>
              filter.sid ? (activeSessions.get(filter.sid) ?? null) : null,
          };
        }
        if (name === "centers") {
          return {
            find: () => ({
              sort: () => ({ toArray: async () => centers }),
              toArray: async () => centers,
            }),
            findOne: async (filter: { id?: string }) =>
              centers.find((c) => c.id === filter.id) ?? null,
          };
        }
        if (name === "workers") {
          return {
            find: () => ({
              sort: () => ({ toArray: async () => workers }),
              toArray: async () => workers,
            }),
          };
        }
        if (name === "users") {
          return {
            findOne: async (filter: { _id?: unknown; $or?: Array<{ _id?: unknown }> }) => {
              const ids = filter.$or
                ? filter.$or.map((e) => String(e._id))
                : filter._id
                  ? [String(filter._id)]
                  : [];
              return users.find((u) => ids.includes(u._id)) ?? null;
            },
          };
        }
        if (name === "cash") {
          return {
            find: (filter: Record<string, unknown> = {}) => {
              const matched = cashDocs.filter((d) => matchesCashFilter(d, filter));
              return {
                sort: (sortSpec: { date?: number }) => ({
                  toArray: async () =>
                    [...matched].sort((a, b) =>
                      sortSpec.date === -1
                        ? Number(b.date) - Number(a.date)
                        : Number(a.date) - Number(b.date),
                    ),
                }),
                toArray: async () => matched,
              };
            },
            updateMany: async (
              filter: Record<string, unknown>,
              update: { $set?: Record<string, unknown> },
            ) => {
              let modifiedCount = 0;
              for (let i = 0; i < cashDocs.length; i += 1) {
                if (matchesCashFilter(cashDocs[i]!, filter)) {
                  cashDocs[i] = { ...cashDocs[i]!, ...(update.$set ?? {}) };
                  modifiedCount += 1;
                }
              }
              return { matchedCount: modifiedCount, modifiedCount };
            },
          };
        }
        if (name === "orders") {
          return {
            find: (filter: Record<string, unknown> = {}) => ({
              toArray: async () => ordersDocs.filter((d) => matchesCashFilter(d, filter)),
            }),
          };
        }
        if (name === "communications") {
          return {
            insertOne: async (doc: Record<string, unknown>) => {
              communications.push(doc);
              return { insertedId: doc._id };
            },
          };
        }
        return {
          find: () => ({ toArray: async () => [] }),
          findOne: async () => null,
        };
      },
    } as unknown as Db;

    const adminCaller = createDesktopCaller(fakeDb, {
      authSecret,
      mailer,
      webmasterEmail: "admin@example.com",
      desktopSession: adminSigned.payload,
    });
    const workerCaller = createDesktopCaller(fakeDb, {
      authSecret,
      mailer,
      webmasterEmail: "admin@example.com",
      desktopSession: workerSigned.payload,
    });

    // Workers cannot access billing procedures
    await expect(workerCaller.clients.billDays({ clientId: "cli-bills-1" })).rejects.toThrow(
      "Insufficient desktop permissions",
    );

    // 1. List billable days
    const daysRes = await adminCaller.clients.billDays({ clientId: "cli-bills-1" });
    expect(daysRes.days).toHaveLength(1);
    expect(daysRes.days[0]).toMatchObject({
      dateStr: day1,
      totalAmountEur: 121,
      entriesCount: 2,
      billNumber: null,
      previewPath: null,
    });

    // 2. Save bill info -> computes next sequential billNumber across cash + orders ("14000013")
    const saved = await adminCaller.clients.saveBillInfo({
      clientId: "cli-bills-1",
      dateStr: day1,
      billInfo: {
        name: "Lucía Gómez",
        nif: "12345678A",
        address: "Calle Larios 10",
        city: "Málaga",
        cap: "29005",
      },
    });
    expect(saved.day.billNumber).toBe("14000013");
    expect(saved.previewPath).toContain(`/api/pdf/bill/cli-bills-1/${day1}?token=`);
    expect(cashDocs.find((d) => d._id === "cash-b-1")?.billNumber).toBe("14000013");
    expect(cashDocs.find((d) => d._id === "cash-b-2")?.billNumber).toBe("14000013");

    // Updating bill info preserves existing billNumber
    const updated = await adminCaller.clients.saveBillInfo({
      clientId: "cli-bills-1",
      dateStr: day1,
      billInfo: {
        name: "Lucía Gómez S.L.",
        nif: "B12345678",
        address: "Calle Larios 12",
        city: "Málaga",
        cap: "29005",
      },
    });
    expect(updated.day.billNumber).toBe("14000013");

    // 3. Send bill email -> sends email and records communications doc
    const emailRes = await adminCaller.clients.sendBillEmail({
      clientId: "cli-bills-1",
      dateStr: day1,
    });
    expect(emailRes).toMatchObject({
      sent: true,
      email: "lucia@example.com",
      billNumber: "14000013",
    });
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.to).toBe("lucia@example.com");
    expect(sentEmails[0]?.text).toContain(emailRes.pdfUrl);
    expect(sentEmails[0]?.html).toContain(emailRes.pdfUrl.replace(/&/g, "&amp;"));
    expect(communications).toHaveLength(1);
    expect(communications[0]).toMatchObject({
      type: "email",
      action: "dayBill",
      clientId: "cli-bills-1",
      sent: true,
    });

    // Rejects client without email
    await expect(
      adminCaller.clients.sendBillEmail({ clientId: "cli-no-email", dateStr: day2 }),
    ).rejects.toThrow("correo electrónico");

    // 4. Signed & authenticated HTTP PDF routes
    const app = createApp({
      db: fakeDb,
      authSecret,
      webmasterEmail: "admin@example.com",
      desktopSessionTokens: sessionTokens,
    });

    // Missing auth -> 401
    const unauthRes = await app.request(`/api/pdf/bill/cli-bills-1/${day1}`);
    expect(unauthRes.status).toBe(401);

    // Invalid signed token -> 403
    const badTokenRes = await app.request(
      `/api/pdf/bill/cli-bills-1/${day1}?token=${"a".repeat(32)}`,
    );
    expect(badTokenRes.status).toBe(403);

    // Valid signed token -> 200 PDF
    const signedRes = await app.request(saved.previewPath);
    expect(signedRes.status).toBe(200);
    expect(signedRes.headers.get("content-type")).toBe("application/pdf");
    const pdfBytes = Buffer.from(await signedRes.arrayBuffer());
    expect(pdfBytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    // Worker bearer token -> 403
    const workerPdfRes = await app.request(`/api/bills/cash/cli-bills-1/${day1}`, {
      headers: { Authorization: `Bearer ${workerSigned.token}` },
    });
    expect(workerPdfRes.status).toBe(403);

    // Admin bearer token -> 200 PDF
    const adminPdfRes = await app.request(`/api/bills/cash/cli-bills-1/${day1}?download=1`, {
      headers: { Authorization: `Bearer ${adminSigned.token}` },
    });
    expect(adminPdfRes.status).toBe(200);
    expect(adminPdfRes.headers.get("content-disposition")).toContain(
      'attachment; filename="factura-14000013.pdf"',
    );
  });

  it("lists, previews (draft & history), and sends client communications while enforcing email and worker guards", async () => {
    const authSecret = "test-comms-secret";
    const sessionTokens = createDesktopSessionTokenService(authSecret);
    const adminSigned = sessionTokens.signSession({
      sid: "sess-admin-comms",
      userId: "maxi",
      adminLevel: 2,
    });
    const workerSigned = sessionTokens.signSession({
      sid: "sess-worker-comms",
      userId: "w-1",
      adminLevel: 1,
    });

    const activeSessions = new Map<string, Record<string, unknown>>([
      [
        adminSigned.payload.sid,
        {
          sid: adminSigned.payload.sid,
          userId: adminSigned.payload.userId,
          kind: adminSigned.payload.kind,
          subject: adminSigned.payload.subject,
          adminLevel: adminSigned.payload.adminLevel,
          createdAtMs: adminSigned.payload.iat,
          expiresAtMs: adminSigned.payload.exp,
          revokedAtMs: null,
        },
      ],
      [
        workerSigned.payload.sid,
        {
          sid: workerSigned.payload.sid,
          userId: workerSigned.payload.userId,
          kind: workerSigned.payload.kind,
          subject: workerSigned.payload.subject,
          adminLevel: workerSigned.payload.adminLevel,
          createdAtMs: workerSigned.payload.iat,
          expiresAtMs: workerSigned.payload.exp,
          revokedAtMs: null,
        },
      ],
    ]);

    const centers = [
      {
        _id: "c-1",
        id: "salitre",
        index: 0,
        label: "Salitre",
        color: "#56ab29",
        address: "C/ Salitre 11",
        phone: "951 131 460",
        mobile: "600 000 001",
        closed: false,
        physical: true,
        billRef: "14",
        bbvaRef: null,
        rooms: ["1"],
        google: { latitude: "0", longitude: "0", placeId: "ChIJ-SALITRE", embedSrc: "" },
      },
    ];

    const workers = [
      {
        _id: "w-doc-1",
        id: "w-1",
        index: 0,
        label: "Ana",
        fullName: "Ana López",
        email: "ana@example.com",
        photo: "",
        breakTimeDuration: 15,
        isWaitingList: false,
        treatments: [],
      },
    ];

    const users = [
      {
        _id: "cli-comms-1",
        name: "Lucía",
        surname: "Gómez",
        tel: "600111222",
        email: "lucia@example.com",
      },
      {
        _id: "cli-comms-no-email",
        name: "Marta",
        surname: "Sin Email",
        tel: "600222333",
        email: "",
      },
    ];

    const communications: Array<Record<string, unknown>> = [
      {
        _id: "comm-old-1",
        type: "email",
        action: "dayBill",
        clientId: "cli-comms-1",
        date: Date.UTC(2026, 11, 9, 10, 0),
        sent: true,
        data: {
          email: "lucia@example.com",
          name: "Lucía",
          billNumber: "14000010",
          dateStr: "2026-12-09",
          url: "https://api.inandoutbelleza.es/api/pdf/bill/cli-comms-1/2026-12-09?token=abc",
        },
      },
    ];

    const sentEmails: SendEmailPayload[] = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      async sendEmail(payload) {
        sentEmails.push(payload);
      },
    };

    const matchesDoc = (doc: Record<string, unknown>, filter: Record<string, unknown>): boolean => {
      for (const [key, cond] of Object.entries(filter)) {
        if (key === "$and" && Array.isArray(cond)) {
          if (!cond.every((sub) => matchesDoc(doc, sub as Record<string, unknown>))) return false;
          continue;
        }
        if (key === "$or" && Array.isArray(cond)) {
          if (!cond.some((sub) => matchesDoc(doc, sub as Record<string, unknown>))) return false;
          continue;
        }
        const val = doc[key];
        if (String(val) !== String(cond)) return false;
      }
      return true;
    };

    const fakeDb = {
      collection(name: string) {
        if (name === "desktop_sessions") {
          return {
            findOne: async (filter: { sid?: string }) =>
              filter.sid ? (activeSessions.get(filter.sid) ?? null) : null,
          };
        }
        if (name === "centers") {
          return {
            find: () => ({
              sort: () => ({ toArray: async () => centers }),
              toArray: async () => centers,
            }),
          };
        }
        if (name === "workers") {
          return {
            find: () => ({
              sort: () => ({ toArray: async () => workers }),
              toArray: async () => workers,
            }),
          };
        }
        if (name === "users") {
          return {
            findOne: async (filter: { _id?: unknown; $or?: Array<{ _id?: unknown }> }) => {
              const ids = filter.$or
                ? filter.$or.map((e) => String(e._id))
                : filter._id
                  ? [String(filter._id)]
                  : [];
              return users.find((u) => ids.includes(u._id)) ?? null;
            },
          };
        }
        if (name === "communications") {
          return {
            find: (filter: Record<string, unknown> = {}) => {
              const matched = communications.filter((d) => matchesDoc(d, filter));
              return {
                sort: () => ({
                  toArray: async () => [...matched].sort((a, b) => Number(b.date) - Number(a.date)),
                }),
                toArray: async () => matched,
              };
            },
            findOne: async (filter: Record<string, unknown>) =>
              communications.find((d) => matchesDoc(d, filter)) ?? null,
            insertOne: async (doc: Record<string, unknown>) => {
              communications.push(doc);
              return { insertedId: doc._id };
            },
          };
        }
        return {
          find: () => ({ toArray: async () => [] }),
          findOne: async () => null,
        };
      },
    } as unknown as Db;

    const adminCaller = createDesktopCaller(fakeDb, {
      authSecret,
      mailer,
      webmasterEmail: "admin@example.com",
      desktopSession: adminSigned.payload,
    });
    const workerCaller = createDesktopCaller(fakeDb, {
      authSecret,
      mailer,
      webmasterEmail: "admin@example.com",
      desktopSession: workerSigned.payload,
    });

    // Worker cannot access communications procedures
    await expect(workerCaller.clients.communications({ clientId: "cli-comms-1" })).rejects.toThrow(
      "Insufficient desktop permissions",
    );

    // 1. List existing communications + centers
    const listRes = await adminCaller.clients.communications({ clientId: "cli-comms-1" });
    expect(listRes.centers).toHaveLength(1);
    expect(listRes.centers[0]?.id).toBe("salitre");
    expect(listRes.items).toHaveLength(1);
    expect(listRes.items[0]).toMatchObject({
      id: "comm-old-1",
      action: "dayBill",
      billNumber: "14000010",
    });

    // 2. Preview historical communication (dayBill)
    const historyPreview = await adminCaller.clients.previewCommunication({
      clientId: "cli-comms-1",
      mode: "history",
      communicationId: "comm-old-1",
    });
    expect(historyPreview.subject).toContain("14000010");
    expect(historyPreview.html).toContain("Descargar factura (PDF)");

    // 3. Preview draft (googleReview) without sending
    const draftPreview = await adminCaller.clients.previewCommunication({
      clientId: "cli-comms-1",
      mode: "draft",
      draft: { action: "googleReview", centerId: "salitre" },
    });
    expect(draftPreview.subject).toContain("Salitre");
    expect(draftPreview.html).toContain("ChIJ-SALITRE");
    expect(sentEmails).toHaveLength(0);

    // 4. Send customEmail -> sanitizes HTML, sends via mailer, persists to communications
    const sentRes = await adminCaller.clients.sendCommunication({
      clientId: "cli-comms-1",
      draft: {
        action: "customEmail",
        subject: "Aviso importante",
        html: `<p>Hola Lucía</p><script>alert(1)</script>`,
      },
    });
    expect(sentRes.sent).toBe(true);
    expect(sentRes.item).toMatchObject({
      action: "customEmail",
      email: "lucia@example.com",
      subject: "Aviso importante",
      sent: true,
    });
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.html).not.toContain("<script");
    expect(communications).toHaveLength(2);

    // 5. Reject sending to client without email
    await expect(
      adminCaller.clients.sendCommunication({
        clientId: "cli-comms-no-email",
        draft: { action: "privacyEmail" },
      }),
    ).rejects.toThrow("correo electrónico");
  });

  it("soft-deletes a client via clients.delete, frees email into _email, excludes from clients.list, and enforces center/admin role", async () => {
    const authSecret = "test-desktop-secret";
    const sessionTokens = createDesktopSessionTokenService(authSecret);

    const centerSigned = sessionTokens.signSession({
      sid: "sess-center-soft-del",
      userId: "salitre",
      adminLevel: 0,
    });
    const workerSigned = sessionTokens.signSession({
      sid: "sess-worker-soft-del",
      userId: "worker-1",
      adminLevel: 1,
    });

    const sessions = new Map<string, Record<string, unknown>>([
      [
        centerSigned.payload.sid,
        {
          sid: centerSigned.payload.sid,
          userId: centerSigned.payload.userId,
          kind: centerSigned.payload.kind,
          subject: centerSigned.payload.subject,
          adminLevel: centerSigned.payload.adminLevel,
          createdAtMs: centerSigned.payload.iat,
          expiresAtMs: centerSigned.payload.exp,
          revokedAtMs: null,
        },
      ],
      [
        workerSigned.payload.sid,
        {
          sid: workerSigned.payload.sid,
          userId: workerSigned.payload.userId,
          kind: workerSigned.payload.kind,
          subject: workerSigned.payload.subject,
          adminLevel: workerSigned.payload.adminLevel,
          createdAtMs: workerSigned.payload.iat,
          expiresAtMs: workerSigned.payload.exp,
          revokedAtMs: null,
        },
      ],
    ]);

    const users: Array<Record<string, unknown>> = [
      {
        _id: "cli-soft-1",
        name: "Ana",
        surname: "López",
        tel: "600123456",
        email: "ana@example.com",
        user: "salitre",
        active: true,
        privacy: true,
        deleted: false,
        notes: "Cliente habitual",
        notifications: { promotions: "email", bookReminder: "email" },
      },
      {
        _id: "cli-soft-2",
        name: "Bea",
        surname: "Ruiz",
        tel: "600999888",
        email: "bea@example.com",
        user: "salitre",
        active: true,
        privacy: true,
        deleted: false,
      },
    ];
    const cashDocs: Array<Record<string, unknown>> = [
      {
        _id: "cash-keep-1",
        clientId: "cli-soft-1",
        amount: 45,
        date: Date.UTC(2026, 11, 5, 11, 0),
        description: "Limpieza facial",
        type: "tarjeta",
        user: "salitre",
        cart: ["TRT-101"],
      },
    ];
    const centers: Array<Record<string, unknown>> = [
      {
        _id: "center-1",
        id: "salitre",
        index: 0,
        label: "Salitre",
        color: "#56ab29",
        address: "C/ Salitre 11",
        phone: "951 131 460",
        mobile: "600 000 001",
        closed: false,
        physical: true,
        billRef: "14",
        bbvaRef: null,
        rooms: ["1"],
        google: { latitude: "0", longitude: "0", placeId: "ChIJ-SALITRE", embedSrc: "" },
      },
    ];
    const workers: Array<Record<string, unknown>> = [
      {
        _id: "worker-doc-1",
        id: "worker-1",
        index: 0,
        label: "Elena",
        fullName: "Elena Ruiz",
        email: "elena@example.com",
        photo: "",
        breakTimeDuration: 15,
        isWaitingList: false,
        treatments: [],
      },
    ];

    const matchesDoc = (doc: Record<string, unknown>, filter: Record<string, unknown>): boolean => {
      for (const [key, val] of Object.entries(filter)) {
        if (key === "$or" && Array.isArray(val)) {
          if (!val.some((branch) => matchesDoc(doc, branch as Record<string, unknown>))) {
            return false;
          }
          continue;
        }
        if (key === "$and" && Array.isArray(val)) {
          if (!val.every((branch) => matchesDoc(doc, branch as Record<string, unknown>))) {
            return false;
          }
          continue;
        }
        if (val !== null && typeof val === "object" && "$ne" in (val as Record<string, unknown>)) {
          if (doc[key] === (val as Record<string, unknown>).$ne) return false;
          continue;
        }
        if (doc[key] !== val) return false;
      }
      return true;
    };

    const fakeDb = {
      collection: (name: string) => {
        if (name === "desktop_sessions") {
          return {
            findOne: async (filter: { sid?: string }) =>
              filter.sid ? (sessions.get(filter.sid) ?? null) : null,
          };
        }
        if (name === "centers") {
          return {
            find: () => ({
              sort: () => ({ toArray: async () => centers }),
              toArray: async () => centers,
            }),
            findOne: async (filter: Record<string, unknown>) =>
              centers.find((d) => matchesDoc(d, filter)) ?? null,
          };
        }
        if (name === "workers") {
          return {
            find: () => ({
              sort: () => ({ toArray: async () => workers }),
              toArray: async () => workers,
            }),
            findOne: async (filter: Record<string, unknown>) =>
              workers.find((d) => matchesDoc(d, filter)) ?? null,
          };
        }
        if (name === "users") {
          return {
            countDocuments: async (filter: Record<string, unknown> = {}) =>
              users.filter((d) => matchesDoc(d, filter)).length,
            find: (filter: Record<string, unknown> = {}) => {
              const matched = users.filter((d) => matchesDoc(d, filter));
              return {
                sort: () => ({
                  skip: (n: number) => ({
                    limit: (l: number) => ({
                      toArray: async () => matched.slice(n, n + l),
                    }),
                  }),
                }),
                toArray: async () => matched,
              };
            },
            findOne: async (filter: Record<string, unknown>) =>
              users.find((d) => matchesDoc(d, filter)) ?? null,
            updateOne: async (
              filter: Record<string, unknown>,
              update: { $set?: Record<string, unknown> },
            ) => {
              const found = users.find((d) => matchesDoc(d, filter));
              if (found && update.$set) {
                Object.assign(found, update.$set);
              }
              return { matchedCount: found ? 1 : 0, modifiedCount: found ? 1 : 0 };
            },
          };
        }
        if (name === "cash") {
          return {
            find: (filter: Record<string, unknown> = {}) => ({
              toArray: async () => cashDocs.filter((d) => matchesDoc(d, filter)),
            }),
          };
        }
        return {
          find: () => ({ toArray: async () => [] }),
          findOne: async () => null,
        };
      },
    } as unknown as Db;

    const centerCaller = createDesktopCaller(fakeDb, {
      authSecret,
      webmasterEmail: "admin@example.com",
      desktopSession: centerSigned.payload,
    });
    const workerCaller = createDesktopCaller(fakeDb, {
      authSecret,
      webmasterEmail: "admin@example.com",
      desktopSession: workerSigned.payload,
    });

    // Worker cannot soft-delete clients
    await expect(workerCaller.clients.delete({ id: "cli-soft-1" })).rejects.toThrow(
      "Insufficient desktop permissions",
    );

    // Missing client returns NOT_FOUND
    await expect(centerCaller.clients.delete({ id: "cli-missing" })).rejects.toThrow(
      "Cliente no encontrado",
    );

    // Soft-delete cli-soft-1
    const deleted = await centerCaller.clients.delete({ id: "cli-soft-1" });
    expect(deleted.id).toBe("cli-soft-1");
    expect(deleted.inactive).toBe(true);
    expect(deleted.email).toBe("");

    // Verify stored user fields
    expect(users[0]).toMatchObject({
      active: false,
      privacy: false,
      deleted: true,
      _email: "ana@example.com",
      email: "",
    });

    // Idempotent second call preserves _email
    const deletedAgain = await centerCaller.clients.delete({ id: "cli-soft-1" });
    expect(deletedAgain.inactive).toBe(true);
    expect(users[0]?._email).toBe("ana@example.com");
    expect(users[0]?.email).toBe("");

    // Excluded from clients.list
    const listRes = await centerCaller.clients.list({});
    expect(listRes.total).toBe(1);
    expect(listRes.items.map((c) => c.id)).toEqual(["cli-soft-2"]);

    // Historical cash record is preserved
    expect(cashDocs).toHaveLength(1);
    expect(cashDocs[0]?.clientId).toBe("cli-soft-1");
  });

  it("persists cart items and normalizes anonymous clientId on cash.create for walk-in quick sales", async () => {
    const fakeDb = createDesktopFakeDb();
    const authSecret = "test-desktop-secret";
    const sessionTokens = createDesktopSessionTokenService(authSecret);

    const centerSigned = sessionTokens.signSession({
      sid: "sess-center-quick-sale",
      userId: "salitre",
      adminLevel: 0,
    });
    await fakeDb.collection("desktop_sessions").insertOne({
      sid: centerSigned.payload.sid,
      userId: centerSigned.payload.userId,
      kind: centerSigned.payload.kind,
      subject: centerSigned.payload.subject,
      adminLevel: centerSigned.payload.adminLevel,
      createdAtMs: centerSigned.payload.iat,
      expiresAtMs: centerSigned.payload.exp,
      revokedAtMs: null,
    });

    const centerCaller = createDesktopCaller(fakeDb, {
      authSecret,
      desktopSession: centerSigned.payload,
    });

    const entryDate = Date.UTC(2026, 11, 7, 15, 0);
    const createdAnonymous = await centerCaller.cash.create({
      amount: 25,
      clientId: "",
      date: entryDate,
      description: "Crema Hidratante",
      type: "efectivo",
      user: "salitre",
      cart: ["PRD-1"],
    });

    expect(createdAnonymous).toMatchObject({
      amount: 25,
      clientId: "",
      clientName: "",
      description: "Crema Hidratante",
      type: "efectivo",
      user: "salitre",
      cart: ["PRD-1"],
    });

    const createdUnknown = await centerCaller.cash.create({
      amount: 50,
      clientId: "unknown",
      date: entryDate + 60_000,
      description: "Lpg Corporal",
      type: "tarjeta",
      user: "salitre",
      cart: ["TRT-101"],
    });

    expect(createdUnknown).toMatchObject({
      amount: 50,
      clientId: "",
      clientName: "",
      description: "Lpg Corporal",
      type: "tarjeta",
      user: "salitre",
      cart: ["TRT-101"],
    });

    const day = await centerCaller.cash.day({ date: "2026-12-07" });
    const persisted = day.entries.find((e) => e.id === createdAnonymous.id);
    expect(persisted?.cart).toEqual(["PRD-1"]);
    expect(persisted?.clientId).toBe("");
  });

  it("resolves gift URLs, order IDs, client IDs, raw gift IDs, and unknown codes via orders.resolveQr", async () => {
    const fakeDb = createDesktopFakeDb();
    const authSecret = "test-desktop-secret";
    const sessionTokens = createDesktopSessionTokenService(authSecret);

    const centerSigned = sessionTokens.signSession({
      sid: "sess-center-qr",
      userId: "salitre",
      adminLevel: 0,
    });
    await fakeDb.collection("desktop_sessions").insertOne({
      sid: centerSigned.payload.sid,
      userId: centerSigned.payload.userId,
      kind: centerSigned.payload.kind,
      subject: centerSigned.payload.subject,
      adminLevel: centerSigned.payload.adminLevel,
      createdAtMs: centerSigned.payload.iat,
      expiresAtMs: centerSigned.payload.exp,
      revokedAtMs: null,
    });

    const workerSigned = sessionTokens.signSession({
      sid: "sess-worker-qr",
      userId: "worker-1",
      adminLevel: 1,
    });
    await fakeDb.collection("desktop_sessions").insertOne({
      sid: workerSigned.payload.sid,
      userId: workerSigned.payload.userId,
      kind: workerSigned.payload.kind,
      subject: workerSigned.payload.subject,
      adminLevel: workerSigned.payload.adminLevel,
      createdAtMs: workerSigned.payload.iat,
      expiresAtMs: workerSigned.payload.exp,
      revokedAtMs: null,
    });

    const centerCaller = createDesktopCaller(fakeDb, {
      authSecret,
      desktopSession: centerSigned.payload,
    });
    const workerCaller = createDesktopCaller(fakeDb, {
      authSecret,
      desktopSession: workerSigned.payload,
    });

    // Gift URLs (Spanish, English, and center route variants)
    await expect(
      centerCaller.orders.resolveQr({
        code: "https://inandoutbelleza.es/es/mi-tarjeta-regalo/gift-abc-123?ref=pdf",
      }),
    ).resolves.toEqual({ kind: "gift", giftId: "gift-abc-123" });

    await expect(
      centerCaller.orders.resolveQr({
        code: "https://inandoutbelleza.es/en/my-gift-card/gift-en-456",
      }),
    ).resolves.toEqual({ kind: "gift", giftId: "gift-en-456" });

    await expect(
      centerCaller.orders.resolveQr({
        code: "https://inandoutbelleza.es/regalos/gift-direct-789",
      }),
    ).resolves.toEqual({ kind: "gift", giftId: "gift-direct-789" });

    // Order ID -> resolves to the order's buyer clientId
    await expect(centerCaller.orders.resolveQr({ code: "order-1" })).resolves.toEqual({
      kind: "client",
      clientId: "cli-2",
    });

    // Client ID -> resolves directly to the client
    await expect(centerCaller.orders.resolveQr({ code: "cli-1" })).resolves.toEqual({
      kind: "client",
      clientId: "cli-1",
    });

    // Unknown code -> not_found
    await expect(centerCaller.orders.resolveQr({ code: "unknown-qr-xyz" })).resolves.toEqual({
      kind: "not_found",
    });

    // Worker account is forbidden from orders.resolveQr
    await expect(workerCaller.orders.resolveQr({ code: "cli-1" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});
