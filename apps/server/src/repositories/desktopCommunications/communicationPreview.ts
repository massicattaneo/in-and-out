import {
  desktopPreviewCommunicationResponseSchema,
  type ApiError,
  type DesktopCommunicationDraft,
  type DesktopPreviewCommunicationInput,
  type DesktopPreviewCommunicationResponse,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { errAsync, okAsync, type ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import {
  buildClientIdMatch,
  buildMongoIdFilter,
  createCommunicationError,
} from "./communicationRecordMapping.js";
import {
  renderHistoricalCommunicationDoc,
  resolveDraftTemplate,
} from "./communicationTemplateRenderer.js";

function renderHistoricalPreview(
  db: Db,
  cleanClientId: string,
  communicationId: string,
): ResultAsync<DesktopPreviewCommunicationResponse, ApiError> {
  return fromMongoPromise(
    db.collection("communications").findOne({
      $and: [buildMongoIdFilter(communicationId), buildClientIdMatch(cleanClientId)],
    }),
    "Failed to load communication record",
  ).andThen((doc) => {
    if (!doc) {
      return errAsync(createCommunicationError("NOT_FOUND", "Comunicación no encontrada"));
    }

    const rendered = renderHistoricalCommunicationDoc(doc as Record<string, unknown>);
    if (!rendered) {
      return errAsync(createCommunicationError("BAD_REQUEST", "Tipo de comunicación no soportado"));
    }

    return okAsync(
      desktopPreviewCommunicationResponseSchema.parse({
        subject: rendered.subject,
        html: rendered.html,
      }),
    );
  });
}

function renderDraftPreview(
  db: Db,
  cleanClientId: string,
  draft: DesktopCommunicationDraft,
): ResultAsync<DesktopPreviewCommunicationResponse, ApiError> {
  return fromMongoPromise(
    db
      .collection("users")
      .findOne(buildMongoIdFilter(cleanClientId), { projection: { _id: 1, name: 1, email: 1 } }),
    "Failed to load client for communication preview",
  ).andThen((clientDoc) => {
    if (!clientDoc) {
      return errAsync(createCommunicationError("NOT_FOUND", "Cliente no encontrado"));
    }

    return fromMongoPromise(
      resolveDraftTemplate(db, clientDoc as Record<string, unknown>, draft),
      "Failed to render communication preview",
    ).andThen((resolved) => {
      if (!resolved.ok) {
        return errAsync(resolved.error);
      }
      return okAsync(
        desktopPreviewCommunicationResponseSchema.parse({
          subject: resolved.rendered.subject,
          html: resolved.rendered.html,
        }),
      );
    });
  });
}

/** Renders an HTML email preview for either a new draft or a historical communication record. */
export function renderClientCommunicationPreview(
  db: Db,
  input: DesktopPreviewCommunicationInput,
): ResultAsync<DesktopPreviewCommunicationResponse, ApiError> {
  const cleanClientId = input.clientId.trim();

  if (input.mode === "history") {
    return renderHistoricalPreview(db, cleanClientId, input.communicationId);
  }

  return renderDraftPreview(db, cleanClientId, input.draft);
}
