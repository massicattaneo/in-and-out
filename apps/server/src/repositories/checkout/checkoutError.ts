import type { CheckoutErrorCode } from "@in-and-out/domain";
import { ObjectId } from "mongodb";

export type { CheckoutErrorCode };

export class CheckoutError extends Error {
  readonly code: CheckoutErrorCode;
  readonly status: number;

  constructor(code: CheckoutErrorCode, message: string, status = 400) {
    super(message);
    this.name = "CheckoutError";
    this.code = code;
    this.status = status;
  }
}

export function buildOrderIdFilter(orderId: string): Record<string, unknown> {
  const clean = orderId.trim();
  if (ObjectId.isValid(clean)) {
    return { $or: [{ _id: new ObjectId(clean) }, { _id: clean as unknown as ObjectId }] };
  }
  return { _id: clean as unknown as ObjectId };
}
