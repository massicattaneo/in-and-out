import {
  parseTranslateArgs,
  runBonusesTranslation,
  TRANSLATE_BONUSES_USAGE,
} from "../db/translate-bonuses.js";

async function main() {
  const options = parseTranslateArgs(process.argv.slice(2));

  if (options.help) {
    console.info(TRANSLATE_BONUSES_USAGE);
    return;
  }

  const result = await runBonusesTranslation(options);
  console.info(
    `Done: ${result.totalCount} bonus cards scanned, ${result.dryRun ? result.matchedCount : result.modifiedCount}/${result.matchedCount} ${result.dryRun ? "would be updated" : "updated"}, ${result.skippedCount} skipped, ${result.missingIds.length} missing (${result.durationMs}ms).`,
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("Bonuses translation update failed:", message);
  process.exit(1);
});
