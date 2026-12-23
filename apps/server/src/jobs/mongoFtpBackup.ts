import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { trimSlashes } from "@in-and-out/domain";
import { Client as BasicFtpClient } from "basic-ftp";
import JSZip from "jszip";
import { BSON, type Db } from "mongodb";
import type { AuthMailer } from "../auth/mailer.js";
import { getMadridDateParts } from "../repositories/booking.js";
import type { JobLogger } from "./dailyScheduler.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const BACKUP_FILE_REGEX = /^mongo-backup-(\d{4}-\d{2}-\d{2})\.zip$/;
const DEFAULT_FTP_TIMEOUT_MS = 60_000;

export interface FtpBackupConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  secure: boolean | "implicit";
  remoteDir: string;
  retentionDays: number;
  monthlyRetentionMonths: number;
}

export interface FtpBackupTransport {
  uploadAtomic: (localPath: string, remoteDir: string, fileName: string) => Promise<void>;
  listFiles: (remoteDir: string) => Promise<string[]>;
  removeFile: (remoteDir: string, fileName: string) => Promise<void>;
  close: () => void;
}

export interface RunMongoFtpBackupOptions {
  db: Db;
  ftp?: FtpBackupConfig;
  mailer?: AuthMailer;
  webmasterEmail?: string;
  logger?: JobLogger;
  nowMs?: number;
  dryRun?: boolean;
  /** Optional custom transport for unit tests. */
  createTransport?: (config: FtpBackupConfig) => Promise<FtpBackupTransport>;
}

