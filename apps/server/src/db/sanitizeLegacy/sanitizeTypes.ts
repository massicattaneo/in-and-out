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
