import {
  apiError,
  centerDocSchema,
  equipmentDocSchema,
  treatmentDocSchema,
  type AdminEquipmentCenterOption,
  type AdminEquipmentDetail,
  type ApiError,
  type CreateAdminEquipmentInput,
  type DeleteAdminEquipmentInput,
  type ListAdminEquipmentsOutput,
  type UpdateAdminEquipmentInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";

function buildLinkedTreatmentsMap(
  treatments: ReturnType<typeof treatmentDocSchema.parse>[],
): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const trt of treatments) {
    if (trt.deleted) continue;
    for (const eqId of trt.equipments) {
      const list = map.get(eqId) ?? [];
      list.push(`${trt.type}: ${trt.title}`);
      map.set(eqId, list);
    }
  }
  return map;
}

function toEquipmentDetail(
  raw: ReturnType<typeof equipmentDocSchema.parse>,
  linkedMap: Map<string, string[]>,
): AdminEquipmentDetail {
  return {
    id: raw.id,
    label: raw.label,
    installations: raw.installations.map((inst) => ({
      centerId: inst.centerId,
      quantity: inst.quantity,
      rooms: [...inst.rooms],
    })),
    linkedTreatments: linkedMap.get(raw.id) ?? [],
  };
}

function normalizeInstallations(
  installations: CreateAdminEquipmentInput["installations"],
): CreateAdminEquipmentInput["installations"] {
  const byCenter = new Map<
    CreateAdminEquipmentInput["installations"][number]["centerId"],
    CreateAdminEquipmentInput["installations"][number]
  >();
  for (const inst of installations) {
    const dedupedRooms = Array.from(
      new Set(inst.rooms.map((r) => r.trim()).filter((r) => r.length > 0)),
    );
    byCenter.set(inst.centerId, {
      centerId: inst.centerId,
      quantity: Math.max(1, Math.round(inst.quantity)),
      rooms: dedupedRooms,
    });
  }
  return Array.from(byCenter.values());
}

export async function listAdminEquipments(db: Db): Promise<ListAdminEquipmentsOutput> {
  const [rawEquipments, rawCenters, rawTreatments] = await Promise.all([
    db
      .collection("equipments")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db
      .collection("treatments")
      .find({ deleted: { $ne: true } })
      .toArray(),
  ]);

  const parsedTreatments: ReturnType<typeof treatmentDocSchema.parse>[] = [];
  for (const raw of rawTreatments) {
    const parsed = treatmentDocSchema.safeParse(raw);
    if (parsed.success) parsedTreatments.push(parsed.data);
  }
  const linkedMap = buildLinkedTreatmentsMap(parsedTreatments);

  const equipments: AdminEquipmentDetail[] = [];
  for (const raw of rawEquipments) {
    const parsed = equipmentDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) continue;
    equipments.push(toEquipmentDetail(parsed.data, linkedMap));
  }
  equipments.sort((a, b) => a.label.localeCompare(b.label, "es"));

  const centers: AdminEquipmentCenterOption[] = [];
  for (const raw of rawCenters) {
    const parsed = centerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    if (!parsed.data.physical || parsed.data.closed) continue;
    centers.push({
      id: parsed.data.id,
      index: parsed.data.index,
      label: parsed.data.label,
      color: parsed.data.color,
      rooms: [...parsed.data.rooms],
    });
  }
  centers.sort((a, b) => a.index - b.index);

  return { equipments, centers };
}

export function createAdminEquipment(
  db: Db,
  input: CreateAdminEquipmentInput,
): ResultAsync<AdminEquipmentDetail, ApiError> {
  return ResultAsync.fromPromise(db.collection("equipments").find({}).toArray(), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load equipments",
      service: "admin-equipments",
      originalError: error,
    }),
  ).andThen((rawEquipments) => {
    let maxNum = 0;
    for (const raw of rawEquipments) {
      const rawId = String((raw as { id?: unknown }).id ?? "");
      const num = Number(rawId.replace("EQUI-", ""));
      if (Number.isFinite(num) && num > maxNum) {
        maxNum = num;
      }
    }

    const nextId = `EQUI-${maxNum + 1}`;
    const _id = new ObjectId();
    const doc = {
      _id,
      id: nextId,
      label: input.label.trim(),
      installations: normalizeInstallations(input.installations),
      deleted: false,
    };

    return ResultAsync.fromPromise(db.collection("equipments").insertOne(doc), (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create equipment",
        service: "admin-equipments",
        originalError: error,
      }),
    ).map(() =>
      toEquipmentDetail(equipmentDocSchema.parse({ ...doc, _id: _id.toHexString() }), new Map()),
    );
  });
}

export function updateAdminEquipment(
  db: Db,
  input: UpdateAdminEquipmentInput,
): ResultAsync<AdminEquipmentDetail, ApiError> {
  return ResultAsync.fromPromise(
    Promise.all([
      db.collection("equipments").findOne({ id: input.id }),
      db
        .collection("treatments")
        .find({ deleted: { $ne: true } })
        .toArray(),
    ]),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load equipment",
        service: "admin-equipments",
        originalError: error,
      }),
  ).andThen(([existingRaw, rawTreatments]) => {
    const existingParsed = existingRaw ? equipmentDocSchema.safeParse(existingRaw) : null;
    if (!existingRaw || !existingParsed?.success) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Equipo no encontrado (${input.id})`,
          service: "admin-equipments",
        }),
      );
    }

    const updateDoc = {
      label: input.label.trim(),
      installations: normalizeInstallations(input.installations),
    };

    const parsedTreatments: ReturnType<typeof treatmentDocSchema.parse>[] = [];
    for (const raw of rawTreatments) {
      const parsed = treatmentDocSchema.safeParse(raw);
      if (parsed.success) parsedTreatments.push(parsed.data);
    }
    const linkedMap = buildLinkedTreatmentsMap(parsedTreatments);

    return ResultAsync.fromPromise(
      db.collection("equipments").updateOne({ _id: existingRaw._id }, { $set: updateDoc }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update equipment",
          service: "admin-equipments",
          originalError: error,
        }),
    ).map(() => toEquipmentDetail({ ...existingParsed.data, ...updateDoc }, linkedMap));
  });
}

export function softDeleteAdminEquipment(
  db: Db,
  input: DeleteAdminEquipmentInput,
): ResultAsync<{ deleted: true; id: string }, ApiError> {
  return ResultAsync.fromPromise(db.collection("equipments").findOne({ id: input.id }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load equipment",
      service: "admin-equipments",
      originalError: error,
    }),
  ).andThen((existingRaw) => {
    if (!existingRaw) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Equipo no encontrado (${input.id})`,
          service: "admin-equipments",
        }),
      );
    }

    return ResultAsync.fromPromise(
      db.collection("equipments").updateOne({ _id: existingRaw._id }, { $set: { deleted: true } }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to delete equipment",
          service: "admin-equipments",
          originalError: error,
        }),
    ).map(() => ({ deleted: true as const, id: input.id }));
  });
}
