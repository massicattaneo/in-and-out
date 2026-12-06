import {
  parseTranslateArgs,
  runBeautyPartiesTranslation,
  TRANSLATE_BEAUTY_PARTIES_USAGE,
} from "../db/translate-beauty-parties.js";

async function main() {
  const options = parseTranslateArgs(process.argv.slice(2));

  if (options.help) {
    console.info(TRANSLATE_BEAUTY_PARTIES_USAGE);
    return;
  }

  const result = await runBeautyPartiesTranslation(options);
  console.info(
    `Done: ${result.totalCount} beauty parties scanned, ${result.dryRun ? result.matchedCount : result.modifiedCount}/${result.matchedCount} ${result.dryRun ? "would be updated" : "updated"}, ${result.skippedCount} skipped, ${result.missingIds.length} missing (${result.durationMs}ms).`,
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("Beauty parties translation update failed:", message);
  process.exit(1);
});
