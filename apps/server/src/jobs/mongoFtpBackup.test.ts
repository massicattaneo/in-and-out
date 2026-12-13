import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { BSON, ObjectId, type Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";
import { madridLocalToUtcMs } from "../repositories/booking.js";
import {
  runMongoFtpBackup,
  selectExpiredBackupFiles,
  type FtpBackupConfig,
  type FtpBackupTransport,
} from "./mongoFtpBackup.js";

function createMockDb(collections: Record<string, Array<Record<string, unknown>>>): Db {
  const names = Object.keys(collections);
  return {
    databaseName: "in_and_out_test",
    listCollections() {
      return {
        toArray: async () => names.map((name) => ({ name })),
      };
    },
    collection(name: string) {
      const docs = collections[name] ?? [];
      return {
        find() {
          return {
            async *[Symbol.asyncIterator]() {
              for (const doc of docs) {
                yield doc;
              }
            },
          };
        },
      };
    },
  } as unknown as Db;
}

const TEST_FTP: FtpBackupConfig = {
  host: "ftp.example.com",
  port: 21,
  user: "backup",
  password: "secret",
  secure: false,
  remoteDir: "mongo-backup",
  retentionDays: 14,
  monthlyRetentionMonths: 6,
};

describe("selectExpiredBackupFiles", () => {
  it("keeps daily window + recent 1st-of-month snapshots, ignores unrelated files, deletes expired", () => {
    const expired = selectExpiredBackupFiles({
      todayDateStr: "2026-06-15",
      todayFileName: "mongo-backup-2026-06-15.zip",
      retentionDays: 14,
      monthlyRetentionMonths: 6,
      fileNames: [
        "mongo-backup-2026-06-15.zip", // today -> keep
        "mongo-backup-2026-06-02.zip", // 13 days ago -> keep
        "mongo-backup-2026-06-01.zip", // 14 days ago -> keep
        "mongo-backup-2026-05-20.zip", // 26 days ago, not 1st -> delete
        "mongo-backup-2026-03-01.zip", // 1st of month, ~3.5 months ago -> keep
        "mongo-backup-2025-10-01.zip", // 1st of month, > 6 months ago -> delete
        "notes.txt", // unrelated -> keep
      ],
    });

    expect(expired).toEqual([
      "mongo-backup-2025-10-01.zip",
      "mongo-backup-2026-05-20.zip",
    ]);
  });
});

describe("runMongoFtpBackup", () => {
  const NOW = madridLocalToUtcMs("2026-06-15", 2);

  it("skips cleanly when FTP config is missing", async () => {
    const db = createMockDb({});
    const result = await runMongoFtpBackup({ db, nowMs: NOW });

    expect(result.skipped).toBe(true);
    expect(result.fileName).toBe("mongo-backup-2026-06-15.zip");
  });

  it("dumps non-system collections as EJSON NDJSON zip, uploads atomically, and cleans expired backups", async () => {
    const userId = new ObjectId();
    const createdAt = new Date("2026-06-01T10:00:00.000Z");
    const db = createMockDb({
      users: [{ _id: userId, name: "Ana", createdAt }],
      orders: [{ _id: new ObjectId(), amount: 4500 }],
      "system.views": [{ _id: "ignored" }],
    });

    let uploadedBytes: Buffer | null = null;
    let uploadedFileName = "";
    const removed: string[] = [];
    const closeSpy = vi.fn();

    const transport: FtpBackupTransport = {
      async uploadAtomic(localPath, _remoteDir, fileName) {
        uploadedBytes = await readFile(localPath);
        uploadedFileName = fileName;
      },
      async listFiles() {
        return [
          "mongo-backup-2026-06-15.zip",
          "mongo-backup-2026-05-01.zip", // 1st of month -> keep
          "mongo-backup-2026-05-10.zip", // expired daily -> delete
        ];
      },
      async removeFile(_remoteDir, fileName) {
        removed.push(fileName);
      },
      close: closeSpy,
    };

    const result = await runMongoFtpBackup({
      db,
      ftp: TEST_FTP,
      nowMs: NOW,
      createTransport: async () => transport,
    });

    expect(result.skipped).toBe(false);
    expect(result.fileName).toBe("mongo-backup-2026-06-15.zip");
    expect(uploadedFileName).toBe("mongo-backup-2026-06-15.zip");
    expect(result.collectionsCount).toBe(2);
    expect(result.totalDocuments).toBe(2);
    expect(result.zipBytes).toBeGreaterThan(0);
    expect(result.deletedFiles).toEqual(["mongo-backup-2026-05-10.zip"]);
    expect(removed).toEqual(["mongo-backup-2026-05-10.zip"]);
    expect(closeSpy).toHaveBeenCalledTimes(1);

    // Inspect uploaded zip archive contents and verify EJSON fidelity
    const zip = await JSZip.loadAsync(uploadedBytes!);
    expect(Object.keys(zip.files).sort()).toEqual([
      "manifest.json",
      "orders.ndjson",
      "users.ndjson",
    ]);
    const manifest = JSON.parse(await zip.file("manifest.json")!.async("string"));
    expect(manifest.format).toBe("ejson-ndjson-v1");
    expect(manifest.totalDocuments).toBe(2);

    const userLine = (await zip.file("users.ndjson")!.async("string")).trim();
    const parsedUser = BSON.EJSON.parse(userLine) as {
      _id: ObjectId;
      name: string;
      createdAt: Date;
    };
    expect(parsedUser._id).toBeInstanceOf(ObjectId);
    expect(parsedUser._id.toHexString()).toBe(userId.toHexString());
    expect(parsedUser.createdAt).toBeInstanceOf(Date);
    expect(parsedUser.createdAt.toISOString()).toBe(createdAt.toISOString());
  });

  it("emails webmaster alert and rethrows when FTP upload fails", async () => {
    const db = createMockDb({ users: [{ _id: new ObjectId() }] });
    const sent: SendEmailPayload[] = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: vi.fn(async (payload: SendEmailPayload) => {
        sent.push(payload);
      }),
    };
    const closeSpy = vi.fn();

    await expect(
      runMongoFtpBackup({
        db,
        ftp: TEST_FTP,
        mailer,
        webmasterEmail: "admin@inandoutbelleza.es",
        nowMs: NOW,
        createTransport: async () => ({
          async uploadAtomic() {
            throw new Error("530 Login authentication failed");
          },
          async listFiles() {
            return [];
          },
          async removeFile() {},
          close: closeSpy,
        }),
      }),
    ).rejects.toThrow("530 Login authentication failed");

    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe("admin@inandoutbelleza.es");
    expect(sent[0]?.subject).toContain("FAILED");
  });
});
