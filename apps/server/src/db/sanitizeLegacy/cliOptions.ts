import {
  SANITIZABLE_COLLECTIONS,
  type SanitizableCollection,
  type SanitizeCliOptions,
} from "./sanitizeTypes.js";

function isSanitizableCollection(name: string): name is SanitizableCollection {
  return (SANITIZABLE_COLLECTIONS as readonly string[]).includes(name);
}

function parseCollectionsFlag(rawValue: string): SanitizableCollection[] {
  const requested = rawValue
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  for (const name of requested) {
    if (!isSanitizableCollection(name)) {
      throw new Error(
        `Unknown collection "${name}". Supported: ${SANITIZABLE_COLLECTIONS.join(", ")}`,
      );
    }
  }

  return requested as SanitizableCollection[];
}

function parseBatchSizeFlag(arg: string): number {
  const parsed = Number(arg.slice("--batch-size=".length));
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid --batch-size value: "${arg}". Expected a positive integer.`);
  }
  return parsed;
}

function applyBooleanFlag(options: SanitizeCliOptions, arg: string): boolean {
  if (arg === "--") return true;
  if (arg === "--help" || arg === "-h") {
    options.help = true;
    return true;
  }
  if (arg === "--dry-run") {
    options.dryRun = true;
    return true;
  }
  if (arg === "--allow-non-local-target") {
    options.allowNonLocalTarget = true;
    return true;
  }
  return false;
}

function applyValueFlag(options: SanitizeCliOptions, arg: string): boolean {
  if (arg.startsWith("--collections=")) {
    options.collections = parseCollectionsFlag(arg.slice("--collections=".length));
    return true;
  }
  if (arg.startsWith("--target-uri=")) {
    options.targetUri = arg.slice("--target-uri=".length);
    return true;
  }
  if (arg.startsWith("--target-db=")) {
    options.targetDbName = arg.slice("--target-db=".length);
    return true;
  }
  if (arg.startsWith("--batch-size=")) {
    options.batchSize = parseBatchSizeFlag(arg);
    return true;
  }
  return false;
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
    if (applyBooleanFlag(options, arg) || applyValueFlag(options, arg)) {
      continue;
    }
    throw new Error(`Unknown CLI argument: "${arg}". Pass --help to see supported options.`);
  }

  return options;
}
