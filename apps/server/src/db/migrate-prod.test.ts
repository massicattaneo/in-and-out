import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { BSON, ObjectId, type Db, type Document } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import type { CollectionLike } from "./import-prod.js";
import {
  DEPRECATED_LEGACY_COLLECTIONS,
  dropDeprecatedProdCollections,
  listCopyableCollections,
} from "./migrateProd/collectionSync.js";
import {
  assertSafeMigrationConfig,
  parseMigrateProdArgs,
  restoreMongoBackupZip,
} from "./migrate-prod.js";

function createMockCollection(initialDocs: Document[] = []): {
  col: CollectionLike;
  stored: Document[];
  deleteMany: ReturnType<typeof vi.fn>;
} {
  let stored = [...initialDocs];
  const deleteMany = vi.fn(async () => {
    stored = [];
    return { acknowledged: true };
  });

  const col: CollectionLike = {
    countDocuments: async () => stored.length,
    find: () => ({
      batchSize: () => ({
        async *[Symbol.asyncIterator]() {
          for (const doc of stored) {
            yield doc;
          }
        },
      }),
    }),
    deleteMany,
    insertMany: async (docs) => {
      stored.push(...docs);
      return { acknowledged: true };
    },
  };

  return {
    col,
    get stored() {
      return stored;
    },
    deleteMany,
  };
}

