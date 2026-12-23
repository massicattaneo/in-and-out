import {
  desktopSendCommunicationResponseSchema,
  type ApiError,
  type DesktopCommunicationDraft,
  type DesktopSendCommunicationInput,
  type DesktopSendCommunicationResponse,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { err, errAsync, ok, type Result, type ResultAsync } from "neverthrow";
import type { AuthMailer } from "../../auth/mailer.js";
import type { RenderedClientEmail } from "../../mailer/clientTemplates.js";
import { fromMongoPromise } from "../../trpc/helpers.js";
import {
  asCleanString,
  asIdString,
  buildMongoIdFilter,
  createCommunicationError,
  mapRawCommunicationDoc,
} from "./communicationRecordMapping.js";
import { resolveDraftTemplate } from "./communicationTemplateRenderer.js";

interface ValidatedRecipient {
  clientDoc: Record<string, unknown>;
  clientEmail: string;
  resolvedClientId: string;
}

interface DeliveryParams {
  clientEmail: string;
  resolvedClientId: string;
  action: DesktopCommunicationDraft["action"];
  rendered: RenderedClientEmail;
  storedPayload: Record<string, unknown>;
  mailer?: AuthMailer;
}

function validateClientRecipient(
  rawClientDoc: unknown,
  cleanClientId: string,
): Result<ValidatedRecipient, ApiError> {
  if (!rawClientDoc || typeof rawClientDoc !== "object") {
    return err(createCommunicationError("NOT_FOUND", "Cliente no encontrado"));
  }

  const clientDoc = rawClientDoc as Record<string, unknown>;
  const clientEmail = asCleanString(clientDoc.email).toLowerCase();
  if (!clientEmail || !clientEmail.includes("@")) {
    return err(
      createCommunicationError("BAD_REQUEST", "El cliente no tiene un correo electrónico válido"),
    );
  }

  return ok({
    clientDoc,
    clientEmail,
    resolvedClientId: asIdString(clientDoc._id) || cleanClientId,
  });
}

function persistSentCommunication(
  db: Db,
  params: Pick<DeliveryParams, "action" | "storedPayload" | "resolvedClientId">,
): ResultAsync<DesktopSendCommunicationResponse, ApiError> {
  const communicationId = new ObjectId();
  const nowMs = Date.now();
  const doc = {
    _id: communicationId,
    type: "email" as const,
    action: params.action,
    data: params.storedPayload,
    clientId: params.resolvedClientId,
    date: nowMs,
    sent: true,
  };

  return fromMongoPromise(
    db.collection("communications").insertOne(doc),
    "Failed to save communication history",
  ).map(() => {
    const item = mapRawCommunicationDoc(doc as unknown as Record<string, unknown>)!;
    return desktopSendCommunicationResponseSchema.parse({
      sent: true,
      item,
    });
  });
}

function deliverResolvedCommunication(
  db: Db,
  params: DeliveryParams,
): ResultAsync<DesktopSendCommunicationResponse, ApiError> {
  const sendPromise = params.mailer
    ? params.mailer.sendEmail({
        to: params.clientEmail,
        subject: params.rendered.subject,
        text: params.rendered.text,
        html: params.rendered.html,
      })
    : Promise.resolve();

  return fromMongoPromise(sendPromise, "Failed to send client communication email").andThen(() =>
    persistSentCommunication(db, {
      action: params.action,
      storedPayload: params.storedPayload,
      resolvedClientId: params.resolvedClientId,
    }),
  );
}

/** Validates client email, renders the selected template, sends via mailer, and persists in `communications`. */
export function sendClientCommunication(
  db: Db,
  input: DesktopSendCommunicationInput,
  options: { mailer?: AuthMailer },
): ResultAsync<DesktopSendCommunicationResponse, ApiError> {
  const cleanClientId = input.clientId.trim();

  return fromMongoPromise(
    db.collection("users").findOne(buildMongoIdFilter(cleanClientId), {
      projection: { _id: 1, name: 1, surname: 1, email: 1 },
    }),
    "Failed to load client for communication send",
  ).andThen((rawClientDoc) => {
    const recipientResult = validateClientRecipient(rawClientDoc, cleanClientId);
    if (recipientResult.isErr()) {
      return errAsync(recipientResult.error);
    }

    const recipient = recipientResult.value;
    return fromMongoPromise(
      resolveDraftTemplate(db, recipient.clientDoc, input.draft),
      "Failed to render client communication",
    ).andThen((resolved) => {
      if (!resolved.ok) {
        return errAsync(resolved.error);
      }

      return deliverResolvedCommunication(db, {
        clientEmail: recipient.clientEmail,
        resolvedClientId: recipient.resolvedClientId,
        action: input.draft.action,
        rendered: resolved.rendered,
        storedPayload: resolved.storedPayload,
        mailer: options.mailer,
      });
    });
  });
}
