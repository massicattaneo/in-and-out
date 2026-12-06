import {
  parseTranslateArgs,
  runTreatmentsTranslation,
  TRANSLATE_TREATMENTS_USAGE,
} from "../db/translate-treatments.js";

async function main() {
  const options = parseTranslateArgs(process.argv.slice(2));

  if (options.help) {
    console.info(TRANSLATE_TREATMENTS_USAGE);
    return;
  }

  const result = await runTreatmentsTranslation(options);
  console.info(
    `Done: ${result.totalCount} treatments scanned, ${result.dryRun ? result.matchedCount : result.modifiedCount}/${result.matchedCount} ${result.dryRun ? "would be updated" : "updated"}, ${result.skippedCount} skipped, ${result.missingIds.length} missing (${result.durationMs}ms).`,
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("Treatments translation update failed:", message);
  process.exit(1);
});
