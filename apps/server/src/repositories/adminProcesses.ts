import {
  apiError,
  processDocSchema,
  treatmentDocSchema,
  type AdminProcessDetail,
  type AdminProcessTreatmentOption,
  type ApiError,
  type CreateAdminProcessInput,
  type DeleteAdminProcessInput,
  type ListAdminProcessesOutput,
  type UpdateAdminProcessInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";

function toProcessDetail(raw: ReturnType<typeof processDocSchema.parse>): AdminProcessDetail {
  return {
    processId: raw.processId,
    summary: raw.summary,
    duration: raw.duration,
    treatments: [...raw.treatments],
  };
}

export async function listAdminProcesses(db: Db): Promise<ListAdminProcessesOutput> {
  const [rawProcesses, rawTreatments] = await Promise.all([
    db
      .collection("processes")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("treatments")
      .find({ deleted: { $ne: true } })
      .toArray(),
  ]);

  const processes: AdminProcessDetail[] = [];
  for (const raw of rawProcesses) {
    const parsed = processDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) continue;
    processes.push(toProcessDetail(parsed.data));
  }
  processes.sort((a, b) => a.summary.localeCompare(b.summary, "es"));

  const treatments: AdminProcessTreatmentOption[] = [];
  for (const raw of rawTreatments) {
    const parsed = treatmentDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) continue;
    treatments.push({
      id: parsed.data.id,
      type: parsed.data.type,
      title: parsed.data.title,
    });
  }
  treatments.sort((a, b) => `${a.type}: ${a.title}`.localeCompare(`${b.type}: ${b.title}`, "es"));

  return { processes, treatments };
}

export function createAdminProcess(
  db: Db,
  input: CreateAdminProcessInput,
): ResultAsync<AdminProcessDetail, ApiError> {
  return ResultAsync.fromPromise(db.collection("processes").find({}).toArray(), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load processes",
      service: "admin-processes",
      originalError: error,
    }),
  ).andThen((rawProcesses) => {
    let maxId = 0;
    for (const raw of rawProcesses) {
      const pid = Number((raw as { processId?: unknown }).processId ?? 0);
      if (Number.isFinite(pid) && pid > maxId) {
        maxId = pid;
      }
    }

    const nextProcessId = maxId + 1;
    const _id = new ObjectId();
    const dedupedTreatments = Array.from(
      new Set(input.treatments.map((t) => t.trim()).filter((t) => t.length > 0)),
    );
    const doc = {
      _id,
      processId: nextProcessId,
      summary: input.summary.trim(),
      duration: input.duration,
      treatments: dedupedTreatments,
      deleted: false,
    };

    return ResultAsync.fromPromise(db.collection("processes").insertOne(doc), (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create process",
        service: "admin-processes",
        originalError: error,
      }),
    ).map(() => toProcessDetail(processDocSchema.parse({ ...doc, _id: _id.toHexString() })));
  });
}

export function updateAdminProcess(
  db: Db,
  input: UpdateAdminProcessInput,
): ResultAsync<AdminProcessDetail, ApiError> {
  return ResultAsync.fromPromise(
    db.collection("processes").findOne({ processId: input.processId }),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load process",
        service: "admin-processes",
        originalError: error,
      }),
  ).andThen((existingRaw) => {
    const existingParsed = existingRaw ? processDocSchema.safeParse(existingRaw) : null;
    if (!existingRaw || !existingParsed?.success) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Cita rápida no encontrada (#${input.processId})`,
          service: "admin-processes",
        }),
      );
    }

    const dedupedTreatments = Array.from(
      new Set(input.treatments.map((t) => t.trim()).filter((t) => t.length > 0)),
    );
    const updateDoc = {
      summary: input.summary.trim(),
      duration: input.duration,
      treatments: dedupedTreatments,
    };

    return ResultAsync.fromPromise(
      db.collection("processes").updateOne({ _id: existingRaw._id }, { $set: updateDoc }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update process",
          service: "admin-processes",
          originalError: error,
        }),
    ).map(() => toProcessDetail({ ...existingParsed.data, ...updateDoc }));
  });
}

export function softDeleteAdminProcess(
  db: Db,
  input: DeleteAdminProcessInput,
): ResultAsync<{ deleted: true; processId: number }, ApiError> {
  return ResultAsync.fromPromise(
    db.collection("processes").findOne({ processId: input.processId }),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load process",
        service: "admin-processes",
        originalError: error,
      }),
  ).andThen((existingRaw) => {
    if (!existingRaw) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Cita rápida no encontrada (#${input.processId})`,
          service: "admin-processes",
        }),
      );
    }

    return ResultAsync.fromPromise(
      db.collection("processes").updateOne({ _id: existingRaw._id }, { $set: { deleted: true } }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to delete process",
          service: "admin-processes",
          originalError: error,
        }),
    ).map(() => ({ deleted: true as const, processId: input.processId }));
  });
}
