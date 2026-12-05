import { ObjectId, type AnyBulkWriteOperation, type Db, type Document } from "mongodb";
import { isLocalMongoUri, maskMongoUri, resolveTargetMongoUri } from "./import-prod.js";

export const SANITIZABLE_COLLECTIONS = [
  "bookings",
  "bookings-logs",
  "users",
  "orders",
  "bonus",
  "cash",
] as const;

export type SanitizableCollection = (typeof SANITIZABLE_COLLECTIONS)[number];

export interface SanitizeCliOptions {
  help: boolean;
  dryRun: boolean;
  allowNonLocalTarget: boolean;
  batchSize: number;
  collections?: SanitizableCollection[];
  targetUri?: string;
  targetDbName?: string;
}

export interface SanitizeCollectionResult {
  collection: SanitizableCollection;
  matchedCount: number;
  modifiedCount: number;
  durationMs: number;
  dryRun: boolean;
}

export interface DocumentUpdateSpec {
  $set?: Record<string, unknown>;
  $unset?: Record<string, "">;
}

function isSanitizableCollection(name: string): name is SanitizableCollection {
  return (SANITIZABLE_COLLECTIONS as readonly string[]).includes(name);
}

/** Parses CLI flags for the legacy database sanitization command. */
export function parseSanitizeArgs(argv: readonly string[]): SanitizeCliOptions {
  const options: SanitizeCliOptions = {
    help: false,
    dryRun: false,
    allowNonLocalTarget: false,
    batchSize: 1000,
  };

  for (const arg of argv) {
    if (arg === "--") {
      continue;
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--allow-non-local-target") {
      options.allowNonLocalTarget = true;
    } else if (arg.startsWith("--collections=")) {
      const requested = arg
        .slice("--collections=".length)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const name of requested) {
        if (!isSanitizableCollection(name)) {
          throw new Error(
            `Unknown collection "${name}". Supported: ${SANITIZABLE_COLLECTIONS.join(", ")}`,
          );
        }
      }
      options.collections = requested as SanitizableCollection[];
    } else if (arg.startsWith("--target-uri=")) {
      options.targetUri = arg.slice("--target-uri=".length);
    } else if (arg.startsWith("--target-db=")) {
      options.targetDbName = arg.slice("--target-db=".length);
    } else if (arg.startsWith("--batch-size=")) {
      const parsed = Number(arg.slice("--batch-size=".length));
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error(`Invalid --batch-size value: "${arg}". Expected a positive integer.`);
      }
      options.batchSize = parsed;
    } else {
      throw new Error(`Unknown CLI argument: "${arg}". Pass --help to see supported options.`);
    }
  }

  return options;
}

function getObjectIdTimestampMs(id: unknown, fallbackMs = Date.now()): number {
  if (id instanceof ObjectId) {
    return id.getTimestamp().getTime();
  }
  if (typeof id === "string" && ObjectId.isValid(id)) {
    return new ObjectId(id).getTimestamp().getTime();
  }
  return fallbackMs;
}

function buildUpdateSpec(
  set: Record<string, unknown>,
  unset: Record<string, "">,
): DocumentUpdateSpec | null {
  const hasSet = Object.keys(set).length > 0;
  const hasUnset = Object.keys(unset).length > 0;
  if (!hasSet && !hasUnset) return null;
  return {
    ...(hasSet ? { $set: set } : {}),
    ...(hasUnset ? { $unset: unset } : {}),
  };
}

/** Computes normalization updates for a `bookings` document, or null if already clean. */
export function computeBookingUpdate(doc: Document): DocumentUpdateSpec | null {
  const set: Record<string, unknown> = {};
  if (typeof doc.summary === "number") {
    set.summary = String(doc.summary);
  }
  return buildUpdateSpec(set, {});
}

/** Computes normalization updates for a `bookings-logs` document, or null if already clean. */
export function computeBookingLogUpdate(doc: Document): DocumentUpdateSpec | null {
  const set: Record<string, unknown> = {};
  const unset: Record<string, ""> = {};

  if (doc.motivation === null) {
    unset.motivation = "";
  }
  const event = doc.event as Record<string, unknown> | undefined;
  if (event && typeof event === "object") {
    if (typeof event.summary === "number") {
      set["event.summary"] = String(event.summary);
    }
    if (event.clientId === null) {
      set["event.clientId"] = "";
    }
  }
  return buildUpdateSpec(set, unset);
}

