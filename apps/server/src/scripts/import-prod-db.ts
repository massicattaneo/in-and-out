import { IMPORT_USAGE, parseImportArgs, runProdDbImport } from "../db/import-prod.js";

async function main() {
  const options = parseImportArgs(process.argv.slice(2));

  if (options.help) {
    console.info(IMPORT_USAGE);
    return;
  }

  const results = await runProdDbImport(options);
  const totalDocs = results.reduce(
    (sum, item) => sum + (item.dryRun ? item.sourceCount : item.insertedCount),
    0,
  );
  console.info(
    `Done: ${results.length} collections processed, ${totalDocs} total documents ${options.dryRun ? "counted" : "imported"}.`,
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("Production DB import failed:", message);
  process.exit(1);
});
