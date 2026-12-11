import {
  apiError,
  desktopClientCommunicationItemSchema,
  desktopClientCommunicationsResponseSchema,
  desktopCommunicationActionSchema,
  desktopCommunicationCenterOptionSchema,
  desktopPreviewCommunicationResponseSchema,
  desktopSendCommunicationResponseSchema,
  type ApiError,
  type DesktopClientCommunicationItem,
  type DesktopClientCommunicationsResponse,
  type DesktopCommunicationAction,
  type DesktopCommunicationDraft,
  type DesktopPreviewCommunicationInput,
  type DesktopPreviewCommunicationResponse,
  type DesktopSendCommunicationInput,
  type DesktopSendCommunicationResponse,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import type { AuthMailer } from "../auth/mailer.js";
import {
  renderClientCommunicationTemplate,
  sanitizeCustomEmailHtml,
  type RenderedClientEmail,
} from "../mailer/clientTemplates.js";
import { fromMongoPromise } from "../trpc/helpers.js";
import { fetchActivePhysicalCenters } from "./centers.js";

function asIdString(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    value !== null &&
    typeof value === "object" &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString();
  }
  return "";
}

function asCleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function buildMongoIdFilter(id: string): Record<string, unknown> {
  const trimmed = id.trim();
  return ObjectId.isValid(trimmed)
    ? { $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed as unknown as ObjectId }] }
    : { _id: trimmed as unknown as ObjectId };
}

function buildClientIdMatch(clientId: string): Record<string, unknown> {
  const trimmed = clientId.trim();
  if (ObjectId.isValid(trimmed)) {
    return { $or: [{ clientId: trimmed }, { clientId: new ObjectId(trimmed) }] };
  }
  return { clientId: trimmed };
}

function defaultSubjectForCommunication(
  action: DesktopCommunicationAction,
  data: Record<string, unknown>,
): string {
  const stored = asCleanString(data.subject);
  if (stored) return stored;
  switch (action) {
    case "googleReview": {
      const centerLabel = asCleanString(data.centerLabel);
      return centerLabel
        ? `Valoración centro ${centerLabel}`
        : "Valoración en Google · In&Out Belleza";
    }
    case "privacyEmail":
      return "Información sobre protección de datos y privacidad";
    case "dayBill": {
      const billNumber = asCleanString(data.billNumber);
      return billNumber ? `Tu factura ${billNumber} · In&Out Belleza` : "Factura · In&Out Belleza";
    }
    case "customEmail":
      return "Comunicación personalizada";
  }
}

function mapRawCommunicationDoc(
  raw: Record<string, unknown>,
): DesktopClientCommunicationItem | null {
  const id = asIdString(raw._id);
  if (!id) return null;
  const parsedAction = desktopCommunicationActionSchema.safeParse(raw.action);
  if (!parsedAction.success) return null;

  const data =
    raw.data && typeof raw.data === "object" ? (raw.data as Record<string, unknown>) : {};
  const date = typeof raw.date === "number" && Number.isFinite(raw.date) ? raw.date : 0;

  return desktopClientCommunicationItemSchema.parse({
    id,
    type: "email",
    action: parsedAction.data,
    date,
    sent: Boolean(raw.sent),
    email: asCleanString(data.email),
    subject: defaultSubjectForCommunication(parsedAction.data, data),
    centerLabel: asCleanString(data.centerLabel) || null,
    billNumber: asCleanString(data.billNumber) || null,
    url: asCleanString(data.url) || null,
  });
}

async function resolveDraftTemplate(
  db: Db,
  clientDoc: Record<string, unknown>,
  draft: DesktopCommunicationDraft,
): Promise<
  | {
      ok: true;
      rendered: RenderedClientEmail;
      data: Record<string, unknown>;
    }
  | {
      ok: false;
      error: ApiError;
    }
> {
  const clientName = asCleanString(clientDoc.name);
  const clientEmail = asCleanString(clientDoc.email).toLowerCase();

  switch (draft.action) {
    case "googleReview": {
      const centers = await fetchActivePhysicalCenters(db);
      const center = centers.find((c) => c.id === draft.centerId);
      if (!center) {
        return {
          ok: false,
          error: apiError({
            code: "NOT_FOUND",
            message: "Centro no encontrado",
            service: "desktop-communications",
          }),
        };
      }
      const rendered = renderClientCommunicationTemplate({
        action: "googleReview",
        clientName,
        centerLabel: center.label,
        centerPlaceId: center.google.placeId,
      });
      return {
        ok: true,
        rendered,
        data: {
          email: clientEmail,
          name: clientName,
          centerIndex: center.index,
          centerLabel: center.label,
          centerPlaceId: center.google.placeId,
          subject: rendered.subject,
        },
      };
    }

    case "privacyEmail": {
      const rendered = renderClientCommunicationTemplate({
        action: "privacyEmail",
        clientName,
        clientEmail,
      });
      return {
        ok: true,
        rendered,
        data: {
          email: clientEmail,
          name: clientName,
          subject: rendered.subject,
        },
      };
    }

    case "customEmail": {
      const sanitizedHtml = sanitizeCustomEmailHtml(draft.html);
      const rendered = renderClientCommunicationTemplate({
        action: "customEmail",
        clientName,
        subject: draft.subject,
        html: draft.html,
      });
      return {
        ok: true,
        rendered,
        data: {
          email: clientEmail,
          name: clientName,
          subject: rendered.subject,
          html: sanitizedHtml,
        },
      };
    }
  }
}

