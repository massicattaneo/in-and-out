import {
  desktopClientCommunicationsResponseSchema,
  desktopCommunicationCenterOptionSchema,
  type ApiError,
  type DesktopClientCommunicationItem,
  type DesktopClientCommunicationsResponse,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { errAsync, okAsync, type ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { fetchActivePhysicalCenters } from "../centers.js";
import {
  buildClientIdMatch,
  buildMongoIdFilter,
  createCommunicationError,
  mapRawCommunicationDoc,
} from "./communicationRecordMapping.js";

/** Lists a client's past email communications (newest first) alongside active physical centers for templates. */
export function listClientCommunications(
  db: Db,
  clientId: string,
): ResultAsync<DesktopClientCommunicationsResponse, ApiError> {
  const cleanClientId = clientId.trim();

  return fromMongoPromise(
    Promise.all([
      db.collection("users").findOne(buildMongoIdFilter(cleanClientId), { projection: { _id: 1 } }),
      db
        .collection("communications")
        .find(buildClientIdMatch(cleanClientId))
        .sort({ date: -1 })
        .toArray(),
      fetchActivePhysicalCenters(db),
    ]),
    "Failed to load client communications",
  ).andThen(([clientDoc, rawComms, physicalCenters]) => {
    if (!clientDoc) {
      return errAsync(createCommunicationError("NOT_FOUND", "Cliente no encontrado"));
    }

    const items: DesktopClientCommunicationItem[] = [];
    for (const raw of rawComms) {
      const mapped = mapRawCommunicationDoc(raw as Record<string, unknown>);
      if (mapped) items.push(mapped);
    }

    const centers = physicalCenters.map((center) =>
      desktopCommunicationCenterOptionSchema.parse({
        id: center.id,
        index: center.index,
        label: center.label,
        placeId: center.google.placeId,
      }),
    );

    return okAsync(
      desktopClientCommunicationsResponseSchema.parse({
        clientId: cleanClientId,
        items,
        centers,
      }),
    );
  });
}
