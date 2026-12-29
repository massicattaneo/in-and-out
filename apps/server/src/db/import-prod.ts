import type { Db, Document } from "mongodb";
import { buildEvenNodeMongoUri } from "../config/env.js";
import { connectMongo } from "./mongo.js";
import {
  SANITIZABLE_COLLECTIONS,
  sanitizeCollection,
  type SanitizableCollection,
} from "./sanitize-legacy.js";

/** Legacy production collections cloned from `../in-and-out-belleza`. */
export const LEGACY_PROD_COLLECTIONS = [
  "centers",
  "workers",
  "processes",
  "equipments",
  "calendars",
  "treatments",
  "users",
  "products",
  "reviews",
  "promotions",
  "bonusCards",
  "beautyParties",
  "bills",
  "news",
  "cash",
  "bonus",
  "orders",
  "bbva",
  "bookings",
  "closures",
  "worktime",
  "settings",
  "communications",
  "bookings-logs",
] as const;

const INTERNAL_EXCLUDED_COLLECTIONS = new Set([
  "sessions", "bruteforce-store", "booking-history", "favourites", "uploads", "newsletter",
]);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "mongo"]);

export interface ImportCliOptions {
  help: boolean;
  dryRun: boolean;
  all: boolean;
  sanitize: boolean;
  allowNonLocalTarget: boolean;
  batchSize: number;
  collections?: string[];
  exclude: string[];
  prodUri?: string;
  targetUri?: string;
  targetDbName?: string;
}

export interface CollectionImportResult {
  collection: string;
  sourceCount: number;
  insertedCount: number;
  durationMs: number;
  dryRun: boolean;
}

function splitCsvArg(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

type BooleanImportFlagKey = "help" | "dryRun" | "all" | "sanitize" | "allowNonLocalTarget";

const BOOLEAN_IMPORT_FLAGS = new Map<string, BooleanImportFlagKey>([
  ["--help", "help"],
  ["-h", "help"],
  ["--dry-run", "dryRun"],
  ["--all", "all"],
  ["--sanitize", "sanitize"],
  ["--allow-non-local-target", "allowNonLocalTarget"],
]);

type ValueImportFlagHandler = (options: ImportCliOptions, value: string, rawArg: string) => void;

const VALUE_IMPORT_FLAG_HANDLERS = new Map<string, ValueImportFlagHandler>([
  [
    "--collections",
    (options, value) => {
      options.collections = splitCsvArg(value);
    },
  ],
  [
    "--exclude",
    (options, value) => {
      options.exclude.push(...splitCsvArg(value));
    },
  ],
  [
    "--prod-uri",
    (options, value) => {
      options.prodUri = value;
    },
  ],
  [
    "--target-uri",
    (options, value) => {
      options.targetUri = value;
    },
  ],
  [
    "--target-db",
    (options, value) => {
      options.targetDbName = value;
    },
  ],
  [
    "--batch-size",
    (options, value, rawArg) => {
      const parsed = Number(value);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error(`Invalid --batch-size value: "${rawArg}". Expected a positive integer.`);
      }
      options.batchSize = parsed;
    },
  ],
]);

function applyImportArg(options: ImportCliOptions, arg: string): void {
  if (arg === "--") return;

  const booleanKey = BOOLEAN_IMPORT_FLAGS.get(arg);
  if (booleanKey) {
    options[booleanKey] = true;
    return;
  }

  const eqIndex = arg.indexOf("=");
  if (eqIndex > 0) {
    const handler = VALUE_IMPORT_FLAG_HANDLERS.get(arg.slice(0, eqIndex));
    if (handler) {
      handler(options, arg.slice(eqIndex + 1), arg);
      return;
    }
  }

  throw new Error(`Unknown CLI argument: "${arg}". Pass --help to see supported options.`);
}

/** Parses CLI flags for the production-to-local database import script. */
export function parseImportArgs(argv: readonly string[]): ImportCliOptions {
  const options: ImportCliOptions = {
    help: false,
    dryRun: false,
    all: false,
    sanitize: false,
    allowNonLocalTarget: false,
    batchSize: 1000,
    exclude: [],
  };

  for (const arg of argv) {
    applyImportArg(options, arg);
  }

  return options;
}