export interface RunMongoFtpBackupResult {
  skipped: boolean;
  dryRun: boolean;
  fileName: string;
  collectionsCount: number;
  totalDocuments: number;
  zipBytes: number;
  deletedFiles: string[];
  durationMs: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseDateStrToUtcMs(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

/**
 * Pure retention policy: keeps backups within `retentionDays`, keeps 1st-of-month
 * snapshots within `monthlyRetentionMonths`, and never deletes `todayFileName`
 * or unrelated filenames.
 */
export function selectExpiredBackupFiles(params: {
  fileNames: readonly string[];
  todayDateStr: string;
  todayFileName: string;
  retentionDays: number;
  monthlyRetentionMonths: number;
}): string[] {
  const todayUtcMs = parseDateStrToUtcMs(params.todayDateStr);
  const dailyCutoffMs = todayUtcMs - Math.max(1, params.retentionDays) * DAY_MS;
  const monthlyCutoffMs = todayUtcMs - Math.max(0, params.monthlyRetentionMonths) * 31 * DAY_MS;

  const toDelete: string[] = [];
  for (const name of params.fileNames) {
    if (name === params.todayFileName) continue;
    const match = BACKUP_FILE_REGEX.exec(name);
    if (!match) continue;
    const fileDateStr = match[1]!;
    const fileUtcMs = parseDateStrToUtcMs(fileDateStr);
    if (!Number.isFinite(fileUtcMs)) continue;

    if (fileUtcMs >= dailyCutoffMs) {
      continue;
    }

    const isFirstOfMonth = fileDateStr.endsWith("-01");
    if (isFirstOfMonth && params.monthlyRetentionMonths > 0 && fileUtcMs >= monthlyCutoffMs) {
      continue;
    }

    toDelete.push(name);
  }

  return toDelete.sort((a, b) => a.localeCompare(b));
}

async function createBasicFtpTransport(config: FtpBackupConfig): Promise<FtpBackupTransport> {
  const client = new BasicFtpClient(DEFAULT_FTP_TIMEOUT_MS);
  await client.access({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    secure: config.secure,
  });

  const cleanDir = trimSlashes(config.remoteDir);

  return {
    async uploadAtomic(localPath, remoteDir, fileName) {
      const targetDir = trimSlashes(remoteDir) || cleanDir;
      if (targetDir) {
        await client.ensureDir(`/${targetDir}`);
      }
      const tempName = `${fileName}.tmp`;
      await client.uploadFrom(localPath, tempName);
      await client.rename(tempName, fileName);
    },
    async listFiles(remoteDir) {
      const targetDir = trimSlashes(remoteDir) || cleanDir;
      const entries = await client.list(targetDir ? `/${targetDir}` : "/");
      return entries.map((e) => e.name);
    },
    async removeFile(remoteDir, fileName) {
      const targetDir = trimSlashes(remoteDir) || cleanDir;
      const fullPath = targetDir ? `/${targetDir}/${fileName}` : `/${fileName}`;
      await client.remove(fullPath);
    },
    close() {
      client.close();
    },
  };
}

/** Exports all non-system MongoDB collections into an EJSON NDJSON `.zip` archive on disk. */
export async function createMongoBackupZip(params: {
  db: Db;
  outputPath: string;
  nowMs: number;
}): Promise<{ collectionsCount: number; totalDocuments: number; zipBytes: number }> {
  const { db, outputPath, nowMs } = params;
  const rawCollections = await db.listCollections({}, { nameOnly: true }).toArray();
  const collectionNames = rawCollections
    .map((c) => c.name)
    .filter((name) => Boolean(name) && !name.startsWith("system."))
    .sort((a, b) => a.localeCompare(b));

  const zip = new JSZip();
  const manifestCollections: Array<{ name: string; count: number }> = [];
  let totalDocuments = 0;

  for (const name of collectionNames) {
    const lines: string[] = [];
    const cursor = db.collection(name).find({});
    for await (const doc of cursor) {
      lines.push(BSON.EJSON.stringify(doc, { relaxed: false }));
    }
    const count = lines.length;
    totalDocuments += count;
    manifestCollections.push({ name, count });
    zip.file(`${name}.ndjson`, lines.join("\n"));
  }

  zip.file(
    "manifest.json",
    JSON.stringify(
      {
        format: "ejson-ndjson-v1",
        dbName: db.databaseName,
        createdAt: new Date(nowMs).toISOString(),
        collections: manifestCollections,
        totalDocuments,
      },
      null,
      2,
    ),
  );

  const zipBuffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  await writeFile(outputPath, zipBuffer);
  const fileStat = await stat(outputPath);

  return {
    collectionsCount: collectionNames.length,
    totalDocuments,
    zipBytes: fileStat.size,
  };
}

function buildSkippedBackupResult(
  fileName: string,
  dryRun: boolean,
  startedAt: number,
): RunMongoFtpBackupResult {
  return {
    skipped: true,
    dryRun,
    fileName,
    collectionsCount: 0,
    totalDocuments: 0,
    zipBytes: 0,
    deletedFiles: [],
    durationMs: Date.now() - startedAt,
  };
}

async function pruneExpiredRemoteBackups(params: {
  transport: FtpBackupTransport;
  ftp: FtpBackupConfig;
  dateStr: string;
  fileName: string;
  logger?: JobLogger;
}): Promise<string[]> {
  const { transport, ftp, dateStr, fileName, logger } = params;
  const deletedFiles: string[] = [];

  try {
    const remoteFiles = await transport.listFiles(ftp.remoteDir);
    const expired = selectExpiredBackupFiles({
      fileNames: remoteFiles,
      todayDateStr: dateStr,
      todayFileName: fileName,
      retentionDays: ftp.retentionDays,
      monthlyRetentionMonths: ftp.monthlyRetentionMonths,
    });
    for (const oldFile of expired) {
      await transport.removeFile(ftp.remoteDir, oldFile);
      deletedFiles.push(oldFile);
    }
  } catch (cleanupErr) {
    logger?.warn(
      { err: cleanupErr, remoteDir: ftp.remoteDir },
      "MongoDB FTP backup uploaded, but retention cleanup failed",
    );
  }

  return deletedFiles;
}

async function uploadAndPruneRemoteBackup(params: {
  ftp: FtpBackupConfig;
  createTransport: (config: FtpBackupConfig) => Promise<FtpBackupTransport>;
  localZipPath: string;
  dateStr: string;
  fileName: string;
  logger?: JobLogger;
}): Promise<string[]> {
  const { ftp, createTransport, localZipPath, dateStr, fileName, logger } = params;
  const transport = await createTransport(ftp);
  try {
    await transport.uploadAtomic(localZipPath, ftp.remoteDir, fileName);
    // Retention cleanup runs only after today's upload succeeded.
    return await pruneExpiredRemoteBackups({ transport, ftp, dateStr, fileName, logger });
  } finally {
    transport.close();
  }
}

async function notifyBackupFailure(params: {
  err: unknown;
  fileName: string;
  mailer?: AuthMailer;
  webmasterEmail?: string;
  logger?: JobLogger;
}): Promise<void> {
  const { err, fileName, mailer, webmasterEmail, logger } = params;
  const message = err instanceof Error ? err.message : String(err);
  logger?.error({ err, fileName }, "MongoDB FTP backup failed");

  if (!mailer || !webmasterEmail) return;

  await mailer
    .sendEmail({
      to: webmasterEmail,
      subject: `[MongoDB Backup FAILED] ${fileName}`,
      text: `Automatic MongoDB FTP backup (${fileName}) failed:\n\n${message}`,
      html: `<p>Automatic MongoDB FTP backup (<strong>${escapeHtml(fileName)}</strong>) failed:</p><pre>${escapeHtml(message)}</pre>`,
    })
    .catch(() => {});
}

/**
 * Daily 02:00 Europe/Madrid job: dumps all MongoDB collections to a compressed EJSON `.zip`,
 * uploads it atomically to FTP, applies daily + monthly retention cleanup, and alerts
 * `webmasterEmail` on failure.
 */
export async function runMongoFtpBackup(
  options: RunMongoFtpBackupOptions,
): Promise<RunMongoFtpBackupResult> {
  const { db, ftp, mailer, webmasterEmail, logger, dryRun = false } = options;
  const createTransport = options.createTransport ?? createBasicFtpTransport;
  const startedAt = Date.now();
  const nowMs = options.nowMs ?? startedAt;
  const dateStr = getMadridDateParts(nowMs).dateStr;
  const fileName = `mongo-backup-${dateStr}.zip`;

  if (!ftp) {
    logger?.info({}, "MongoDB FTP backup skipped: FTP credentials are not configured");
    return buildSkippedBackupResult(fileName, dryRun, startedAt);
  }

  const tmpDir = await mkdtemp(path.join(tmpdir(), "inout-mongo-backup-"));
  const localZipPath = path.join(tmpDir, fileName);

  try {
    const dumpStats = await createMongoBackupZip({ db, outputPath: localZipPath, nowMs });
    const deletedFiles = dryRun
      ? []
      : await uploadAndPruneRemoteBackup({
          ftp,
          createTransport,
          localZipPath,
          dateStr,
          fileName,
          logger,
        });

    const durationMs = Date.now() - startedAt;
    logger?.info(
      { fileName, ...dumpStats, deletedFiles: deletedFiles.length, dryRun, durationMs },
      "MongoDB FTP backup completed",
    );

    return { skipped: false, dryRun, fileName, ...dumpStats, deletedFiles, durationMs };
  } catch (err) {
    await notifyBackupFailure({ err, fileName, mailer, webmasterEmail, logger });
    throw err;
  } finally {
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
