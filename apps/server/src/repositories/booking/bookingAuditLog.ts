import type { AuthSessionUser, CenterDoc } from "@in-and-out/domain";
import type { Db } from "mongodb";

export function buildBookingLogSession(customer: AuthSessionUser) {
  return {
    cookie: {
      httpOnly: true,
      originalMaxAge: 0,
      path: "/",
      secure: false,
    },
    userId: customer.id,
    email: customer.email,
  };
}

function buildBookingLogCenterSnapshot(center: CenterDoc) {
  return {
    _id: center._id,
    id: center.id,
    index: center.index,
    label: center.label,
    color: center.color,
    address: center.address,
    phone: center.phone,
    mobile: center.mobile,
    closed: center.closed,
    physical: center.physical,
    billRef: center.billRef,
    bbvaRef: center.bbvaRef,
    rooms: center.rooms,
    google: center.google,
  };
}

export async function recordBookingInsertAuditLog(params: {
  db: Db;
  bookingId: string;
  bookingInsertDoc: Record<string, unknown>;
  center: CenterDoc;
  customer: AuthSessionUser;
  nowMs: number;
}): Promise<void> {
  const { db, bookingId, bookingInsertDoc, center, customer, nowMs } = params;
  await db
    .collection("bookings-logs")
    .insertOne({
      timestamp: nowMs,
      action: "insert",
      source: "client-web",
      event: {
        ...bookingInsertDoc,
        _id: bookingId,
        clientLabel: [customer.name, customer.surname].filter(Boolean).join(" ").trim(),
        center: buildBookingLogCenterSnapshot(center),
      },
      session: buildBookingLogSession(customer),
    })
    .catch(() => {});
}

export async function recordBookingDeleteAuditLog(params: {
  db: Db;
  booking: Record<string, unknown>;
  customer: AuthSessionUser;
  motivation: string | undefined;
  nowMs: number;
}): Promise<void> {
  const { db, booking, customer, motivation, nowMs } = params;
  await db
    .collection("bookings-logs")
    .insertOne({
      timestamp: nowMs,
      action: "delete",
      source: "client-web",
      event: booking,
      ...(motivation ? { motivation } : {}),
      session: buildBookingLogSession(customer),
    })
    .catch(() => {});
}
