import {
  desktopCommunicationActionSchema,
  type ApiError,
  type DesktopCommunicationDraft,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import {
  renderClientCommunicationTemplate,
  sanitizeCustomEmailHtml,
  type RenderedClientEmail,
} from "../../mailer/clientTemplates.js";
import { fetchActivePhysicalCenters } from "../centers.js";
import { asCleanString, createCommunicationError } from "./communicationRecordMapping.js";

export type ResolvedDraftTemplate =
  | {
      ok: true;
      rendered: RenderedClientEmail;
      storedPayload: Record<string, unknown>;
    }
  | {
      ok: false;
      error: ApiError;
    };

interface ClientRecipientFields {
  clientName: string;
  clientEmail: string;
}

async function resolveGoogleReviewDraft(
  db: Db,
  recipient: ClientRecipientFields,
  centerId: string,
): Promise<ResolvedDraftTemplate> {
  const centers = await fetchActivePhysicalCenters(db);
  const center = centers.find((c) => c.id === centerId);
  if (!center) {
    return {
      ok: false,
      error: createCommunicationError("NOT_FOUND", "Centro no encontrado"),
    };
  }
  const rendered = renderClientCommunicationTemplate({
    action: "googleReview",
    clientName: recipient.clientName,
    centerLabel: center.label,
    centerPlaceId: center.google.placeId,
  });
  return {
    ok: true,
    rendered,
    storedPayload: {
      email: recipient.clientEmail,
      name: recipient.clientName,
      centerIndex: center.index,
      centerLabel: center.label,
      centerPlaceId: center.google.placeId,
      subject: rendered.subject,
    },
  };
}

function resolvePrivacyEmailDraft(recipient: ClientRecipientFields): ResolvedDraftTemplate {
  const rendered = renderClientCommunicationTemplate({
    action: "privacyEmail",
    clientName: recipient.clientName,
    clientEmail: recipient.clientEmail,
  });
  return {
    ok: true,
    rendered,
    storedPayload: {
      email: recipient.clientEmail,
      name: recipient.clientName,
      subject: rendered.subject,
    },
  };
}

function resolveAtRiskEmailDraft(recipient: ClientRecipientFields): ResolvedDraftTemplate {
  const rendered = renderClientCommunicationTemplate({
    action: "atRiskEmail",
    clientName: recipient.clientName,
  });
  return {
    ok: true,
    rendered,
    storedPayload: {
      email: recipient.clientEmail,
      name: recipient.clientName,
      subject: rendered.subject,
    },
  };
}

function resolveCustomEmailDraft(
  recipient: ClientRecipientFields,
  draft: Extract<DesktopCommunicationDraft, { action: "customEmail" }>,
): ResolvedDraftTemplate {
  const sanitizedHtml = sanitizeCustomEmailHtml(draft.html);
  const rendered = renderClientCommunicationTemplate({
    action: "customEmail",
    clientName: recipient.clientName,
    subject: draft.subject,
    html: draft.html,
  });
  return {
    ok: true,
    rendered,
    storedPayload: {
      email: recipient.clientEmail,
      name: recipient.clientName,
      subject: rendered.subject,
      html: sanitizedHtml,
    },
  };
}

export async function resolveDraftTemplate(
  db: Db,
  clientDoc: Record<string, unknown>,
  draft: DesktopCommunicationDraft,
): Promise<ResolvedDraftTemplate> {
  const recipient: ClientRecipientFields = {
    clientName: asCleanString(clientDoc.name),
    clientEmail: asCleanString(clientDoc.email).toLowerCase(),
  };

  switch (draft.action) {
    case "googleReview":
      return resolveGoogleReviewDraft(db, recipient, draft.centerId);
    case "privacyEmail":
      return resolvePrivacyEmailDraft(recipient);
    case "atRiskEmail":
      return resolveAtRiskEmailDraft(recipient);
    case "customEmail":
      return resolveCustomEmailDraft(recipient, draft);
  }
}

export function renderHistoricalCommunicationDoc(
  raw: Record<string, unknown>,
): RenderedClientEmail | null {
  const parsedAction = desktopCommunicationActionSchema.safeParse(raw.action);
  if (!parsedAction.success) return null;

  const payload =
    raw.data && typeof raw.data === "object" ? (raw.data as Record<string, unknown>) : {};
  const clientName = asCleanString(payload.name);
  const clientEmail = asCleanString(payload.email);

  switch (parsedAction.data) {
    case "googleReview":
      return renderClientCommunicationTemplate({
        action: "googleReview",
        clientName,
        centerLabel: asCleanString(payload.centerLabel) || "In&Out Belleza",
        centerPlaceId: asCleanString(payload.centerPlaceId),
      });
    case "privacyEmail":
      return renderClientCommunicationTemplate({
        action: "privacyEmail",
        clientName,
        clientEmail,
      });
    case "atRiskEmail":
      return renderClientCommunicationTemplate({
        action: "atRiskEmail",
        clientName,
      });
    case "customEmail":
      return renderClientCommunicationTemplate({
        action: "customEmail",
        clientName,
        subject: asCleanString(payload.subject) || "Comunicación personalizada",
        html: asCleanString(payload.html),
      });
    case "dayBill":
      return renderClientCommunicationTemplate({
        action: "dayBill",
        clientName,
        billNumber: asCleanString(payload.billNumber),
        dateStr: asCleanString(payload.dateStr),
        url: asCleanString(payload.url),
      });
  }
}
