import type { AdminApiClient } from "@in-and-out/api-client";
import {
  buildMissingInvoiceRequestCopy,
  buildWhatsappSendUrl,
  type AdminEnrichSupplierFromInvoicesResponse,
  type AdminSendInvoiceRequestsBatchResponse,
  type AdminSupplier,
  type MissingInvoiceSupplierGroup,
} from "@in-and-out/domain";
import { createSignal, type Accessor, type Setter } from "solid-js";

export interface InvoiceRequestModalTarget {
  supplierKey?: string;
  bbvaEntryId?: string;
  overrideGroup?: MissingInvoiceSupplierGroup;
}

export interface ComposerSignals {
  selectedBbvaIds: Accessor<string[]>;
  setSelectedBbvaIds: Setter<string[]>;
  supplierName: Accessor<string>;
  setSupplierName: Setter<string>;
  recipientEmail: Accessor<string>;
  setRecipientEmail: Setter<string>;
  recipientWhatsapp: Accessor<string>;
  setRecipientWhatsapp: Setter<string>;
  isReminder: Accessor<boolean>;
  setIsReminder: Setter<boolean>;
  subject: Accessor<string>;
  setSubject: Setter<string>;
  bodyText: Accessor<string>;
  setBodyText: Setter<string>;
}

export function selectInitialGroupKey(
  groups: readonly MissingInvoiceSupplierGroup[],
  target: InvoiceRequestModalTarget | null,
): string | null {
  if (target?.overrideGroup) return target.overrideGroup.supplierKey;
  if (target?.bbvaEntryId) {
    const byBbva = groups.find((g) => g.bbvaItems.some((b) => b.id === target.bbvaEntryId));
    if (byBbva) return byBbva.supplierKey;
  }
  if (target?.supplierKey) {
    const byKey = groups.find((g) => g.supplierKey === target.supplierKey);
    if (byKey) return byKey.supplierKey;
  }
  return groups[0]?.supplierKey ?? null;
}

export function createComposerSignals(): ComposerSignals {
  const [selectedBbvaIds, setSelectedBbvaIds] = createSignal<string[]>([]);
  const [supplierName, setSupplierName] = createSignal("");
  const [recipientEmail, setRecipientEmail] = createSignal("");
  const [recipientWhatsapp, setRecipientWhatsapp] = createSignal("");
  const [isReminder, setIsReminder] = createSignal(false);
  const [subject, setSubject] = createSignal("");
  const [bodyText, setBodyText] = createSignal("");
  return {
    selectedBbvaIds,
    setSelectedBbvaIds,
    supplierName,
    setSupplierName,
    recipientEmail,
    setRecipientEmail,
    recipientWhatsapp,
    setRecipientWhatsapp,
    isReminder,
    setIsReminder,
    subject,
    setSubject,
    bodyText,
    setBodyText,
  };
}

export function syncGreetingWithSupplierName(
  bodyText: string,
  prevName: string,
  nextName: string,
): string {
  const prefix = `Hola equipo de ${prevName},`;
  return bodyText.startsWith(prefix) ? `Hola equipo de ${nextName},${bodyText.slice(prefix.length)}` : bodyText;
}

export function populateComposerForGroup(params: {
  composer: ComposerSignals;
  group: MissingInvoiceSupplierGroup;
  replyToEmail: string;
  onlyBbvaIds?: readonly string[];
}): void {
  const { composer, group, replyToEmail, onlyBbvaIds } = params;
  const chosenIds = onlyBbvaIds?.length
    ? group.bbvaItems.filter((b) => onlyBbvaIds.includes(b.id)).map((b) => b.id)
    : group.bbvaItems.map((b) => b.id);
  const effectiveIds = chosenIds.length > 0 ? chosenIds : group.bbvaItems.map((b) => b.id);
  const reminder = group.requestCount > 0;
  const copy = buildMissingInvoiceRequestCopy({
    supplierName: group.supplierName,
    items: group.bbvaItems.filter((b) => effectiveIds.includes(b.id)),
    replyToEmail,
    isReminder: reminder,
  });

  composer.setSelectedBbvaIds(effectiveIds);
  composer.setSupplierName(group.supplierName);
  composer.setRecipientEmail(group.billingEmail ?? "");
  composer.setRecipientWhatsapp(group.whatsapp ?? group.phone ?? "");
  composer.setIsReminder(reminder);
  composer.setSubject(copy.subject);
  composer.setBodyText(copy.bodyText);
}

