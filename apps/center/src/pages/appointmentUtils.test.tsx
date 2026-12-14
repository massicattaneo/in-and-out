import type { DesktopBookingDayShift, DesktopBookingWorker } from "@in-and-out/domain";
import { describe, expect, it } from "vitest";
import { sortBookingWorkers } from "./appointmentUtils";

function makeWorker(
  id: string,
  index: number,
  overrides: Partial<DesktopBookingWorker> = {},
): DesktopBookingWorker {
  return {
    id,
    index,
    label: id,
    fullName: id,
    breakTimeDuration: 0,
    isWaitingList: false,
    treatments: [],
    ...overrides,
  };
}

function makeShift(centerIndex: number, workerIndex: number): DesktopBookingDayShift {
  return {
    centerIndex,
    workerIndex,
    from: 10,
    to: 19,
    hasException: false,
    closureType: null,
  };
}

describe("sortBookingWorkers", () => {
  it("applies per-center workerOrder while keeping waiting list workers last", () => {
    const workers = [
      makeWorker("yulia", 0),
      makeWorker("virginia", 1),
      makeWorker("carmen", 2),
      makeWorker("waitlist_retiro", 3, { isWaitingList: true }),
      makeWorker("ana", 4),
      makeWorker("lidia", 5),
    ];

    const shifts = [
      makeShift(0, 0),
      makeShift(0, 1),
      makeShift(0, 2),
      makeShift(0, 3),
      makeShift(1, 4),
      makeShift(1, 5),
    ];

    const centers = [
      { index: 0, workerOrder: ["carmen", "virginia", "yulia"] },
      { index: 1, workerOrder: ["ana", "lidia"] },
    ];

    const sorted = sortBookingWorkers(workers, shifts, centers);
    expect(sorted.map((w) => w.id)).toEqual([
      "carmen",
      "virginia",
      "yulia",
      "waitlist_retiro",
      "ana",
      "lidia",
    ]);
  });

  it("falls back to legacy order for workers not present in center workerOrder", () => {
    const workers = [makeWorker("yulia", 0), makeWorker("virginia", 1), makeWorker("carmen", 2)];
    const shifts = [makeShift(0, 0), makeShift(0, 1), makeShift(0, 2)];

    const sorted = sortBookingWorkers(workers, shifts, [{ index: 0, workerOrder: ["carmen"] }]);
    expect(sorted.map((w) => w.id)).toEqual(["carmen", "yulia", "virginia"]);
  });

  it("uses legacy order when center has no workerOrder configured", () => {
    const workers = [makeWorker("carmen", 2), makeWorker("yulia", 0), makeWorker("virginia", 1)];
    const shifts = [makeShift(0, 2), makeShift(0, 0), makeShift(0, 1)];

    const sorted = sortBookingWorkers(workers, shifts, [{ index: 0, workerOrder: [] }]);
    expect(sorted.map((w) => w.id)).toEqual(["yulia", "virginia", "carmen"]);
  });
});
