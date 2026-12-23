import { loadServerEnv } from "../config/env.js";
import { connectMongo } from "../db/mongo.js";
import { backfillAllClientStats } from "../jobs/clientStats.js";

const USAGE = `Usage: pnpm --filter @in-and-out/server db:backfill:client-stats [options]

Recomputes lastVisited, lastVisitedCenterIndex, and stats on MongoDB \`users\`
for all historical clients with bookings, cash records, or bonus transactions.

Options:
  --dry-run             Compute stats without writing to MongoDB
  --batch-size <n>      Number of clients per batch (default: 200)
  --limit <n>           Process at most <n> clients (useful for testing)
  --help, -h            Show this help message
`;

function parsePositiveInteger(raw: string | undefined): number | undefined {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : undefined;
}

function readPositiveIntegerFlag(
  argv: string[],
  index: number,
  flag: string,
): { value: number; nextIndex: number } | undefined {
  const arg = argv[index]!;
  if (arg === flag) {
    const value = parsePositiveInteger(argv[index + 1]);
    return value !== undefined ? { value, nextIndex: index + 1 } : undefined;
  }

  const prefix = `${flag}=`;
  if (arg.startsWith(prefix)) {
    const value = parsePositiveInteger(arg.slice(prefix.length));
    return value !== undefined ? { value, nextIndex: index } : undefined;
  }

  return undefined;
}

function parseArgs(argv: string[]) {
  let dryRun = false;
  let batchSize = 200;
  let limit: number | undefined;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      help = true;
      continue;
    }
    const batchOption = readPositiveIntegerFlag(argv, i, "--batch-size");
    if (batchOption) {
      batchSize = batchOption.value;
      i = batchOption.nextIndex;
      continue;
    }
    const limitOption = readPositiveIntegerFlag(argv, i, "--limit");
    if (limitOption) {
      limit = limitOption.value;
      i = limitOption.nextIndex;
    }
  }

  return { dryRun, batchSize, limit, help };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.info(USAGE);
    return;
  }

  const env = loadServerEnv();
  const { client, db } = await connectMongo(env.mongoUri, env.mongoDbName);

  try {
    console.info(
      `Starting client stats backfill (${options.dryRun ? "DRY RUN" : "WRITE MODE"}, batchSize=${options.batchSize}${options.limit ? `, limit=${options.limit}` : ""})...`,
    );

    const result = await backfillAllClientStats({
      db,
      dryRun: options.dryRun,
      batchSize: options.batchSize,
      limit: options.limit,
      onProgress({ batchIndex, processed, total, updated }) {
        console.info(
          `[batch ${batchIndex}] processed ${processed}/${total} (${updated} ${options.dryRun ? "would update" : "updated"})`,
        );
      },
    });

    console.info(
      `Done in ${(result.durationMs / 1000).toFixed(2)}s: ${result.clientsProcessed}/${result.totalCandidates} clients processed, ${result.clientsUpdated} ${result.dryRun ? "would be updated" : "updated"}.`,
    );
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("Client stats backfill failed:", message);
  process.exit(1);
});
