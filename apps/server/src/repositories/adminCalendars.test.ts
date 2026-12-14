import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import { updateAdminCalendarWorkerOrder } from "./adminCalendars.js";

describe("updateAdminCalendarWorkerOrder", () => {
  it("deduplicates and persists workerOrder on the matching center document", async () => {
    const updateOne = vi.fn().mockResolvedValue({ matchedCount: 1, modifiedCount: 1 });
    const db = {
      collection: vi.fn().mockReturnValue({ updateOne }),
    } as unknown as Db;

    const res = await updateAdminCalendarWorkerOrder(db, {
      centerId: "salitre",
      workerOrder: ["carmen", "yulia", "carmen", " virginia "],
    });

    expect(res.isOk()).toBe(true);
    if (res.isOk()) {
      expect(res.value).toEqual({
        centerId: "salitre",
        workerOrder: ["carmen", "yulia", "virginia"],
      });
    }
    expect(updateOne).toHaveBeenCalledWith(
      { id: "salitre" },
      { $set: { workerOrder: ["carmen", "yulia", "virginia"] } },
    );
  });

  it("returns NOT_FOUND when no center matches centerId", async () => {
    const updateOne = vi.fn().mockResolvedValue({ matchedCount: 0, modifiedCount: 0 });
    const db = {
      collection: vi.fn().mockReturnValue({ updateOne }),
    } as unknown as Db;

    const res = await updateAdminCalendarWorkerOrder(db, {
      centerId: "salitre",
      workerOrder: ["carmen"],
    });

    expect(res.isErr()).toBe(true);
    if (res.isErr()) {
      expect(res.error.code).toBe("NOT_FOUND");
    }
  });
});
