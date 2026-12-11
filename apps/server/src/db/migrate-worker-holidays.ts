import { getAdminMadridParts } from "@in-and-out/domain";
import { importLegacyWorkerHolidays } from "../repositories/adminWorkerHolidays.js";
import { connectMongo } from "./mongo.js";

function parseYearArg(argv: readonly string[]): number {
  const yearFlagIndex = argv.findIndex((arg) => arg === "--year" || arg === "-y");
  if (yearFlagIndex !== -1) {
    const raw = argv[yearFlagIndex + 1];
    const parsed = Number(raw);
    if (Number.isInteger(parsed) && parsed >= 2000 && parsed <= 2100) {
      return parsed;
    }
    throw new Error(`Invalid --year value: "${raw ?? ""}"`);
  }
  return getAdminMadridParts(Date.now()).year;
}

async function main() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error("MONGODB_URI is required to run migrate-worker-holidays");
  }
  const dbName = process.env.MONGODB_DB_NAME?.trim() || undefined;
  const year = parseYearArg(process.argv.slice(2));

  const { client, db } = await connectMongo(uri, dbName);
  try {
    const result = await importLegacyWorkerHolidays(db, {
      year,
      createdBy: "cli:migrate-worker-holidays",
    });
    console.info(
      `[migrate-worker-holidays] Year ${result.year}: inserted=${result.insertedCount}, skipped=${result.skippedCount}`,
    );
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("Worker holidays migration failed:", message);
  process.exit(1);
});