/** Computes normalization updates for a `users` document, or null if already clean. */
export function computeUserUpdate(doc: Document): DocumentUpdateSpec | null {
  const set: Record<string, unknown> = {};
  const unset: Record<string, ""> = {};

  if (doc.deleted === null || doc.deleted === "false") {
    unset.deleted = "";
  } else if (doc.deleted === "true") {
    set.deleted = true;
  }

  if (doc.lang === null) {
    set.lang = "es";
  }

  if (doc._email === null) {
    unset._email = "";
  }

  if (typeof doc.created !== "number" || Number.isNaN(doc.created)) {
    set.created = getObjectIdTimestampMs(doc._id);
  }

  return buildUpdateSpec(set, unset);
}

/** Computes normalization updates for an `orders` document, or null if already clean. */
export function computeOrderUpdate(doc: Document): DocumentUpdateSpec | null {
  const set: Record<string, unknown> = {};
  const unset: Record<string, ""> = {};

  if (typeof doc.amount !== "number" || Number.isNaN(doc.amount)) {
    set.amount = 0;
  }

  if (typeof doc.timestamp !== "number" || Number.isNaN(doc.timestamp)) {
    const parsedCreated = typeof doc.created === "string" ? Date.parse(doc.created) : Number.NaN;
    set.timestamp = Number.isFinite(parsedCreated)
      ? parsedCreated
      : getObjectIdTimestampMs(doc._id);
  }

  if (doc.last4 === null) {
    unset.last4 = "";
  }
  if (doc.stripeId === null) {
    unset.stripeId = "";
  }
  if (doc.sabadellUserId === null) {
    unset.sabadellUserId = "";
  }

  const sendTo = doc.sendTo as Record<string, unknown> | undefined;
  if (sendTo && typeof sendTo === "object" && typeof sendTo.isGift === "string") {
    const parsed = Number(sendTo.isGift);
    set["sendTo.isGift"] = Number.isFinite(parsed) ? parsed : 0;
  }

  return buildUpdateSpec(set, unset);
}

/** Computes normalization updates for a `bonus` document, or null if already clean. */
export function computeBonusUpdate(doc: Document): DocumentUpdateSpec | null {
  const set: Record<string, unknown> = {};
  const unset: Record<string, ""> = {};

  if (typeof doc.price === "string") {
    const trimmed = doc.price.trim();
    if (!trimmed) {
      unset.price = "";
    } else {
      const numeric = Number(trimmed);
      if (Number.isFinite(numeric)) {
        set.price = numeric;
      } else {
        unset.price = "";
      }
    }
  }

  if (Array.isArray(doc.transactions)) {
    let txChanged = false;
    const nextTransactions = doc.transactions.map((rawTx) => {
      if (!rawTx || typeof rawTx !== "object") return rawTx;
      const tx = rawTx as Record<string, unknown>;
      const isCreditTx = "amount" in tx || !("treatmentId" in tx);
      if (!isCreditTx) return rawTx;

      const nextTx: Record<string, unknown> = { ...tx };
      if (tx.amount === null || (typeof tx.amount === "number" && Number.isNaN(tx.amount))) {
        nextTx.amount = 0;
        txChanged = true;
      }
      if (typeof tx.note !== "string") {
        nextTx.note = "";
        txChanged = true;
      }
      return nextTx;
    });

    if (txChanged) {
      set.transactions = nextTransactions;
    }
  }

  return buildUpdateSpec(set, unset);
}

/** Computes normalization updates for a `cash` document, or null if already clean. */
export function computeCashUpdate(doc: Document): DocumentUpdateSpec | null {
  const set: Record<string, unknown> = {};

  if (typeof doc.billNumber === "number") {
    set.billNumber = String(doc.billNumber);
  }
  if (doc.clientId === undefined || doc.clientId === null) {
    set.clientId = "";
  }
  if (doc.amount === null || typeof doc.amount !== "number" || Number.isNaN(doc.amount)) {
    set.amount = 0;
  }

  return buildUpdateSpec(set, {});
}

interface SanitizerSpec {
  filter: Document;
  compute: (doc: Document) => DocumentUpdateSpec | null;
}

