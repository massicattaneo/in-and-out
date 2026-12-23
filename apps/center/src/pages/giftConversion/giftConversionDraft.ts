import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  desktopClientCreateInputSchema,
  type DesktopClientCreateInput,
  type DesktopClientSummary,
  type DesktopPendingOnlineGift,
} from "@in-and-out/domain";

export type GiftConversionTab = "existing" | "new";

export interface NewClientDraft {
  name: string;
  surname: string;
  tel: string;
  email: string;
  notes: string;
}

export type NewClientValidationResult =
  { ok: true; clientInput: DesktopClientCreateInput } | { ok: false; errorMessage: string };

export function createEmptyNewClientDraft(recipientName?: string): NewClientDraft {
  return {
    name: recipientName ?? "",
    surname: "",
    tel: "",
    email: "",
    notes: "",
  };
}

export function validateNewClientDraft(draft: NewClientDraft): NewClientValidationResult {
  if (!draft.name.trim()) {
    return { ok: false, errorMessage: "El nombre del cliente es obligatorio." };
  }

  const parsed = desktopClientCreateInputSchema.safeParse({
    name: draft.name.trim(),
    surname: draft.surname.trim(),
    tel: draft.tel.trim(),
    email: draft.email.trim(),
    notes: draft.notes.trim(),
    wantsNewsletter: true,
  });
  if (!parsed.success) {
    return {
      ok: false,
      errorMessage: parsed.error.issues[0]?.message ?? "Revisa los datos del cliente.",
    };
  }

  return { ok: true, clientInput: parsed.data };
}

export async function fetchRecipientClients(
  desktopClient: DesktopApiClient,
  query: string,
): Promise<DesktopClientSummary[]> {
  const res = await desktopClient.clients.list.query({
    offset: 0,
    limit: 30,
    ...(query.trim() ? { search: query.trim() } : {}),
  });
  return res.items;
}

export async function convertGiftForClient(params: {
  desktopClient: DesktopApiClient;
  gift: DesktopPendingOnlineGift;
  targetClientId: string;
}): Promise<void> {
  await params.desktopClient.orders.convertGiftToBonus.mutate({
    orderId: params.gift.orderId,
    giftId: params.gift.giftId,
    targetClientId: params.targetClientId,
  });
}

export function formatConversionError(err: unknown, fallbackMessage: string): string {
  return err instanceof Error ? err.message : fallbackMessage;
}