function renderHistoricalCommunicationDoc(raw: Record<string, unknown>): RenderedClientEmail | null {
  const parsedAction = desktopCommunicationActionSchema.safeParse(raw.action);
  if (!parsedAction.success) return null;

  const data =
    raw.data && typeof raw.data === "object" ? (raw.data as Record<string, unknown>) : {};
  const clientName = asCleanString(data.name);
  const clientEmail = asCleanString(data.email);

  switch (parsedAction.data) {
    case "googleReview":
      return renderClientCommunicationTemplate({
        action: "googleReview",
        clientName,
        centerLabel: asCleanString(data.centerLabel) || "In&Out Belleza",
        centerPlaceId: asCleanString(data.centerPlaceId),
      });
    case "privacyEmail":
      return renderClientCommunicationTemplate({
        action: "privacyEmail",
        clientName,
        clientEmail,
      });
    case "customEmail":
      return renderClientCommunicationTemplate({
        action: "customEmail",
        clientName,
        subject: asCleanString(data.subject) || "Comunicación personalizada",
        html: asCleanString(data.html),
      });
    case "dayBill":
      return renderClientCommunicationTemplate({
        action: "dayBill",
        clientName,
        billNumber: asCleanString(data.billNumber),
        dateStr: asCleanString(data.dateStr),
        url: asCleanString(data.url),
      });
  }
}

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
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Cliente no encontrado",
          service: "desktop-communications",
        }),
      );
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

/** Renders an HTML email preview for either a new draft or a historical communication record. */
export function renderClientCommunicationPreview(
  db: Db,
  input: DesktopPreviewCommunicationInput,
): ResultAsync<DesktopPreviewCommunicationResponse, ApiError> {
  const cleanClientId = input.clientId.trim();

  if (input.mode === "history") {
    return fromMongoPromise(
      db.collection("communications").findOne({
        $and: [buildMongoIdFilter(input.communicationId), buildClientIdMatch(cleanClientId)],
      }),
      "Failed to load communication record",
    ).andThen((doc) => {
      if (!doc) {
        return errAsync(
          apiError({
            code: "NOT_FOUND",
            message: "Comunicación no encontrada",
            service: "desktop-communications",
          }),
        );
      }

      const rendered = renderHistoricalCommunicationDoc(doc as Record<string, unknown>);
      if (!rendered) {
        return errAsync(
          apiError({
            code: "BAD_REQUEST",
            message: "Tipo de comunicación no soportado",
            service: "desktop-communications",
          }),
        );
      }

      return okAsync(
        desktopPreviewCommunicationResponseSchema.parse({
          subject: rendered.subject,
          html: rendered.html,
        }),
      );
    });
  }

  return fromMongoPromise(
    db
      .collection("users")
      .findOne(buildMongoIdFilter(cleanClientId), { projection: { _id: 1, name: 1, email: 1 } }),
    "Failed to load client for communication preview",
  ).andThen((clientDoc) => {
    if (!clientDoc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Cliente no encontrado",
          service: "desktop-communications",
        }),
      );
    }

    return fromMongoPromise(
      resolveDraftTemplate(db, clientDoc as Record<string, unknown>, input.draft),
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

/** Validates client email, renders the selected template, sends via mailer, and persists in `communications`. */
export function sendClientCommunication(
  db: Db,
  input: DesktopSendCommunicationInput,
  options: { mailer?: AuthMailer },
): ResultAsync<DesktopSendCommunicationResponse, ApiError> {
  const cleanClientId = input.clientId.trim();

  return fromMongoPromise(
    db
      .collection("users")
      .findOne(buildMongoIdFilter(cleanClientId), {
        projection: { _id: 1, name: 1, surname: 1, email: 1 },
      }),
    "Failed to load client for communication send",
  ).andThen((clientDoc) => {
    if (!clientDoc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Cliente no encontrado",
          service: "desktop-communications",
        }),
      );
    }

    const clientEmail = asCleanString(clientDoc.email).toLowerCase();
    if (!clientEmail || !clientEmail.includes("@")) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "El cliente no tiene un correo electrónico válido",
          service: "desktop-communications",
        }),
      );
    }

    return fromMongoPromise(
      resolveDraftTemplate(db, clientDoc as Record<string, unknown>, input.draft),
      "Failed to render client communication",
    ).andThen((resolved) => {
      if (!resolved.ok) {
        return errAsync(resolved.error);
      }

      const sendPromise = options.mailer
        ? options.mailer.sendEmail({
            to: clientEmail,
            subject: resolved.rendered.subject,
            text: resolved.rendered.text,
            html: resolved.rendered.html,
          })
        : Promise.resolve();

      return fromMongoPromise(sendPromise, "Failed to send client communication email").andThen(
        () => {
          const communicationId = new ObjectId();
          const nowMs = Date.now();
          const doc = {
            _id: communicationId,
            type: "email" as const,
            action: input.draft.action,
            data: resolved.data,
            clientId: asIdString(clientDoc._id) || cleanClientId,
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
        },
      );
    });
  });
}
