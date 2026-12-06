import {
  parseTranslateArgs,
  runProductsTranslation,
  TRANSLATE_PRODUCTS_USAGE,
} from "../db/translate-products.js";

async function main() {
  const options = parseTranslateArgs(process.argv.slice(2));

  if (options.help) {
    console.info(TRANSLATE_PRODUCTS_USAGE);
    return;
  }

  const result = await runProductsTranslation(options);
  console.info(
    `Done: ${result.totalCount} products scanned, ${result.dryRun ? result.matchedCount : result.modifiedCount}/${result.matchedCount} ${result.dryRun ? "would be updated" : "updated"}, ${result.skippedCount} skipped, ${result.missingIds.length} missing (${result.durationMs}ms).`,
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("Products translation update failed:", message);
  process.exit(1);
});
