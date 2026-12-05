import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import {
  computeBonusUpdate,
  computeBookingLogUpdate,
  computeBookingUpdate,
  computeCashUpdate,
  computeOrderUpdate,
  computeUserUpdate,
  parseSanitizeArgs,
} from "./sanitize-legacy.js";

describe("sanitize-legacy helpers", () => {
  it("parses CLI flags and validates collection names", () => {
    expect(
      parseSanitizeArgs(["--", "--dry-run", "--collections=users,cash", "--batch-size=250"]),
    ).toEqual({
      help: false,
      dryRun: true,
      allowNonLocalTarget: false,
      batchSize: 250,
      collections: ["users", "cash"],
    });

    expect(() => parseSanitizeArgs(["--collections=unknown"])).toThrow(/Unknown collection/);
  });

  it("normalizes bookings and bookings-logs discrepancies", () => {
    expect(computeBookingUpdate({ summary: 600112233 })).toEqual({
      $set: { summary: "600112233" },
    });
    expect(computeBookingUpdate({ summary: "Ana" })).toBeNull();

    expect(
      computeBookingLogUpdate({
        motivation: null,
        event: { summary: 123, clientId: null },
      }),
    ).toEqual({
      $set: { "event.summary": "123", "event.clientId": "" },
      $unset: { motivation: "" },
    });
  });

  it("normalizes users deleted/lang/_email/created discrepancies", () => {
    const objectId = new ObjectId("65311e7ecb4fea0027f71cbe");

    expect(
      computeUserUpdate({
        _id: objectId,
        deleted: "true",
        lang: null,
        _email: null,
      }),
    ).toEqual({
      $set: {
        deleted: true,
        lang: "es",
        created: objectId.getTimestamp().getTime(),
      },
      $unset: { _email: "" },
    });

    expect(
      computeUserUpdate({
        _id: objectId,
        deleted: null,
        created: 1700000000000,
      }),
    ).toEqual({
      $unset: { deleted: "" },
    });
  });

  it("normalizes orders NaN amount, missing timestamp, null refs, and string isGift", () => {
    expect(
      computeOrderUpdate({
        _id: new ObjectId("63fe7509a4e9b6002f620bbf"),
        amount: Number.NaN,
        created: "2023-02-28T21:41:29.973Z",
        last4: null,
        stripeId: null,
        sabadellUserId: null,
        sendTo: { isGift: "1" },
      }),
    ).toEqual({
      $set: {
        amount: 0,
        timestamp: Date.parse("2023-02-28T21:41:29.973Z"),
        "sendTo.isGift": 1,
      },
      $unset: {
        last4: "",
        stripeId: "",
        sabadellUserId: "",
      },
    });
  });

  it("normalizes bonus string price and missing credit transaction note/null amount", () => {
    expect(
      computeBonusUpdate({
        price: "",
        transactions: [
          { treatmentId: "TRT-1", created: 1000 },
          { amount: null, created: 2000 },
        ],
      }),
    ).toEqual({
      $set: {
        transactions: [
          { treatmentId: "TRT-1", created: 1000 },
          { amount: 0, note: "", created: 2000 },
        ],
      },
      $unset: { price: "" },
    });
  });

  it("normalizes cash numeric billNumber, missing clientId, and null amount", () => {
    expect(
      computeCashUpdate({
        billNumber: 421,
        amount: null,
      }),
    ).toEqual({
      $set: {
        billNumber: "421",
        clientId: "",
        amount: 0,
      },
    });
  });
});
