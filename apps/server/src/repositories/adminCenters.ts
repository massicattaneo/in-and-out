import {
  apiError,
  centerDocSchema,
  equipmentDocSchema,
  type AdminCenterDetail,
  type ApiError,
  type ListAdminCentersOutput,
  type UpdateAdminCenterInput,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";

type EquipmentDoc = ReturnType<typeof equipmentDocSchema.parse>;
type CenterDoc = ReturnType<typeof centerDocSchema.parse>;

function recordEquipmentRooms(
  usage: Record<string, string[]>,
  rooms: readonly string[],
  equipmentLabel: string,
): void {
  for (const room of rooms) {
    const assigned = usage[room] ?? [];
    if (!assigned.includes(equipmentLabel)) {
      assigned.push(equipmentLabel);
    }
    usage[room] = assigned;
  }
}

function buildRoomEquipmentUsageMap(
  centerId: string,
  equipments: readonly EquipmentDoc[],
): Record<string, string[]> {
  const usage: Record<string, string[]> = {};
  for (const eq of equipments) {
    if (eq.deleted) continue;
    for (const inst of eq.installations) {
      if (inst.centerId !== centerId) continue;
      recordEquipmentRooms(usage, inst.rooms, eq.label);
    }
  }
  return usage;
}

function parseActiveEquipments(rawEquipments: readonly unknown[]): EquipmentDoc[] {
  const equipments: EquipmentDoc[] = [];
  for (const raw of rawEquipments) {
    const parsed = equipmentDocSchema.safeParse(raw);
    if (parsed.success) equipments.push(parsed.data);
  }
  return equipments;
}

function normalizeCenterRooms(rooms: readonly string[]): string[] {
  const dedupedRooms: string[] = [];
  const seen = new Set<string>();
  for (const room of rooms) {
    const cleaned = room.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    dedupedRooms.push(cleaned);
  }
  return dedupedRooms;
}

function buildCenterUpdateFields(input: UpdateAdminCenterInput) {
  return {
    label: input.label.trim(),
    address: input.address.trim(),
    phone: input.phone.trim(),
    mobile: input.mobile.trim(),
    color: input.color.trim(),
    rooms: normalizeCenterRooms(input.rooms),
  };
}

function toAdminCenterDetail(
  raw: CenterDoc,
  equipments: readonly EquipmentDoc[],
): AdminCenterDetail {
  return {
    id: raw.id,
    index: raw.index,
    label: raw.label,
    color: raw.color,
    address: raw.address,
    phone: raw.phone,
    mobile: raw.mobile,
    closed: raw.closed,
    physical: raw.physical,
    billRef: raw.billRef,
    bbvaRef: raw.bbvaRef,
    rooms: [...raw.rooms],
    roomEquipmentUsage: buildRoomEquipmentUsageMap(raw.id, equipments),
  };
}

export async function listAdminCenters(db: Db): Promise<ListAdminCentersOutput> {
  const [rawCenters, rawEquipments] = await Promise.all([
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db
      .collection("equipments")
      .find({ deleted: { $ne: true } })
      .toArray(),
  ]);

  const equipments = parseActiveEquipments(rawEquipments);
  const centers: AdminCenterDetail[] = [];
  for (const raw of rawCenters) {
    const parsed = centerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    centers.push(toAdminCenterDetail(parsed.data, equipments));
  }

  centers.sort((a, b) => a.index - b.index);
  return { centers };
}

export function updateAdminCenter(
  db: Db,
  input: UpdateAdminCenterInput,
): ResultAsync<AdminCenterDetail, ApiError> {
  return ResultAsync.fromPromise(
    Promise.all([
      db.collection("centers").findOne({ id: input.id }),
      db
        .collection("equipments")
        .find({ deleted: { $ne: true } })
        .toArray(),
    ]),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load center",
        service: "admin-centers",
        originalError: error,
      }),
  ).andThen(([existingRaw, rawEquipments]) => {
    const existingParsed = existingRaw ? centerDocSchema.safeParse(existingRaw) : null;
    if (!existingRaw || !existingParsed?.success) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Centro no encontrado (${input.id})`,
          service: "admin-centers",
        }),
      );
    }

    const updateDoc = buildCenterUpdateFields(input);
    const equipments = parseActiveEquipments(rawEquipments);

    return ResultAsync.fromPromise(
      db.collection("centers").updateOne({ _id: existingRaw._id }, { $set: updateDoc }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update center",
          service: "admin-centers",
          originalError: error,
        }),
    ).map(() => toAdminCenterDetail({ ...existingParsed.data, ...updateDoc }, equipments));
  });
}
