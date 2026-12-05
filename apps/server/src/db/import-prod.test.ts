import type { Document } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import {
  assertSafeImportTargets,
  copyCollectionDocs,
  isLocalMongoUri,
  maskMongoUri,
  parseImportArgs,
  resolveProdMongoUri,
  type CollectionLike,
} from "./import-prod.js";

function createMockCollection(initialDocs: Document[] = []): {
  col: CollectionLike;
  stored: Document[];
  insertBatches: Document[][];
  deleteMany: ReturnType<typeof vi.fn>;
} {
  let stored = [...initialDocs];
  const insertBatches: Document[][] = [];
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
      insertBatches.push(docs);
      stored.push(...docs);
      return { acknowledged: true };
    },
  };

  return {
    col,
    get stored() {
      return stored;
    },
    insertBatches,
    deleteMany,
  };
}

describe("import-prod helpers", () => {
  it("parses CLI flags cleanly", () => {
    const parsed = parseImportArgs([
      "--",
      "--dry-run",
      "--all",
      "--collections=centers,treatments",
      "--exclude=bills,cash",
      "--batch-size=500",
    ]);

    expect(parsed).toEqual({
      help: false,
      dryRun: true,
      all: true,
      sanitize: false,
      allowNonLocalTarget: false,
      batchSize: 500,
      collections: ["centers", "treatments"],
      exclude: ["bills", "cash"],
    });
  });

  it("rejects invalid batch sizes and unknown options", () => {
    expect(() => parseImportArgs(["--batch-size=0"])).toThrow(/Invalid --batch-size/);
    expect(() => parseImportArgs(["--nope"])).toThrow(/Unknown CLI argument/);
  });

  it("resolves PROD_APP_CONFIG + PROD_MONGO_PASSWORD and encodes special characters", () => {
    const uri = resolveProdMongoUri({
      PROD_APP_CONFIG: JSON.stringify({
        mongo: {
          user: "produser",
          hostString: "cluster0.evennode.com:27017/inandout",
        },
      }),
      PROD_MONGO_PASSWORD: "p@ss/word#1",
    });

    expect(uri).toBe("mongodb://produser:p%40ss%2Fword%231@cluster0.evennode.com:27017/inandout");
  });

  it("masks credentials and enforces local target safety checks", () => {
    expect(maskMongoUri("mongodb://user:secret@host.example:27017/db")).toBe(
      "mongodb://user:***@host.example:27017/db",
    );

    expect(isLocalMongoUri("mongodb://127.0.0.1:27017/in_and_out")).toBe(true);
    expect(isLocalMongoUri("mongodb://localhost:27017/in_and_out")).toBe(true);
    expect(isLocalMongoUri("mongodb://user:pass@prod.evennode.com:27017/in_and_out")).toBe(false);

    expect(() =>
      assertSafeImportTargets(
        "mongodb://127.0.0.1:27017/db",
        "mongodb://127.0.0.1:27017/db",
        false,
      ),
    ).toThrow(/identical/);

    expect(() =>
      assertSafeImportTargets(
        "mongodb://prod:pass@a.example:27017/db",
        "mongodb://prod:pass@b.example:27017/db",
        false,
      ),
    ).toThrow(/non-local target/);

    expect(() =>
      assertSafeImportTargets(
        "mongodb://prod:pass@a.example:27017/db",
        "mongodb://127.0.0.1:27017/in_and_out",
        false,
      ),
    ).not.toThrow();
  });

  it("copies collections in chunks and skips insertMany when source is empty", async () => {
    const emptySource = createMockCollection([]);
    const nonEmptyTarget = createMockCollection([{ _id: "stale" }]);

    const emptyRes = await copyCollectionDocs(emptySource.col, nonEmptyTarget.col, "closures", {
      dryRun: false,
      batchSize: 2,
    });

    expect(emptyRes.sourceCount).toBe(0);
    expect(emptyRes.insertedCount).toBe(0);
    expect(nonEmptyTarget.deleteMany).toHaveBeenCalledTimes(1);
    expect(nonEmptyTarget.insertBatches).toHaveLength(0);

    const docs = [{ _id: "1" }, { _id: "2" }, { _id: "3" }, { _id: "4" }, { _id: "5" }];
    const source = createMockCollection(docs);
    const target = createMockCollection([{ _id: "old" }]);

    const res = await copyCollectionDocs(source.col, target.col, "treatments", {
      dryRun: false,
      batchSize: 2,
    });

    expect(res.sourceCount).toBe(5);
    expect(res.insertedCount).toBe(5);
    expect(target.insertBatches.map((b) => b.length)).toEqual([2, 2, 1]);
  });

  it("counts documents without writing when dryRun is enabled", async () => {
    const source = createMockCollection([{ _id: "1" }, { _id: "2" }]);
    const target = createMockCollection([{ _id: "keep" }]);

    const res = await copyCollectionDocs(source.col, target.col, "centers", {
      dryRun: true,
      batchSize: 100,
    });

    expect(res.dryRun).toBe(true);
    expect(res.sourceCount).toBe(2);
    expect(res.insertedCount).toBe(0);
    expect(target.deleteMany).not.toHaveBeenCalled();
    expect(target.insertBatches).toHaveLength(0);
  });
});