function mergeSupplierIntoGroup(
  item: MissingInvoiceSupplierGroup,
  supplier: AdminSupplier,
): MissingInvoiceSupplierGroup {
  return {
    ...item,
    supplierId: supplier.id,
    billingEmail: supplier.billingEmail ?? item.billingEmail,
    phone: supplier.phone ?? item.phone,
    whatsapp: supplier.whatsapp ?? item.whatsapp,
    website: supplier.website ?? item.website,
    contactSource: supplier.contactSource,
  };
}

function applySupplierFieldsToComposer(
  composer: ComposerSignals,
  supplier: AdminSupplier,
): void {
  if (supplier.billingEmail) composer.setRecipientEmail(supplier.billingEmail);
  const waOrPhone = supplier.whatsapp ?? supplier.phone;
  if (waOrPhone) composer.setRecipientWhatsapp(waOrPhone);
}

export async function runEnrichActiveGroupFromInvoices(params: {
  adminClient: AdminApiClient;
  group: MissingInvoiceSupplierGroup;
  composer: ComposerSignals;
  setGroups: Setter<MissingInvoiceSupplierGroup[]>;
  setNotice: (msg: string | null) => void;
  setError: (msg: string | null) => void;
}): Promise<void> {
  const { adminClient, group, composer, setGroups, setNotice, setError } = params;
  try {
    const res: AdminEnrichSupplierFromInvoicesResponse =
      await adminClient.finance.suppliers.enrichFromInvoices.mutate({
        id: group.supplierId ?? undefined,
        supplierKey: group.supplierKey,
        supplierName: composer.supplierName().trim() || group.supplierName,
        supplierNif: group.supplierNif,
        aliases: group.bbvaItems.slice(0, 4).map((b) => b.description),
      });
    setGroups((prev) =>
      prev.map((item) =>
        item.supplierKey === group.supplierKey ? mergeSupplierIntoGroup(item, res.supplier) : item,
      ),
    );
    applySupplierFieldsToComposer(composer, res.supplier);
    if (res.foundFields.length > 0) {
      setNotice(
        `Encontrado en ${res.scannedInvoicesCount} facturas: ${res.foundFields.join(", ")}.`,
      );
    } else if (res.scannedInvoicesCount === 0) {
      setNotice("No hay facturas anteriores de este proveedor para extraer contacto.");
    } else {
      setNotice(
        `Revisadas ${res.scannedInvoicesCount} facturas sin nuevos datos de contacto.`,
      );
    }
  } catch (err) {
    setError(err instanceof Error ? err.message : "No se pudo buscar en las facturas del proveedor.");
  }
}

function buildInitialSupplierAliases(
  group: MissingInvoiceSupplierGroup,
  trimmedName: string,
): string[] | undefined {
  if (group.supplierId) return undefined;
  return Array.from(
    new Set(
      [trimmedName, group.supplierName, ...group.bbvaItems.map((b) => b.description)]
        .map((a) => a.trim())
        .filter(Boolean),
    ),
  ).slice(0, 10);
}

export async function runSaveActiveGroupContact(params: {
  adminClient: AdminApiClient;
  group: MissingInvoiceSupplierGroup;
  composer: ComposerSignals;
  setGroups: Setter<MissingInvoiceSupplierGroup[]>;
  setActiveKey: Setter<string | null>;
  onChanged: () => void;
  setNotice: (msg: string | null) => void;
  setError: (msg: string | null) => void;
}): Promise<void> {
  const { adminClient, group, composer, setGroups, setActiveKey, onChanged, setNotice, setError } =
    params;
  const trimmedName = composer.supplierName().trim();
  if (!trimmedName) {
    setError("El nombre del proveedor no puede estar vacío.");
    return;
  }
  try {
    const saved = await adminClient.finance.suppliers.upsert.mutate({
      id: group.supplierId ?? undefined,
      supplierKey: group.supplierKey,
      name: trimmedName,
      nif: group.supplierNif,
      aliases: buildInitialSupplierAliases(group, trimmedName),
      billingEmail: composer.recipientEmail().trim() || null,
      whatsapp: composer.recipientWhatsapp().trim() || null,
    });
    setGroups((prev) =>
      prev.map((item) =>
        item.supplierKey === group.supplierKey
          ? {
              ...item,
              supplierId: saved.id,
              supplierKey: saved.supplierKey,
              supplierName: saved.name,
              billingEmail: saved.billingEmail,
              whatsapp: saved.whatsapp,
              phone: saved.phone,
              contactSource: saved.contactSource,
            }
          : item,
      ),
    );
    if (saved.supplierKey !== group.supplierKey) setActiveKey(saved.supplierKey);
    composer.setSupplierName(saved.name);
    composer.setRecipientEmail(saved.billingEmail ?? "");
    composer.setRecipientWhatsapp(saved.whatsapp ?? saved.phone ?? "");
    onChanged();
    setNotice("Datos del proveedor guardados.");
  } catch (err) {
    setError(err instanceof Error ? err.message : "No se pudieron guardar los datos del proveedor.");
  }
}

