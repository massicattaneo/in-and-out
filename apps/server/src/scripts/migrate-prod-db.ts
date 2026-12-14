import {
  MIGRATE_PROD_USAGE,
  parseMigrateProdArgs,
  runProdMigrationWorkflow,
} from "../db/migrate-prod.js";

async function main() {
  const options = parseMigrateProdArgs(process.argv.slice(2));

  if (options.help) {
    console.info(MIGRATE_PROD_USAGE);
    return;
  }

  const result = await runProdMigrationWorkflow(options);
  console.info(`Done. Executed steps: ${result.executedSteps.join(" -> ")}.`);

  if (
    !options.steps.includes("push") &&
    !options.steps.includes("restore") &&
    result.executedSteps.includes("migrate")
  ) {
    console.info(
      "\nNext step: verify the migrated local database, then push to production with:\n" +
        "  pnpm db:migrate:prod -- --step=push --confirm-push-to-prod",
    );
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("Production DB migration failed:", message);
  process.exit(1);
});