describe("migrate-prod helpers", () => {
  it("defaults to safe steps (backup, pull, migrate) without pushing to prod", () => {
    const parsed = parseMigrateProdArgs([]);
    expect(parsed.steps).toEqual(["backup", "pull", "migrate"]);
    expect(parsed.confirmPushToProd).toBe(false);
    expect(parsed.cleanLocal).toBe(true);
    expect(parsed.dryRun).toBe(false);
  });

  it("expands --step=all to all 4 migration steps and parses extra flags", () => {
    const parsed = parseMigrateProdArgs([
      "--",
      "--step=all",
      "--confirm-push-to-prod",
      "--dry-run",
      "--holiday-years=2026,2027",
      "--exclude=bookings-logs,news",
      "--batch-size=500",
      "--stats-batch-size=100",
      "--no-clean-local",
    ]);

    expect(parsed.steps).toEqual(["backup", "pull", "migrate", "push"]);
    expect(parsed.confirmPushToProd).toBe(true);
    expect(parsed.dryRun).toBe(true);
    expect(parsed.holidayYears).toEqual([2026, 2027]);
    expect(parsed.exclude).toEqual(["bookings-logs", "news"]);
    expect(parsed.batchSize).toBe(500);
    expect(parsed.statsBatchSize).toBe(100);
    expect(parsed.cleanLocal).toBe(false);
  });

  it("rejects unknown steps and invalid arguments", () => {
    expect(() => parseMigrateProdArgs(["--step=drop-everything"])).toThrow(/Unknown step/);
    expect(() => parseMigrateProdArgs(["--holiday-years=1999"])).toThrow(/Invalid year/);
    expect(() => parseMigrateProdArgs(["--restore-target=staging"])).toThrow(
      /Invalid --restore-target/,
    );
  });

  it("refuses push to production without --confirm-push-to-prod unless dry-run", () => {
    const prodUri = "mongodb://user:pass@prod.evennode.com:27017/prod_db";
    const localUri = "mongodb://127.0.0.1:27017/in_and_out";

    const unsafeOptions = parseMigrateProdArgs(["--step=push"]);
    expect(() => assertSafeMigrationConfig({ options: unsafeOptions, prodUri, localUri })).toThrow(
      /--confirm-push-to-prod/,
    );

    const dryRunOptions = parseMigrateProdArgs(["--step=push", "--dry-run"]);
    expect(() =>
      assertSafeMigrationConfig({ options: dryRunOptions, prodUri, localUri }),
    ).not.toThrow();

    const confirmedOptions = parseMigrateProdArgs(["--step=push", "--confirm-push-to-prod"]);
    expect(() =>
      assertSafeMigrationConfig({ options: confirmedOptions, prodUri, localUri }),
    ).not.toThrow();
  });

  it("refuses identical prod/local URIs and non-local localUri", () => {
    const options = parseMigrateProdArgs(["--step=pull"]);
    expect(() =>
      assertSafeMigrationConfig({
        options,
        prodUri: "mongodb://127.0.0.1:27017/in_and_out",
        localUri: "mongodb://127.0.0.1:27017/in_and_out",
      }),
    ).toThrow(/identical/);

    expect(() =>
      assertSafeMigrationConfig({
        options,
        prodUri: "mongodb://user:pass@prod.evennode.com:27017/prod_db",
        localUri: "mongodb://user:pass@remote.example.com:27017/other_db",
      }),
    ).toThrow(/non-local/);
  });

  it("requires --restore-file and prod confirmation when restoring to prod", () => {
    const missingFile = parseMigrateProdArgs(["--step=restore"]);
    expect(() =>
      assertSafeMigrationConfig({
        options: missingFile,
        localUri: "mongodb://127.0.0.1:27017/in_and_out",
      }),
    ).toThrow(/--restore-file/);

    const unconfirmedProdRestore = parseMigrateProdArgs([
      "--step=restore",
      "--restore-file=./backups/test.zip",
      "--restore-target=prod",
    ]);
    expect(() =>
      assertSafeMigrationConfig({
        options: unconfirmedProdRestore,
        prodUri: "mongodb://user:pass@prod.evennode.com:27017/prod_db",
      }),
    ).toThrow(/--confirm-push-to-prod/);
  });

  it("restores EJSON NDJSON .zip backups preserving ObjectId and Date types", async () => {
    const tempDir = await mkdtemp(path.join(tmpdir(), "inout-restore-test-"));
    try {
      const zipPath = path.join(tempDir, "backup.zip");
      const id = new ObjectId();
      const createdAt = new Date("2026-06-15T10:30:00.000Z");

      const zip = new JSZip();
      zip.file(
        "users.ndjson",
        [
          BSON.EJSON.stringify({ _id: id, name: "Ana", createdAt }, { relaxed: false }),
          BSON.EJSON.stringify({ _id: new ObjectId(), name: "Luis" }, { relaxed: false }),
        ].join("\n"),
      );
      zip.file("manifest.json", JSON.stringify({ format: "ejson-ndjson-v1" }));
      const buf = await zip.generateAsync({ type: "nodebuffer" });
      await writeFile(zipPath, buf);

      const mockUsers = createMockCollection([{ _id: new ObjectId(), name: "Stale" }]);
      const results = await restoreMongoBackupZip({
        zipPath,
        getCollection: () => mockUsers.col,
        batchSize: 1,
      });

      expect(results).toEqual([
        { collection: "users", sourceCount: 2, insertedCount: 2, dryRun: false },
      ]);
      expect(mockUsers.deleteMany).toHaveBeenCalledTimes(1);
      expect(mockUsers.stored).toHaveLength(2);
      expect(mockUsers.stored[0]!._id).toBeInstanceOf(ObjectId);
      expect((mockUsers.stored[0]!._id as ObjectId).toHexString()).toBe(id.toHexString());
      expect(mockUsers.stored[0]!.createdAt).toBeInstanceOf(Date);
      expect((mockUsers.stored[0]!.createdAt as Date).toISOString()).toBe(createdAt.toISOString());
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it("excludes deprecated legacy collections from pull/push sync and drops them on non-dry-run push", async () => {
    expect(DEPRECATED_LEGACY_COLLECTIONS).toEqual([
      "booking-history",
      "favourites",
      "uploads",
      "newsletter",
    ]);

    const dropped: string[] = [];
    const fakeDb = {
      listCollections: () => ({
        toArray: async () => [
          { name: "bookings" },
          { name: "booking-history" },
          { name: "favourites" },
          { name: "uploads" },
          { name: "newsletter" },
          { name: "sessions" },
          { name: "users" },
        ],
      }),
      collection: (name: string) => ({
        drop: async () => {
          dropped.push(name);
          return true;
        },
      }),
    } as unknown as Db;

    const copyable = await listCopyableCollections(fakeDb, { exclude: [] });
    expect(copyable).toEqual(["bookings", "users"]);

    await dropDeprecatedProdCollections(fakeDb, true);
    expect(dropped).toEqual([]);

    await dropDeprecatedProdCollections(fakeDb, false);
    expect(dropped).toEqual(["booking-history", "favourites", "uploads", "newsletter"]);
  });
});