/** Resolves the production MongoDB URI from CLI override or `PROD_*` environment variables. */
export function resolveProdMongoUri(
  env: NodeJS.ProcessEnv = process.env,
  overrideUri?: string,
): string {
  if (overrideUri?.trim()) {
    return overrideUri.trim();
  }
  if (env.PROD_MONGODB_URI?.trim()) {
    return env.PROD_MONGODB_URI.trim();
  }
  if (env.PROD_APP_CONFIG?.trim()) {
    const uri = buildEvenNodeMongoUri(env.PROD_APP_CONFIG, env.PROD_MONGO_PASSWORD ?? "");
    if (uri) return uri;
  }

  throw new Error(
    "Missing production MongoDB connection. Set PROD_MONGODB_URI or PROD_APP_CONFIG + PROD_MONGO_PASSWORD (or pass --prod-uri=...).",
  );
}

/** Resolves the target local MongoDB URI, intentionally ignoring production `APP_CONFIG`. */
export function resolveTargetMongoUri(
  env: NodeJS.ProcessEnv = process.env,
  overrideUri?: string,
): string {
  if (overrideUri?.trim()) {
    return overrideUri.trim();
  }
  return env.MONGODB_URI?.trim() || "mongodb://127.0.0.1:27017/in_and_out";
}