function resolveChannelRecipient(
  channel: "email" | "whatsapp" | "copied",
  composer: ComposerSignals,
): string {
  if (channel === "email") return composer.recipientEmail().trim();
  if (channel === "whatsapp") return composer.recipientWhatsapp().trim();
  return "Manual / Portapapeles";
}

function formatSentNotice(channel: "email" | "whatsapp" | "copied", recipient: string): string {
  if (channel === "email") return `Solicitud enviada por email a ${recipient}.`;
  if (channel === "whatsapp") return `Marcada como solicitada por WhatsApp (${recipient}).`;
  return "Marcada como solicitada.";
}

export async function runCopyRequestText(params: {
  bodyText: string;
  setNotice: (msg: string | null) => void;
  setError: (msg: string | null) => void;
}): Promise<boolean> {
  params.setError(null);
  if (typeof navigator !== "undefined" && navigator.clipboard) {
    await navigator.clipboard.writeText(params.bodyText).catch(() => undefined);
  }
  params.setNotice(
    "Texto copiado. Pulsa «Marcar como solicitada» cuando confirmes que la has enviado.",
  );
  return true;
}

export function runOpenWhatsappRequest(params: {
  recipientWhatsapp: string;
  bodyText: string;
  setNotice: (msg: string | null) => void;
  setError: (msg: string | null) => void;
}): boolean {
  params.setError(null);
  const waUrl = buildWhatsappSendUrl(params.recipientWhatsapp, params.bodyText);
  if (!waUrl) {
    params.setError("Introduce un número de WhatsApp válido (ej. +34612345678).");
    return false;
  }
  window.open(waUrl, "_blank", "noopener,noreferrer");
  params.setNotice(
    "WhatsApp abierto. Pulsa «Marcar como solicitada» cuando confirmes que la has enviado.",
  );
  return true;
}

export async function runSendSingleRequest(params: {
  adminClient: AdminApiClient;
  group: MissingInvoiceSupplierGroup;
  channel: "email" | "whatsapp" | "copied";
  composer: ComposerSignals;
  onChanged: () => void;
  setNotice: (msg: string | null) => void;
  setError: (msg: string | null) => void;
}): Promise<boolean> {
  const { adminClient, group, channel, composer, onChanged, setNotice, setError } = params;
  const recipient = resolveChannelRecipient(channel, composer);

  try {
    await adminClient.finance.suppliers.sendRequest.mutate({
      supplierKey: group.supplierKey,
      supplierId: group.supplierId,
      supplierName: composer.supplierName().trim() || group.supplierName,
      supplierNif: group.supplierNif,
      channel,
      recipient,
      subject: composer.subject(),
      bodyText: composer.bodyText(),
      bbvaEntryIds: composer.selectedBbvaIds(),
      saveContactToSupplier: true,
    });
    onChanged();
    setNotice(formatSentNotice(channel, recipient));
    return true;
  } catch (err) {
    setError(err instanceof Error ? err.message : "No se pudo enviar la solicitud.");
    return false;
  }
}

export async function runSendBatchRequests(params: {
  adminClient: AdminApiClient;
  groups: readonly MissingInvoiceSupplierGroup[];
  onChanged: () => void;
  setBatchResult: (res: AdminSendInvoiceRequestsBatchResponse) => void;
  setNotice: (msg: string | null) => void;
  setError: (msg: string | null) => void;
}): Promise<boolean> {
  try {
    const res = await params.adminClient.finance.suppliers.sendRequestsBatch.mutate({
      items: params.groups.map((g) => ({
        supplierKey: g.supplierKey,
        supplierId: g.supplierId,
        supplierName: g.supplierName,
        supplierNif: g.supplierNif,
        recipientEmail: g.billingEmail!,
        bbvaEntryIds: g.bbvaItems.map((b) => b.id),
        isReminder: g.requestCount > 0,
      })),
    });
    params.setBatchResult(res);
    params.onChanged();
    params.setNotice(
      `Envío en bloque completado: ${res.sentCount} enviados · ${res.failedCount} fallidos.`,
    );
    return true;
  } catch (err) {
    params.setError(
      err instanceof Error ? err.message : "No se pudo completar el envío en bloque.",
    );
    return false;
  }
}
