import path from "node:path";
import { maskMongoUri, resolveProdMongoUri, resolveTargetMongoUri } from "./import-prod.js";
import { connectMongo } from "./mongo.js";
import { restoreMongoBackupZip } from "./migrateProd/backupRestore.js";
import {
  assertSafeMigrationConfig,
  parseMigrateProdArgs,
  resolveRequiredDatabaseTargets,
} from "./migrateProd/cliOptions.js";
import {
  formatBackupTimestamp,
  runBackupStep,
  runPullStep,
  runPushStep,
} from "./migrateProd/collectionSync.js";
import { runLocalMigrateStep } from "./migrateProd/localMigrations.js";
import {
  MIGRATE_PROD_USAGE,
  MIGRATION_STEPS,
  type BackupStepResult,
  type MigrateProdCliOptions,
  type MigrateProdResult,
  type MigrationStep,
  type RestoreCollectionResult,
  type WorkflowStep,
} from "./migrateProd/migrationTypes.js";

export {
  assertSafeMigrationConfig,
  MIGRATE_PROD_USAGE,
  MIGRATION_STEPS,
  parseMigrateProdArgs,
  restoreMongoBackupZip,
  runBackupStep,
  runLocalMigrateStep,
  runPullStep,
  runPushStep,
};
export type {
  BackupStepResult,
  MigrateProdCliOptions,
  MigrateProdResult,
  MigrationStep,
  RestoreCollectionResult,
  WorkflowStep,
};

interface ResolvedWorkflowContext {
  options: MigrateProdCliOptions;
  env: NodeJS.ProcessEnv;
  prodUri?: string;
  localUri?: string;
  localDbName?: string;
}

async function executeBackupPhase(
  ctx: ResolvedWorkflowContext,
  result: MigrateProdResult,
): Promise<boolean> {
  if (!ctx.options.steps.includes("backup") || !ctx.prodUri) {
    return false;
  }

  const outputPath =
    ctx.options.backupFile ??
    path.join(ctx.options.backupDir, `prod-backup-${formatBackupTimestamp(Date.now())}.zip`);
  result.backup = await runBackupStep({
    prodUri: ctx.prodUri,
    prodDbName: ctx.options.prodDbName,
    outputPath,
    dryRun: ctx.options.dryRun,
  });
  result.executedSteps.push("backup");
  return true;
}

async function executePullPhase(
  ctx: ResolvedWorkflowContext,
  result: MigrateProdResult,
): Promise<void> {
  if (!ctx.options.steps.includes("pull") || !ctx.prodUri || !ctx.localUri) {
    return;
  }

  result.pull = await runPullStep({
    prodUri: ctx.prodUri,
    prodDbName: ctx.options.prodDbName,
    localUri: ctx.localUri,
    localDbName: ctx.localDbName,
    collections: ctx.options.collections,
    exclude: ctx.options.exclude,
    cleanLocal: ctx.options.cleanLocal,
    batchSize: ctx.options.batchSize,
    dryRun: ctx.options.dryRun,
  });
  result.executedSteps.push("pull");
}

async function executeLocalMigratePhase(
  ctx: ResolvedWorkflowContext,
  result: MigrateProdResult,
): Promise<void> {
  if (!ctx.options.steps.includes("migrate") || !ctx.localUri) {
    return;
  }

  await runLocalMigrateStep({
    localUri: ctx.localUri,
    localDbName: ctx.localDbName,
    dryRun: ctx.options.dryRun,
    forceTranslations: ctx.options.forceTranslations,
    batchSize: ctx.options.batchSize,
    statsBatchSize: ctx.options.statsBatchSize,
    holidayYears: ctx.options.holidayYears,
    env: ctx.env,
  });
  result.executedSteps.push("migrate");
}

async function executePushPhase(
  ctx: ResolvedWorkflowContext,
  result: MigrateProdResult,
  backupDoneInThisRun: boolean,
): Promise<void> {
  if (!ctx.options.steps.includes("push") || !ctx.localUri || !ctx.prodUri) {
    return;
  }

  if (!backupDoneInThisRun && !ctx.options.skipPrePushBackup) {
    const prePushPath =
      ctx.options.backupFile ??
      path.join(ctx.options.backupDir, `prod-pre-push-${formatBackupTimestamp(Date.now())}.zip`);
    console.info("[4/4 push] Taking automatic pre-push safety backup of production...");
    result.backup = await runBackupStep({
      prodUri: ctx.prodUri,
      prodDbName: ctx.options.prodDbName,
      outputPath: prePushPath,
      dryRun: ctx.options.dryRun,
    });
  }

  result.push = await runPushStep({
    localUri: ctx.localUri,
    localDbName: ctx.localDbName,
    prodUri: ctx.prodUri,
    prodDbName: ctx.options.prodDbName,
    collections: ctx.options.collections,
    exclude: ctx.options.exclude,
    batchSize: ctx.options.batchSize,
    dryRun: ctx.options.dryRun,
  });
  result.executedSteps.push("push");
}

async function executeRestorePhase(
  ctx: ResolvedWorkflowContext,
  result: MigrateProdResult,
): Promise<void> {
  if (!ctx.options.steps.includes("restore") || !ctx.options.restoreFile) {
    return;
  }

  const isProdTarget = ctx.options.restoreTarget === "prod";
  const targetUri = isProdTarget ? ctx.prodUri! : ctx.localUri!;
  const targetDbName = isProdTarget ? ctx.options.prodDbName : ctx.localDbName;

  const conn = await connectMongo(targetUri, targetDbName);
  try {
    result.restore = await restoreMongoBackupZip({
      zipPath: ctx.options.restoreFile,
      getCollection: (name) => conn.db.collection(name),
      collections: ctx.options.collections,
      exclude: ctx.options.exclude,
      batchSize: ctx.options.batchSize,
      dryRun: ctx.options.dryRun,
    });
    for (const item of result.restore) {
      console.info(
        `[restore] ${item.collection}: ${item.dryRun ? `${item.sourceCount} docs (dry-run)` : `${item.insertedCount}/${item.sourceCount} docs restored`}`,
      );
    }
  } finally {
    await conn.client.close();
  }
  result.executedSteps.push("restore");
}

/** Runs the configured MongoDB migration workflow steps in order. */
export async function runProdMigrationWorkflow(
  options: MigrateProdCliOptions,
  env: NodeJS.ProcessEnv = process.env,
): Promise<MigrateProdResult> {
  const { needsProd, needsLocal } = resolveRequiredDatabaseTargets(options);
  const prodUri = needsProd ? resolveProdMongoUri(env, options.prodUri) : undefined;
  const localUri = needsLocal ? resolveTargetMongoUri(env, options.localUri) : undefined;

  assertSafeMigrationConfig({ options, prodUri, localUri });

  if (prodUri) console.info(`Prod DB:  ${maskMongoUri(prodUri)}`);
  if (localUri) console.info(`Local DB: ${maskMongoUri(localUri)}`);
  console.info(`Steps:    ${options.steps.join(" -> ")}${options.dryRun ? " (DRY RUN)" : ""}`);

  const ctx: ResolvedWorkflowContext = {
    options,
    env,
    prodUri,
    localUri,
    localDbName: options.localDbName ?? env.MONGODB_DB_NAME,
  };
  const result: MigrateProdResult = { executedSteps: [] };

  const backupDoneInThisRun = await executeBackupPhase(ctx, result);
  await executePullPhase(ctx, result);
  await executeLocalMigratePhase(ctx, result);
  await executePushPhase(ctx, result, backupDoneInThisRun);
  await executeRestorePhase(ctx, result);

  return result;
}
