import { loadServerEnv } from "../config/env.js";
import { connectMongo } from "../db/mongo.js";
import { runMongoFtpBackup } from "../jobs/mongoFtpBackup.js";

const USAGE = `Usage: pnpm --filter @in-and-out/server db:backup:ftp [options]

Exports all MongoDB collections to a compressed EJSON NDJSON .zip archive
and uploads it atomically to the configured FTP server (with retention cleanup).

Options:
  --dry-run       Build the backup .zip locally and report size without uploading to FTP
  --help, -h      Show this help message
`;

async function main() {
  const args = new Set(process.argv.slice(2));
  if (args.has("--help") || args.has("-h")) {
    console.info(USAGE);
    return;
  }
  const dryRun = args.has("--dry-run");

  const env = loadServerEnv();
  if (!env.ftpBackup && !dryRun) {
    throw new Error(
      "FTP credentials are not configured (set FTP_HOST, FTP_USER, FTP_PASS in .env.local)",
    );
  }

  const { client, db } = await connectMongo(env.mongoUri, env.mongoDbName);
  try {
    const result = await runMongoFtpBackup({
      db,
      ftp: env.ftpBackup ?? {
        host: "dry-run",
        port: 21,
        user: "dry-run",
        password: "",
        secure: false,
        remoteDir: "mongo-backup",
        retentionDays: 14,
        monthlyRetentionMonths: 6,
      },
      dryRun,
    });

    const mb = (result.zipBytes / (1024 * 1024)).toFixed(2);
    console.info(
      `Done in ${(result.durationMs / 1000).toFixed(2)}s: ${result.fileName} (${mb} MB, ${result.collectionsCount} collections, ${result.totalDocuments} docs${result.dryRun ? ", DRY RUN" : `, deleted ${result.deletedFiles.length} old backups`}).`,
    );
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("MongoDB FTP backup failed:", message);
  process.exit(1);
});