const SANITIZERS: Record<SanitizableCollection, SanitizerSpec> = {
  bookings: {
    filter: { summary: { $type: "number" } },
    compute: computeBookingUpdate,
  },
  "bookings-logs": {
    filter: {
      $or: [
        { motivation: { $type: 10 } },
        { "event.summary": { $type: "number" } },
        { "event.clientId": { $type: 10 } },
      ],
    },
    compute: computeBookingLogUpdate,
  },
  users: {
    filter: {
      $or: [
        { deleted: { $type: "string" } },
        { deleted: { $type: 10 } },
        { lang: { $type: 10 } },
        { _email: { $type: 10 } },
        { created: { $exists: false } },
      ],
    },
    compute: computeUserUpdate,
  },
  orders: {
    filter: {
      $or: [
        { amount: Number.NaN },
        { timestamp: { $exists: false } },
        { last4: { $type: 10 } },
        { stripeId: { $type: 10 } },
        { sabadellUserId: { $type: 10 } },
        { "sendTo.isGift": { $type: "string" } },
      ],
    },
    compute: computeOrderUpdate,
  },
  bonus: {
    filter: {
      $or: [
        { price: { $type: "string" } },
        { transactions: { $elemMatch: { amount: { $exists: true }, note: { $exists: false } } } },
        { transactions: { $elemMatch: { amount: { $type: 10 } } } },
      ],
    },
    compute: computeBonusUpdate,
  },
  cash: {
    filter: {
      $or: [
        { billNumber: { $type: "number" } },
        { clientId: { $exists: false } },
        { clientId: { $type: 10 } },
        { amount: { $type: 10 } },
      ],
    },
    compute: computeCashUpdate,
  },
};

/** Sanitizes a single collection in batches using targeted MongoDB queries. */
export async function sanitizeCollection(
  db: Db,
  name: SanitizableCollection,
  options: { dryRun: boolean; batchSize: number },
): Promise<SanitizeCollectionResult> {
  const startedAt = Date.now();
  const spec = SANITIZERS[name];
  const col = db.collection(name);

  let matchedCount = 0;
  let modifiedCount = 0;
  let ops: AnyBulkWriteOperation<Document>[] = [];

  for await (const doc of col.find(spec.filter).batchSize(options.batchSize)) {
    const update = spec.compute(doc);
    if (!update) continue;

    matchedCount += 1;
    if (!options.dryRun) {
      ops.push({
        updateOne: {
          filter: { _id: doc._id },
          update,
        },
      });
      if (ops.length >= options.batchSize) {
        const res = await col.bulkWrite(ops, { ordered: false });
        modifiedCount += res.modifiedCount;
        ops = [];
      }
    }
  }

  if (!options.dryRun && ops.length > 0) {
    const res = await col.bulkWrite(ops, { ordered: false });
    modifiedCount += res.modifiedCount;
  }

  return {
    collection: name,
    matchedCount,
    modifiedCount,
    durationMs: Date.now() - startedAt,
    dryRun: options.dryRun,
  };
}

export const SANITIZE_USAGE = `Usage: pnpm db:sanitize:legacy [options]

Normalizes legacy MongoDB type discrepancies so documents strictly match clean Zod schemas.

Options:
  --dry-run                Count documents needing sanitization without modifying the database
  --collections=a,b        Sanitize only listed collections (${SANITIZABLE_COLLECTIONS.join(", ")})
  --batch-size=1000        Bulk write batch size (default: 1000)
  --target-uri=<uri>       Override target MongoDB URI (default: MONGODB_URI or local)
  --target-db=<name>       Override target database name
  --allow-non-local-target Allow modifying a non-local MongoDB target
  -h, --help               Show this help message`;

/** Runs the legacy sanitization pipeline across the selected collections. */
export async function runLegacySanitize(
  options: SanitizeCliOptions,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SanitizeCollectionResult[]> {
  const targetUri = resolveTargetMongoUri(env, options.targetUri);
  if (!options.allowNonLocalTarget && !isLocalMongoUri(targetUri)) {
    throw new Error(
      `Refusing to sanitize non-local target "${maskMongoUri(targetUri)}". Pass --allow-non-local-target if intentional.`,
    );
  }

  const { connectMongo } = await import("./mongo.js");
  const target = await connectMongo(targetUri, options.targetDbName ?? env.MONGODB_DB_NAME);

  console.info(`Target: ${maskMongoUri(targetUri)}`);
  if (options.dryRun) {
    console.info("Mode: DRY RUN (no writes will be performed)");
  }

  try {
    const collections = options.collections ?? [...SANITIZABLE_COLLECTIONS];
    const results: SanitizeCollectionResult[] = [];

    for (const [index, name] of collections.entries()) {
      const result = await sanitizeCollection(target.db, name, {
        dryRun: options.dryRun,
        batchSize: options.batchSize,
      });
      results.push(result);
      const prefix = `[${index + 1}/${collections.length}]`;
      if (result.dryRun) {
        console.info(`${prefix} ${name}: ${result.matchedCount} docs would be sanitized`);
      } else {
        console.info(
          `${prefix} ${name}: ${result.modifiedCount}/${result.matchedCount} docs sanitized (${result.durationMs}ms)`,
        );
      }
    }

    return results;
  } finally {
    await target.client.close();
  }
}
