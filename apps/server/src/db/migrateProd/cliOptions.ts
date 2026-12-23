import path from "node:path";
import { isLocalMongoUri, maskMongoUri } from "../import-prod.js";
import {
  MIGRATION_STEPS,
  type MigrateProdCliOptions,
  type WorkflowStep,
} from "./migrationTypes.js";

const DEFAULT_SAFE_STEPS: WorkflowStep[] = ["backup", "pull", "migrate"];
const VALID_WORKFLOW_STEPS = new Set<string>([...MIGRATION_STEPS, "restore"]);

function splitCsvArg(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function isWorkflowStep(value: string): value is WorkflowStep {
  return VALID_WORKFLOW_STEPS.has(value);
}

function parseStepsArg(raw: string): WorkflowStep[] {
  const parts = splitCsvArg(raw).map((part) => part.toLowerCase());
  if (parts.length === 0) {
    throw new Error(`Invalid --step/--steps value: "${raw}".`);
  }

  const expanded: WorkflowStep[] = [];
  for (const part of parts) {
    if (part === "all") {
      expanded.push(...MIGRATION_STEPS);
      continue;
    }
    if (!isWorkflowStep(part)) {
      throw new Error(
        `Unknown step "${part}". Supported steps: backup, pull, migrate, push, all, restore.`,
      );
    }
    expanded.push(part);
  }

  return [...new Set(expanded)];
}

function parseHolidayYearsArg(raw: string): number[] {
  const years = splitCsvArg(raw).map((item) => {
    const parsed = Number(item);
    if (!Number.isInteger(parsed) || parsed < 2000 || parsed > 2100) {
      throw new Error(
        `Invalid year "${item}" in --holiday-years. Expected YYYY between 2000-2100.`,
      );
    }
    return parsed;
  });
  if (years.length === 0) {
    throw new Error("Expected at least one year in --holiday-years.");
  }
  return [...new Set(years)];
}

function parsePositiveIntFlag(value: string, flagName: string, rawArg: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${flagName} value: "${rawArg}". Expected a positive integer.`);
  }
  return parsed;
}

function parseRestoreTarget(raw: string): "local" | "prod" {
  const target = raw.toLowerCase();
  if (target !== "local" && target !== "prod") {
    throw new Error(`Invalid --restore-target="${target}". Expected "local" or "prod".`);
  }
  return target;
}

type BooleanFlagUpdater = (options: MigrateProdCliOptions) => void;
type ValueFlagUpdater = (options: MigrateProdCliOptions, value: string, rawArg: string) => void;

const BOOLEAN_FLAG_UPDATERS = new Map<string, BooleanFlagUpdater>([
  [
    "--help",
    (options) => {
      options.help = true;
    },
  ],
  [
    "-h",
    (options) => {
      options.help = true;
    },
  ],
  [
    "--dry-run",
    (options) => {
      options.dryRun = true;
    },
  ],
  [
    "--confirm-push-to-prod",
    (options) => {
      options.confirmPushToProd = true;
    },
  ],
  [
    "--skip-pre-push-backup",
    (options) => {
      options.skipPrePushBackup = true;
    },
  ],
  [
    "--no-clean-local",
    (options) => {
      options.cleanLocal = false;
    },
  ],
  [
    "--force-translations",
    (options) => {
      options.forceTranslations = true;
    },
  ],
]);

const VALUE_FLAG_UPDATERS = new Map<string, ValueFlagUpdater>([
  [
    "--step",
    (options, value) => {
      options.steps = parseStepsArg(value);
    },
  ],
  [
    "--steps",
    (options, value) => {
      options.steps = parseStepsArg(value);
    },
  ],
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
    "--prod-db",
    (options, value) => {
      options.prodDbName = value;
    },
  ],
  [
    "--local-uri",
    (options, value) => {
      options.localUri = value;
    },
  ],
  [
    "--local-db",
    (options, value) => {
      options.localDbName = value;
    },
  ],
  [
    "--backup-dir",
    (options, value) => {
      options.backupDir = path.resolve(value);
    },
  ],
  [
    "--backup-file",
    (options, value) => {
      options.backupFile = path.resolve(value);
    },
  ],
  [
    "--restore-file",
    (options, value) => {
      options.restoreFile = path.resolve(value);
    },
  ],
  [
    "--restore-target",
    (options, value) => {
      options.restoreTarget = parseRestoreTarget(value);
    },
  ],
  [
    "--holiday-years",
    (options, value) => {
      options.holidayYears = parseHolidayYearsArg(value);
    },
  ],
  [
    "--batch-size",
    (options, value, rawArg) => {
      options.batchSize = parsePositiveIntFlag(value, "--batch-size", rawArg);
    },
  ],
  [
    "--stats-batch-size",
    (options, value, rawArg) => {
      options.statsBatchSize = parsePositiveIntFlag(value, "--stats-batch-size", rawArg);
    },
  ],
]);

function createDefaultCliOptions(): MigrateProdCliOptions {
  return {
    help: false,
    dryRun: false,
    steps: [...DEFAULT_SAFE_STEPS],
    confirmPushToProd: false,
    skipPrePushBackup: false,
    cleanLocal: true,
    forceTranslations: false,
    batchSize: 1000,
    statsBatchSize: 200,
    exclude: [],
    backupDir: path.resolve(process.cwd(), "backups"),
    restoreTarget: "local",
  };
}

function applyCliArgument(options: MigrateProdCliOptions, arg: string): void {
  if (arg === "--") {
    return;
  }

  const booleanUpdater = BOOLEAN_FLAG_UPDATERS.get(arg);
  if (booleanUpdater) {
    booleanUpdater(options);
    return;
  }

  const equalsIndex = arg.indexOf("=");
  if (equalsIndex > 0) {
    const flagName = arg.slice(0, equalsIndex);
    const valueUpdater = VALUE_FLAG_UPDATERS.get(flagName);
    if (valueUpdater) {
      valueUpdater(options, arg.slice(equalsIndex + 1), arg);
      return;
    }
  }

  throw new Error(`Unknown CLI argument: "${arg}". Pass --help to see supported options.`);
}

/** Parses CLI flags for the 4-phase MongoDB migration orchestrator. */
export function parseMigrateProdArgs(argv: readonly string[]): MigrateProdCliOptions {
  const options = createDefaultCliOptions();
  for (const arg of argv) {
    applyCliArgument(options, arg);
  }
  return options;
}

/** Determines which MongoDB targets (local and/or production) are required by selected steps. */
export function resolveRequiredDatabaseTargets(options: MigrateProdCliOptions): {
  needsLocal: boolean;
  needsProd: boolean;
} {
  const stepSet = new Set(options.steps);
  const restoringToLocal = stepSet.has("restore") && options.restoreTarget === "local";
  const restoringToProd = stepSet.has("restore") && options.restoreTarget === "prod";

  return {
    needsLocal:
      stepSet.has("pull") || stepSet.has("migrate") || stepSet.has("push") || restoringToLocal,
    needsProd:
      stepSet.has("backup") || stepSet.has("pull") || stepSet.has("push") || restoringToProd,
  };
}

function assertRestoreStepSafety(options: MigrateProdCliOptions): void {
  if (!options.steps.includes("restore")) {
    return;
  }
  if (!options.restoreFile) {
    throw new Error("Step 'restore' requires --restore-file=<path-to-backup.zip>.");
  }
  if (options.restoreTarget === "prod" && !options.dryRun && !options.confirmPushToProd) {
    throw new Error("Refusing to restore a backup into production without --confirm-push-to-prod.");
  }
}

function assertUriSafety(params: {
  needsLocal: boolean;
  needsProd: boolean;
  prodUri?: string;
  localUri?: string;
}): void {
  const { needsLocal, needsProd, prodUri, localUri } = params;
  if (needsLocal && localUri && !isLocalMongoUri(localUri)) {
    throw new Error(
      `Refusing to use non-local URI "${maskMongoUri(localUri)}" as the local workspace database.`,
    );
  }

  if (needsLocal && needsProd && prodUri && localUri && prodUri === localUri) {
    throw new Error(
      "Refusing to run migration when production and local MongoDB URIs are identical.",
    );
  }
}

/** Validates URI safety and explicit confirmation before touching local or production databases. */
export function assertSafeMigrationConfig(params: {
  options: MigrateProdCliOptions;
  prodUri?: string;
  localUri?: string;
}): void {
  const { options, prodUri, localUri } = params;
  const { needsLocal, needsProd } = resolveRequiredDatabaseTargets(options);

  assertUriSafety({ needsLocal, needsProd, prodUri, localUri });

  if (options.steps.includes("push") && !options.dryRun && !options.confirmPushToProd) {
    throw new Error(
      "Refusing to overwrite production MongoDB without --confirm-push-to-prod. " +
        "Verify the migrated local database first, then re-run with --step=push --confirm-push-to-prod (or add --dry-run to preview).",
    );
  }

  assertRestoreStepSafety(options);
}
