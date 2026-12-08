import { describe, expect, it } from "vitest";
import {
  adminMadridHourToUtcMs,
  computeAdminAvailableSlots,
  resolveAdminEventProcessId,
} from "./adminAvailability.js";

describe("adminAvailability", () => {
  const centers = [
    { id: "salitre" as const, index: 0, label: "Salitre", color: "#cdfaff", rooms: ["Cabina 1"] },
  ];
  const workers = [
    {
      id: "w-1",
      index: 0,
      label: "Elena",
      fullName: "Elena Ruiz",
      breakTimeDuration: 0.5,
      isWaitingList: false,
      treatments: [{ id: "TRT-1", duration: 60 }],
    },
    {
      id: "w-2",
      index: 1,
      label: "Laura",
      fullName: "Laura López",
      breakTimeDuration: 0.5,
      isWaitingList: false,
      treatments: [{ id: "TRT-1", duration: 60 }],
    },
  ];
  const treatments = [
    {
      id: "TRT-1",
      title: "Lpg Corporal",
      type: "Corporal",
      price: 50,
      averageDuration: 60,
      needRoom: true,
      equipments: ["EQ-LPG"],
    },
  ];
  const equipments = [
    {
      id: "EQ-LPG",
      label: "LPG",
      installations: [{ centerId: "salitre", quantity: 1, rooms: ["Cabina 1"] }],
    },
  ];
  const processes = [{ processId: 3, summary: "LPG", duration: 1, treatments: ["TRT-1"] }];
  const dayShifts = [
    {
      centerIndex: 0,
      workerIndex: 0,
      from: 10,
      to: 12,
      hasException: false,
      closureType: null,
    },
    {
      centerIndex: 0,
      workerIndex: 1,
      from: 10,
      to: 12,
      hasException: false,
      closureType: null,
    },
  ];

  it("excludes overlapping bookings, occupied rooms, and occupied equipments", () => {
    const dateStr = "2026-12-08";
    const occupiedStart = adminMadridHourToUtcMs(dateStr, 10);
    const occupiedEnd = adminMadridHourToUtcMs(dateStr, 11);

    const slots = computeAdminAvailableSlots({
      dateStr,
      durationHours: 1,
      treatmentIds: ["TRT-1"],
      centers,
      workers,
      dayShifts,
      bookings: [
        {
          id: "b-1",
          workerId: "w-1",
          start: occupiedStart,
          end: occupiedEnd,
          processId: 3,
          treatments: ["TRT-1"],
        },
      ],
      treatments,
      equipments,
      processes,
    });

    // 10:00..11:00 uses the only room & LPG machine, so neither w-1 nor w-2 is free until 11:00
    const expectedStart = adminMadridHourToUtcMs(dateStr, 11);
    expect(slots).toEqual([
      {
        workerIndex: 0,
        centerIndex: 0,
        startMs: expectedStart,
        endMs: adminMadridHourToUtcMs(dateStr, 12),
        durationHours: 1,
      },
      {
        workerIndex: 1,
        centerIndex: 0,
        startMs: expectedStart,
        endMs: adminMadridHourToUtcMs(dateStr, 12),
        durationHours: 1,
      },
    ]);
  });

  it("ignores note events (processId 96) and resolves process colors", () => {
    expect(resolveAdminEventProcessId(["TRT-1"], 98, treatments, processes)).toBe(3);
    expect(resolveAdminEventProcessId([], 96, treatments, processes)).toBe(96);
  });
});
