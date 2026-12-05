import { parseSanitizeArgs, runLegacySanitize, SANITIZE_USAGE } from "../db/sanitize-legacy.js";

async function main() {
  const options = parseSanitizeArgs(process.argv.slice(2));

  if (options.help) {
    console.info(SANITIZE_USAGE);
    return;
  }

  const results = await runLegacySanitize(options);
  const totalTouched = results.reduce(
    (sum, item) => sum + (item.dryRun ? item.matchedCount : item.modifiedCount),
    0,
  );
  console.info(
    `Done: ${results.length} collections checked, ${totalTouched} documents ${options.dryRun ? "matched for sanitization" : "sanitized"}.`,
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("Legacy DB sanitization failed:", message);
  process.exit(1);
});
