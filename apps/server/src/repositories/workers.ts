import {
  desktopWorkerSchema,
  workerDocSchema,
  type DesktopWorker,
  type WorkerDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";

/** Fetches and validates active (non-deleted, non-waiting-list) worker documents from MongoDB. */
export async function fetchActiveWorkers(db: Db): Promise<WorkerDoc[]> {
  const rawWorkers = await db
    .collection("workers")
    .find({ deleted: { $ne: true }, isWaitingList: { $ne: true } })
    .sort({ index: 1 })
    .toArray();

  return rawWorkers.map((raw) => workerDocSchema.parse(raw));
}

/** Projects worker documents into desktop staff DTOs. */
export function buildDesktopWorkers(workers: readonly WorkerDoc[]): DesktopWorker[] {
  return workers.map((worker) =>
    desktopWorkerSchema.parse({
      id: worker.id,
      index: worker.index,
      label: worker.label,
      fullName: worker.fullName,
      ...(worker.email ? { email: worker.email } : {}),
      photo: worker.photo,
      breakTimeDuration: worker.breakTimeDuration,
      ...(worker.autoAcceptHours !== undefined ? { autoAcceptHours: worker.autoAcceptHours } : {}),
      ...(worker.totalHolidays !== undefined ? { totalHolidays: worker.totalHolidays } : {}),
      treatmentsCount: worker.treatments.length,
    }),
  );
}
