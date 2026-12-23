import type { CollectionImportResult } from "../import-prod.js";

export const MIGRATION_STEPS = ["backup", "pull", "migrate", "push"] as const;
export type MigrationStep = (typeof MIGRATION_STEPS)[number];
export type WorkflowStep = MigrationStep | "restore";

export interface MigrateProdCliOptions {
  help: boolean;
  dryRun: boolean;
  steps: WorkflowStep[];
  confirmPushToProd: boolean;
  skipPrePushBackup: boolean;
  cleanLocal: boolean;
  forceTranslations: boolean;
  batchSize: number;
  statsBatchSize: number;
  holidayYears?: number[];
  collections?: string[];
  exclude: string[];
  prodUri?: string;
  prodDbName?: string;
  localUri?: string;
  localDbName?: string;
  backupDir: string;
  backupFile?: string;
  restoreFile?: string;
  restoreTarget: "local" | "prod";
}

export interface BackupStepResult {
  filePath: string;
  collectionsCount: number;
  totalDocuments: number;
  zipBytes: number;
  dryRun: boolean;
}

export interface RestoreCollectionResult {
  collection: string;
  sourceCount: number;
  insertedCount: number;
  dryRun: boolean;
}

export interface MigrateProdResult {
  backup?: BackupStepResult;
  pull?: CollectionImportResult[];
  push?: CollectionImportResult[];
  restore?: RestoreCollectionResult[];
  executedSteps: WorkflowStep[];
}

export const MIGRATE_PROD_USAGE = `Usage: pnpm db:migrate:prod [options]

4-phase MongoDB migration workflow (backup -> pull -> migrate locally -> push to prod):
  1. backup   Dump production MongoDB to a local compressed EJSON .zip archive
  2. pull     Clone production MongoDB into the local MongoDB instance
  3. migrate  Run all migrations & backfills locally (sanitize, holidays, EN translations, stats, gallery)
  4. push     Push migrated local collections back to production (requires --confirm-push-to-prod)
  +  restore  Restore any .zip backup created by step 1 (rollback)

By default, runs steps 1-3 (backup,pull,migrate) and stops before touching production so you can
inspect the migrated local DB first.

Environment variables (e.g. in apps/server/.env.local):
  PROD_MONGODB_URI         Full production MongoDB connection string
  PROD_APP_CONFIG          EvenNode APP_CONFIG JSON ({"mongo":{"user":"...","hostString":"..."}})
  PROD_MONGO_PASSWORD      Password used with PROD_APP_CONFIG
  MONGODB_URI              Local MongoDB URI (default: mongodb://127.0.0.1:27017/in_and_out)
  MONGODB_DB_NAME          Optional local database name override

Options:
  --step=<name>            Single step or CSV: backup, pull, migrate, push, all, restore
  --steps=<a,b,c>          Alias for --step
  --dry-run                Preview counts and operations without writing data
  --confirm-push-to-prod   Explicit safety confirmation required to write to production
  --skip-pre-push-backup   Skip automatic pre-push safety backup when running --step=push standalone
  --no-clean-local         Keep extra local collections that do not exist in production during pull
  --force-translations     Overwrite existing valid translations.en entries during migrate
  --holiday-years=2026,... Comma-separated years for worker-holidays migration (default: current year)
  --collections=a,b,c      Limit pull/push/restore to specific collections
  --exclude=a,b            Exclude specific collections from pull/push/restore
  --batch-size=1000        Insert batch size for pull/push/restore (default: 1000)
  --stats-batch-size=200   Batch size for client stats backfill (default: 200)
  --prod-uri=<uri>         Override production MongoDB URI
  --prod-db=<name>         Override production database name
  --local-uri=<uri>        Override local MongoDB URI
  --local-db=<name>        Override local database name
  --backup-dir=<dir>       Directory where .zip backups are saved (default: ./backups)
  --backup-file=<path>     Exact output .zip path for the backup step
  --restore-file=<path>    Backup .zip path for --step=restore
  --restore-target=<t>     Target for restore: "local" (default) or "prod"
  -h, --help               Show this help message

Recommended 2-command workflow:
  # Phase A (safe — does NOT modify production):
  pnpm db:migrate:prod

  # Inspect & test locally, then Phase B (pushes local -> prod):
  pnpm db:migrate:prod -- --step=push --confirm-push-to-prod

  # Emergency rollback to prod from backup:
  pnpm db:migrate:prod -- --step=restore --restore-file=./backups/prod-backup-....zip --restore-target=prod --confirm-push-to-prod`;