/** Extracts hostnames from a MongoDB URI and returns true only when all hosts are local. */
export function isLocalMongoUri(uri: string): boolean {
  const withoutScheme = uri.replace(/^mongodb(?:\+srv)?:\/\//i, "");
  const atIndex = withoutScheme.lastIndexOf("@");
  const authorityAndRest = atIndex >= 0 ? withoutScheme.slice(atIndex + 1) : withoutScheme;
  const slashIndex = authorityAndRest.indexOf("/");
  const authority = slashIndex >= 0 ? authorityAndRest.slice(0, slashIndex) : authorityAndRest;
  const hosts = authority
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (hosts.length === 0) return false;

  return hosts.every((hostPort) => {
    const hostname = hostPort.startsWith("[")
      ? hostPort.slice(0, hostPort.indexOf("]") + 1)
      : (hostPort.split(":")[0] ?? "");
    return LOCAL_HOSTS.has(hostname.toLowerCase());
  });
}

/** Masks password credentials in a MongoDB URI before logging. */
export function maskMongoUri(uri: string): string {
  return uri.replace(/^(mongodb(?:\+srv)?:\/\/[^:/?#]+:)[^@]+(@)/i, "$1***$2");
}

/** Ensures source and target URIs are distinct and prevents accidental writes to remote databases. */
export function assertSafeImportTargets(
  sourceUri: string,
  targetUri: string,
  allowNonLocalTarget: boolean,
): void {
  if (sourceUri === targetUri) {
    throw new Error("Refusing to import when source and target MongoDB URIs are identical.");
  }
  if (!allowNonLocalTarget && !isLocalMongoUri(targetUri)) {
    throw new Error(
      `Refusing to overwrite non-local target "${maskMongoUri(targetUri)}". Pass --allow-non-local-target if intentional.`,
    );
  }
}

export interface CollectionLike {
  countDocuments(filter?: Document): Promise<number>;
  find(filter?: Document): {
    batchSize(size: number): AsyncIterable<Document>;
  };
  deleteMany(filter?: Document): Promise<unknown>;
  insertMany(docs: Document[], options?: { ordered?: boolean }): Promise<unknown>;
}

/** Replaces a single target collection with streamed batches from the source collection. */
export async function copyCollectionDocs(
  sourceCol: CollectionLike,
  targetCol: CollectionLike,
  collectionName: string,
  options: { dryRun: boolean; batchSize: number },
): Promise<CollectionImportResult> {
  const startedAt = Date.now();
  const sourceCount = await sourceCol.countDocuments({});

  if (options.dryRun) {
    return {
      collection: collectionName,
      sourceCount,
      insertedCount: 0,
      durationMs: Date.now() - startedAt,
      dryRun: true,
    };
  }

  await targetCol.deleteMany({});

  let insertedCount = 0;
  let batch: Document[] = [];
  const cursor = sourceCol.find({}).batchSize(options.batchSize);

  for await (const doc of cursor) {
    batch.push(doc);
    if (batch.length >= options.batchSize) {
      await targetCol.insertMany(batch, { ordered: true });
      insertedCount += batch.length;
      batch = [];
    }
  }

  if (batch.length > 0) {
    await targetCol.insertMany(batch, { ordered: true });
    insertedCount += batch.length;
  }

  return {
    collection: collectionName,
    sourceCount,
    insertedCount,
    durationMs: Date.now() - startedAt,
    dryRun: false,
  };
}

async function resolveCollectionNames(db: Db, options: ImportCliOptions): Promise<string[]> {
  let names: string[];

  if (options.collections && options.collections.length > 0) {
    names = [...options.collections];
  } else if (options.all) {
    const listed = await db.listCollections({}, { nameOnly: true }).toArray();
    names = listed
      .map((item) => item.name)
      .filter((name) => !name.startsWith("system.") && !INTERNAL_EXCLUDED_COLLECTIONS.has(name));
  } else {
    names = [...LEGACY_PROD_COLLECTIONS];
  }

  const excluded = new Set(options.exclude);
  return names.filter((name) => !excluded.has(name));
}

export const IMPORT_USAGE = `Usage: pnpm db:import:prod [options]

Copies production MongoDB collections into the local development MongoDB instance.

Environment variables (e.g. in apps/server/.env.local):
  PROD_MONGODB_URI         Full production MongoDB connection string
  PROD_APP_CONFIG          EvenNode APP_CONFIG JSON ({"mongo":{"user":"...","hostString":"..."}})
  PROD_MONGO_PASSWORD      Password used with PROD_APP_CONFIG
  MONGODB_URI              Target local URI (default: mongodb://127.0.0.1:27017/in_and_out)
  MONGODB_DB_NAME          Optional target database name override

Options:
  --dry-run                Count source documents without modifying target database
  --collections=a,b,c      Import only the listed collections
  --exclude=a,b            Skip the listed collections
  --all                    Discover all non-system collections from production
  --sanitize               Normalize legacy type discrepancies after importing
  --batch-size=1000        Insert batch size (default: 1000)
  --prod-uri=<uri>         Override production MongoDB URI
  --target-uri=<uri>       Override target MongoDB URI
  --target-db=<name>       Override target database name
  --allow-non-local-target Allow writing to a non-local MongoDB target
  -h, --help               Show this help message`;

/** Runs the end-to-end production-to-local MongoDB clone workflow. */
export async function runProdDbImport(
  options: ImportCliOptions,
  env: NodeJS.ProcessEnv = process.env,
): Promise<CollectionImportResult[]> {
  const sourceUri = resolveProdMongoUri(env, options.prodUri);
  const targetUri = resolveTargetMongoUri(env, options.targetUri);
  assertSafeImportTargets(sourceUri, targetUri, options.allowNonLocalTarget);

  console.info(`Source (prod): ${maskMongoUri(sourceUri)}`);
  console.info(`Target (dest): ${maskMongoUri(targetUri)}`);
  if (options.dryRun) {
    console.info("Mode: DRY RUN (no writes will be performed)");
  }

  const source = await connectMongo(sourceUri);
  const target = await connectMongo(targetUri, options.targetDbName ?? env.MONGODB_DB_NAME);

  try {
    const collections = await resolveCollectionNames(source.db, options);
    const results: CollectionImportResult[] = [];

    for (const [index, name] of collections.entries()) {
      const prefix = `[${index + 1}/${collections.length}]`;
      const result = await copyCollectionDocs(
        source.db.collection(name),
        target.db.collection(name),
        name,
        { dryRun: options.dryRun, batchSize: options.batchSize },
      );

      results.push(result);
      if (result.dryRun) {
        console.info(`${prefix} ${name}: ${result.sourceCount} docs (dry-run)`);
      } else {
        console.info(
          `${prefix} ${name}: ${result.insertedCount}/${result.sourceCount} docs copied (${result.durationMs}ms)`,
        );
      }
    }

    if (options.sanitize && !options.dryRun) {
      const importedSet = new Set(collections);
      const toSanitize = SANITIZABLE_COLLECTIONS.filter((name) =>
        importedSet.has(name),
      ) as SanitizableCollection[];
      for (const name of toSanitize) {
        const sanitized = await sanitizeCollection(target.db, name, {
          dryRun: false,
          batchSize: options.batchSize,
        });
        console.info(
          `[sanitize] ${name}: ${sanitized.modifiedCount}/${sanitized.matchedCount} docs normalized`,
        );
      }
    }

    return results;
  } finally {
    await Promise.allSettled([source.client.close(), target.client.close()]);
  }
}
