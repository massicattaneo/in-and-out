import { ObjectId } from "mongodb";

function hasHexStringMethod(value: unknown): value is { toHexString: () => string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "toHexString" in value &&
    typeof (value as { toHexString?: unknown }).toHexString === "function"
  );
}

export function normalizeClientId(raw: unknown): string | null {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (raw instanceof ObjectId) {
    return raw.toHexString();
  }
  if (hasHexStringMethod(raw)) {
    return raw.toHexString();
  }
  return null;
}

/** Matches legacy/new docs where `clientId` may be stored as either string or ObjectId. */
export function buildClientIdMatchList(clientIds: readonly string[]): Array<string | ObjectId> {
  const values: Array<string | ObjectId> = [];
  for (const id of clientIds) {
    values.push(id);
    if (ObjectId.isValid(id)) {
      values.push(new ObjectId(id));
    }
  }
  return values;
}

export function buildUserIdFilter(clientIds: readonly string[]): Record<string, unknown> {
  const objectIds: ObjectId[] = [];
  const stringIds: string[] = [];
  for (const id of clientIds) {
    stringIds.push(id);
    if (ObjectId.isValid(id)) {
      objectIds.push(new ObjectId(id));
    }
  }
  if (objectIds.length === 0) {
    return { _id: { $in: stringIds } };
  }
  return {
    $or: [{ _id: { $in: objectIds } }, { _id: { $in: stringIds } }],
  };
}

export function collectNormalizedClientIds(rawValues: Iterable<unknown>): string[] {
  const uniqueIds = new Set<string>();
  for (const raw of rawValues) {
    const id = normalizeClientId(raw);
    if (id) uniqueIds.add(id);
  }
  return Array.from(uniqueIds);
}
