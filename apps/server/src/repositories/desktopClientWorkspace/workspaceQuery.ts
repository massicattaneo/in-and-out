import {
  desktopClientWorkspaceResponseSchema,
  type DesktopClientBonus,
  type DesktopClientOrder,
  type DesktopClientWorkspaceResponse,
  type DesktopUser,
  type LegacyCenterId,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { getMadridDateParts } from "../booking.js";
import { fetchActivePhysicalCenters } from "../centers.js";
import { resolveDesktopAllowedCenters } from "../desktopAuth.js";
import { mapBonusDocument, mapOrderDocument } from "./bonusOrderMappers.js";
import { mapBookingDocuments, mapCashDocuments } from "./cashBookingMappers.js";
import { buildCatalogLookup } from "./catalogLookup.js";
import { asIdString, buildFieldIdMatch, buildMongoIdFilter } from "./clientRecordQueries.js";

function loadWorkspaceCollections(db: Db, resolvedClientId: string) {
  const clientIdMatch = buildFieldIdMatch("clientId", resolvedClientId);
  const orderUserMatch = buildFieldIdMatch("userId", resolvedClientId);

  return Promise.all([
    db.collection("bonus").find(clientIdMatch).sort({ created: -1 }).toArray(),
    db.collection("orders").find(orderUserMatch).sort({ timestamp: -1 }).toArray(),
    db.collection("cash").find(clientIdMatch).sort({ date: -1 }).toArray(),
    db.collection("bookings").find(clientIdMatch).sort({ start: -1 }).toArray(),
    db.collection("treatments").find({}).toArray(),
    db.collection("products").find({}).toArray(),
    db.collection("bonusCards").find({}).toArray(),
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    fetchActivePhysicalCenters(db),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
  ]);
}

function buildEditableCenterScope(
  desktopUser: DesktopUser,
  allPhysicalCenters: readonly { id: string; label: string }[],
) {
  const allowedCenters = resolveDesktopAllowedCenters(desktopUser);
  const visibleCenters =
    allowedCenters.length === 0
      ? allPhysicalCenters
      : allPhysicalCenters.filter((c) => allowedCenters.includes(c.id));

  return {
    editableCenters: visibleCenters.map((c) => ({ id: c.id as LegacyCenterId, label: c.label })),
    isMultipleCenter: allowedCenters.length === 0 || allowedCenters.length > 1,
  };
}

/** Fetches bonuses, orders, cash movements, and bookings for `/clientes/:id`. */
export async function fetchDesktopClientWorkspace(
  db: Db,
  desktopUser: DesktopUser,
  clientId: string,
  nowMs = Date.now(),
): Promise<DesktopClientWorkspaceResponse | null> {
  const trimmed = clientId.trim();
  if (!trimmed) return null;

  const clientDoc = await db.collection("users").findOne(buildMongoIdFilter(trimmed));
  if (!clientDoc) return null;

  const resolvedClientId = asIdString((clientDoc as Record<string, unknown>)._id) || trimmed;
  const [
    rawBonuses,
    rawOrders,
    rawCash,
    rawBookings,
    rawTreatments,
    rawProducts,
    rawBonusCards,
    rawWorkers,
    allPhysicalCenters,
    rawCalendars,
  ] = await loadWorkspaceCollections(db, resolvedClientId);

  const lookup = buildCatalogLookup(
    rawTreatments as Record<string, unknown>[],
    rawProducts as Record<string, unknown>[],
    rawBonusCards as Record<string, unknown>[],
  );
  const todayDateStr = getMadridDateParts(nowMs).dateStr;

  const bonuses = rawBonuses
    .map((doc) => mapBonusDocument(doc as Record<string, unknown>, lookup, todayDateStr, nowMs))
    .filter((item): item is DesktopClientBonus => item !== null)
    .sort((a, b) => (a.finished !== b.finished ? (a.finished ? 1 : -1) : b.created - a.created));

  const orders = rawOrders
    .map((doc) => mapOrderDocument(doc as Record<string, unknown>, lookup, nowMs))
    .filter((item): item is DesktopClientOrder => item !== null && item.payed)
    .sort((a, b) => b.timestamp - a.timestamp);

  const cash = mapCashDocuments(rawCash, todayDateStr);
  const bookings = mapBookingDocuments({
    rawBookings,
    rawWorkers,
    rawCalendars,
    allPhysicalCenters,
    lookup,
    nowMs,
  });
  const { editableCenters, isMultipleCenter } = buildEditableCenterScope(
    desktopUser,
    allPhysicalCenters,
  );

  return desktopClientWorkspaceResponseSchema.parse({
    clientId: resolvedClientId,
    bonuses,
    orders,
    cash,
    bookings,
    editableCenters,
    isMultipleCenter,
  });
}
