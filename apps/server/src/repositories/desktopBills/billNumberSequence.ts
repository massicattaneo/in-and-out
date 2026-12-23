import type { LegacyCenterId } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { escapeRegex, normalizeBillNumber } from "./billNormalization.js";

const DEFAULT_BILL_REF = "14";
const MIN_BILL_COUNTER_WIDTH = 6;

function collectBillNumbers(docs: readonly Record<string, unknown>[]): string[] {
  const numbers: string[] = [];
  for (const doc of docs) {
    const num = normalizeBillNumber(doc.billNumber);
    if (num) numbers.push(num);
  }
  return numbers;
}

/**
 * Computes the next sequential bill number for a center `billRef`
 * given all existing bill numbers from `cash` and `orders`.
 */
export function computeNextSequentialBillNumber(
  billRef: string,
  existingBillNumbers: readonly string[],
): string {
  const cleanRef = billRef.trim() || DEFAULT_BILL_REF;
  const rx = new RegExp(`^${escapeRegex(cleanRef)}(\\d+)$`);

  let maxCounter = 0;
  let observedWidth = MIN_BILL_COUNTER_WIDTH;

  for (const raw of existingBillNumbers) {
    const match = rx.exec(raw.trim());
    if (!match?.[1]) continue;
    const suffix = match[1];
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed > maxCounter) {
      maxCounter = parsed;
    }
    if (suffix.length > observedWidth) {
      observedWidth = suffix.length;
    }
  }

  const nextCounter = maxCounter + 1;
  return `${cleanRef}${String(nextCounter).padStart(observedWidth, "0")}`;
}

/** Resolves the center's `billRef` and computes the next sequential `billNumber` across `cash` and `orders`. */
export async function generateNextBillNumberForCenter(
  db: Db,
  centerId: LegacyCenterId,
): Promise<string> {
  const centerDoc = await db
    .collection("centers")
    .findOne({ id: centerId }, { projection: { billRef: 1 } });

  const billRef =
    typeof centerDoc?.billRef === "string" && centerDoc.billRef.trim()
      ? centerDoc.billRef.trim()
      : DEFAULT_BILL_REF;

  const prefixRegex = new RegExp(`^${escapeRegex(billRef)}\\d+$`);

  const [cashDocs, orderDocs] = await Promise.all([
    db
      .collection("cash")
      .find({ billNumber: prefixRegex }, { projection: { billNumber: 1 } })
      .toArray(),
    db
      .collection("orders")
      .find({ billNumber: prefixRegex }, { projection: { billNumber: 1 } })
      .toArray(),
  ]);

  const existingNumbers = [
    ...collectBillNumbers(cashDocs as Record<string, unknown>[]),
    ...collectBillNumbers(orderDocs as Record<string, unknown>[]),
  ];

  return computeNextSequentialBillNumber(billRef, existingNumbers);
}
