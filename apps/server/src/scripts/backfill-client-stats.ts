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

function parseArgs(argv: string[]) {
  let dryRun = false;
  let batchSize = 200;
  let limit: number | undefined;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--batch-size") {
      const next = Number(argv[i + 1]);
      if (Number.isInteger(next) && next > 0) {
        batchSize = next;
        i += 1;
      }
    } else if (arg.startsWith("--batch-size=")) {
      const next = Number(arg.slice("--batch-size=".length));
      if (Number.isInteger(next) && next > 0) batchSize = next;
    } else if (arg === "--limit") {
      const next = Number(argv[i + 1]);
      if (Number.isInteger(next) && next > 0) {
        limit = next;
        i += 1;
      }
    } else if (arg.startsWith("--limit=")) {
      const next = Number(arg.slice("--limit=".length));
      if (Number.isInteger(next) && next > 0) limit = next;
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
