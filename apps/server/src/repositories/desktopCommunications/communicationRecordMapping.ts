import {
  apiError,
  desktopClientCommunicationItemSchema,
  desktopCommunicationActionSchema,
  type ApiError,
  type DesktopClientCommunicationItem,
  type DesktopCommunicationAction,
} from "@in-and-out/domain";
import { ObjectId } from "mongodb";

export function createCommunicationError(code: ApiError["code"], message: string): ApiError {
  return apiError({
    code,
    message,
    service: "desktop-communications",
  });
}

export function asIdString(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    value !== null &&
    typeof value === "object" &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString();
  }
  return "";
}

export function asCleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function buildMongoIdFilter(id: string): Record<string, unknown> {
  const trimmed = id.trim();
  return ObjectId.isValid(trimmed)
    ? { $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed as unknown as ObjectId }] }
    : { _id: trimmed as unknown as ObjectId };
}

export function buildClientIdMatch(clientId: string): Record<string, unknown> {
  const trimmed = clientId.trim();
  if (ObjectId.isValid(trimmed)) {
    return { $or: [{ clientId: trimmed }, { clientId: new ObjectId(trimmed) }] };
  }
  return { clientId: trimmed };
}

export function defaultSubjectForCommunication(
  action: DesktopCommunicationAction,
  payload: Record<string, unknown>,
): string {
  const stored = asCleanString(payload.subject);
  if (stored) return stored;
  switch (action) {
    case "googleReview": {
      const centerLabel = asCleanString(payload.centerLabel);
      return centerLabel
        ? `Valoración centro ${centerLabel}`
        : "Valoración en Google · In&Out Belleza";
    }
    case "privacyEmail":
      return "Información sobre protección de datos y privacidad";
    case "atRiskEmail":
      return "¡Te echamos de menos en In&Out Belleza!";
    case "dayBill": {
      const billNumber = asCleanString(payload.billNumber);
      return billNumber ? `Tu factura ${billNumber} · In&Out Belleza` : "Factura · In&Out Belleza";
    }
    case "customEmail":
      return "Comunicación personalizada";
  }
}

export function mapRawCommunicationDoc(
  raw: Record<string, unknown>,
): DesktopClientCommunicationItem | null {
  const id = asIdString(raw._id);
  if (!id) return null;
  const parsedAction = desktopCommunicationActionSchema.safeParse(raw.action);
  if (!parsedAction.success) return null;

  const payload =
    raw.data && typeof raw.data === "object" ? (raw.data as Record<string, unknown>) : {};
  const date = typeof raw.date === "number" && Number.isFinite(raw.date) ? raw.date : 0;

  return desktopClientCommunicationItemSchema.parse({
    id,
    type: "email",
    action: parsedAction.data,
    date,
    sent: Boolean(raw.sent),
    email: asCleanString(payload.email),
    subject: defaultSubjectForCommunication(parsedAction.data, payload),
    centerLabel: asCleanString(payload.centerLabel) || null,
    billNumber: asCleanString(payload.billNumber) || null,
    url: asCleanString(payload.url) || null,
  });
}
