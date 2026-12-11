import type { z } from "zod";
import {
  beautyPartyDocSchema,
  bonusCardDocSchema,
  newsDocSchema,
  productDocSchema,
  promotionDocSchema,
  reviewDocSchema,
  treatmentDocSchema,
} from "./catalog.js";
import {
  bbvaDocSchema,
  billDocSchema,
  bonusDocSchema,
  cashDocSchema,
  communicationDocSchema,
  legacyUserDocSchema,
  orderDocSchema,
} from "./commerce.js";
import {
  bookingDocSchema,
  bookingLogDocSchema,
  calendarDocSchema,
  closureDocSchema,
  workerHolidayDocSchema,
  worktimeDocSchema,
} from "./scheduling.js";
import {
  centerDocSchema,
  equipmentDocSchema,
  processDocSchema,
  settingsDocSchema,
  workerDocSchema,
} from "./studio.js";

/** Maps every MongoDB collection name to its canonical Zod document schema. */
export const COLLECTION_SCHEMAS = {
  centers: centerDocSchema,
  workers: workerDocSchema,
  processes: processDocSchema,
  equipments: equipmentDocSchema,
  settings: settingsDocSchema,
  treatments: treatmentDocSchema,
  products: productDocSchema,
  promotions: promotionDocSchema,
  bonusCards: bonusCardDocSchema,
  beautyParties: beautyPartyDocSchema,
  news: newsDocSchema,
  reviews: reviewDocSchema,
  calendars: calendarDocSchema,
  bookings: bookingDocSchema,
  "bookings-logs": bookingLogDocSchema,
  closures: closureDocSchema,
  workerHolidays: workerHolidayDocSchema,
  worktime: worktimeDocSchema,
  users: legacyUserDocSchema,
  orders: orderDocSchema,
  bonus: bonusDocSchema,
  cash: cashDocSchema,
  bills: billDocSchema,
  bbva: bbvaDocSchema,
  communications: communicationDocSchema,
} as const;

export type CollectionName = keyof typeof COLLECTION_SCHEMAS;

export type CollectionDocumentMap = {
  [K in CollectionName]: z.infer<(typeof COLLECTION_SCHEMAS)[K]>;
};
