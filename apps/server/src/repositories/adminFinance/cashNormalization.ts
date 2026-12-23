import { legacyCenterIdSchema, type LegacyCenterId } from "@in-and-out/domain";
import {
  asIdString,
  normalizeBillNumber,
  parseFiniteNumber,
  parseOptionalString,
} from "./mongoFilters.js";

const CASH_PAYMENT_TYPES = new Set(["tarjeta", "efectivo", "stripe", "sabadell"]);

export interface FinanceCashRow {
  id: string;
  date: number;
  amount: number;
  type: "tarjeta" | "efectivo" | "stripe" | "sabadell";
  user: LegacyCenterId;
  clientId: string;
  description: string;
  billNumber: string | null;
  billInfo?: {
    name?: string;
    nif?: string;
    address?: string;
    city?: string;
    cap?: string;
  };
}

export interface FinanceCenterInfo {
  id: LegacyCenterId;
  label: string;
  physical: boolean;
  closed: boolean;
  billRef?: string;
}

export interface FinanceClientRow {
  created: number;
  user: LegacyCenterId | null;
}

function parseCashPaymentType(value: unknown): FinanceCashRow["type"] | null {
  if (typeof value !== "string" || !CASH_PAYMENT_TYPES.has(value)) return null;
  return value as FinanceCashRow["type"];
}

function parseCashBillingDetails(value: unknown): FinanceCashRow["billInfo"] {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  return {
    name: parseOptionalString(raw.name),
    nif: parseOptionalString(raw.nif),
    address: parseOptionalString(raw.address),
    city: parseOptionalString(raw.city),
    cap: parseOptionalString(raw.cap),
  };
}

export function normalizeCashRow(doc: Record<string, unknown>): FinanceCashRow | null {
  const id = asIdString(doc._id);
  const date = parseFiniteNumber(doc.date);
  const amount = parseFiniteNumber(doc.amount);
  const type = parseCashPaymentType(doc.type);
  if (!id || date === null || amount === null || !type) return null;

  const parsedUser = legacyCenterIdSchema.safeParse(doc.user);
  const user: LegacyCenterId = parsedUser.success ? parsedUser.data : "salitre";

  return {
    id,
    date,
    amount,
    type,
    user,
    clientId: asIdString(doc.clientId),
    description: typeof doc.description === "string" ? doc.description : "",
    billNumber: normalizeBillNumber(doc.billNumber),
    billInfo: parseCashBillingDetails(doc.billInfo),
  };
}

export function normalizeCenterInfo(doc: Record<string, unknown>): FinanceCenterInfo | null {
  const parsedId = legacyCenterIdSchema.safeParse(doc.id);
  if (!parsedId.success) return null;
  return {
    id: parsedId.data,
    label: typeof doc.label === "string" && doc.label.trim() ? doc.label.trim() : parsedId.data,
    physical: doc.physical !== false,
    closed: doc.closed === true,
    billRef: typeof doc.billRef === "string" ? doc.billRef.trim() : undefined,
  };
}
