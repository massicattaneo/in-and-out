import {
  adminSupplierSchema,
  COMPANY_FISCAL_INFO,
  findDuplicateSupplierReason,
  invoiceRequestRecordSchema,
  isOwnCompanyEmail,
  normalizeHttpUrl,
  normalizeSupplierEmail,
  normalizeSupplierPhone,
  normalizeWhatsappNumber,
  supplierManualLockableFieldSchema,
  type AdminSupplier,
  type InvoiceRequestRecord,
  type SupplierContactSource,
  type SupplierInvoice,
  type SupplierManualLockableField,
  type SupplierPreferredChannel,
} from "@in-and-out/domain";
import { ObjectId, type Db, type WithId } from "mongodb";
import type { EmailInvoicesEnvConfig } from "../../config/env.js";
import { normalizeSupplierNameKey } from "../bbvaReconciliation/learnedPatterns.js";
import { normalizeNifKey } from "../emailInvoiceSync/invoiceDeduplication.js";
import {
  asIdString,
  readNumberOrNow,
  readOptionalNumber,
  readOptionalString,
  readStringArray,
} from "../emailInvoiceSync/invoiceStorage.js";

export const SUPPLIERS_COLLECTION = "suppliers";
export const INVOICE_REQUESTS_COLLECTION = "invoice_requests";

export function resolveInvoiceReplyToEmail(config?: EmailInvoicesEnvConfig): string {
  return config?.info?.user?.trim() || COMPANY_FISCAL_INFO.defaultReplyTo;
}

export function resolveCanonicalSupplierKey(params: {
  name?: string | null;
  nif?: string | null;
  fallbackKey?: string | null;
}): string {
  const nifKey = normalizeNifKey(params.nif ?? null);
  if (nifKey) return `nif:${nifKey}`;
  const nameKey = normalizeSupplierNameKey(params.name ?? "");
  if (nameKey) return `name:${nameKey}`;
  const fallback = params.fallbackKey?.trim();
  if (fallback) return fallback;
  return `name:${Date.now()}`;
}

export function resolvePreferredChannel(params: {
  explicit?: string | null;
  billingEmail?: string | null;
  whatsapp?: string | null;
}): SupplierPreferredChannel {
  if (params.explicit === "email" || params.explicit === "whatsapp" || params.explicit === "manual") {
    return params.explicit;
  }
  if (params.billingEmail) return "email";
  if (params.whatsapp) return "whatsapp";
  return "manual";
}

function normalizeLockedFields(raw: unknown): SupplierManualLockableField[] {
  if (!Array.isArray(raw)) return [];
  const valid: SupplierManualLockableField[] = [];
  for (const item of raw) {
    const parsed = supplierManualLockableFieldSchema.safeParse(item);
    if (parsed.success && !valid.includes(parsed.data)) valid.push(parsed.data);
  }
  return valid;
}

function normalizeContactSource(raw: unknown): SupplierContactSource {
  if (raw === "invoice_ai" || raw === "email_header" || raw === "manual") return raw;
  return "manual";
}

export function normalizeSupplierDoc(doc: Record<string, unknown>): AdminSupplier | null {
  const id = asIdString(doc._id);
  const name = readOptionalString(doc.name);
  if (!id || !name) return null;

  const nif = normalizeNifKey(readOptionalString(doc.nif));
  const supplierKey =
    readOptionalString(doc.supplierKey) ?? resolveCanonicalSupplierKey({ name, nif });
  const billingEmail = normalizeSupplierEmail(readOptionalString(doc.billingEmail));
  const phone = normalizeSupplierPhone(readOptionalString(doc.phone));
  const whatsapp = normalizeWhatsappNumber(readOptionalString(doc.whatsapp));
  const website = normalizeHttpUrl(readOptionalString(doc.website));
  const rawChannel = typeof doc.preferredChannel === "string" ? doc.preferredChannel : null;

  const parsed = adminSupplierSchema.safeParse({
    id,
    supplierKey,
    name,
    nif,
    aliases: readStringArray(doc.aliases),
    billingEmail,
    phone,
    whatsapp,
    website,
    preferredChannel: resolvePreferredChannel({ explicit: rawChannel, billingEmail, whatsapp }),
    notes: readOptionalString(doc.notes),
    contactSource: normalizeContactSource(doc.contactSource),
    manualLockedFields: normalizeLockedFields(doc.manualLockedFields),
    createdAt: readNumberOrNow(doc.createdAt),
    updatedAt: readNumberOrNow(doc.updatedAt),
  });
  return parsed.success ? parsed.data : null;
}

export function normalizeInvoiceRequestDoc(
  doc: Record<string, unknown>,
): InvoiceRequestRecord | null {
  const id = asIdString(doc._id);
  if (!id) return null;
  const parsed = invoiceRequestRecordSchema.safeParse({
    id,
    supplierKey: readOptionalString(doc.supplierKey) ?? "",
    supplierId: readOptionalString(doc.supplierId),
    supplierName: readOptionalString(doc.supplierName) ?? "Proveedor",
    channel: doc.channel ?? "email",
    recipient: typeof doc.recipient === "string" ? doc.recipient : "",
    subject: readOptionalString(doc.subject),
    bodyText: typeof doc.bodyText === "string" ? doc.bodyText : "",
    bbvaEntryIds: readStringArray(doc.bbvaEntryIds),
    totalMissingEur: readOptionalNumber(doc.totalMissingEur) ?? 0,
    reminderNumber: readOptionalNumber(doc.reminderNumber) ?? 1,
    sentAt: readNumberOrNow(doc.sentAt),
    sentByEmail: readOptionalString(doc.sentByEmail),
  });
  return parsed.success ? parsed.data : null;
}

export interface AutomatedSupplierContactPayload {
  supplierKey?: string | null;
  name: string;
  nif?: string | null;
  aliases?: readonly string[];
  billingEmail?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  website?: string | null;
  notes?: string | null;
  source: Exclude<SupplierContactSource, "manual">;
}

export function mergeUniqueAliases(
  existing: readonly string[],
  incoming: readonly string[],
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const raw of [...existing, ...incoming]) {
    const trimmed = raw.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed.slice(0, 160));
    if (result.length >= 30) break;
  }
  return result;
}

async function findExistingSupplierDoc(
  db: Db,
  params: {
    id?: string;
    supplierKey: string;
    nif: string | null;
    name: string;
    billingEmail?: string | null;
    phone?: string | null;
    whatsapp?: string | null;
  },
): Promise<WithId<Record<string, unknown>> | null> {
  const col = db.collection<Record<string, unknown>>(SUPPLIERS_COLLECTION);
  if (params.id && ObjectId.isValid(params.id)) {
    const byId = await col.findOne({ _id: new ObjectId(params.id) });
    if (byId) return byId;
  }
  const orConditions: Record<string, unknown>[] = [{ supplierKey: params.supplierKey }];
  if (params.nif) orConditions.push({ nif: params.nif });
  const nameKey = normalizeSupplierNameKey(params.name);
  if (nameKey) orConditions.push({ supplierKey: `name:${nameKey}` });
  const direct = await col.findOne({ $or: orConditions });
  if (direct) return direct;

  const docs = await col.find({}).toArray();
  return (
    docs.find((doc) => {
      const normalized = normalizeSupplierDoc(doc);
      return normalized !== null && findDuplicateSupplierReason(normalized, params) !== null;
    }) ?? null
  );
}

interface FillableFieldsContext {
  existing: AdminSupplier;
  locked: ReadonlySet<SupplierManualLockableField>;
  payload: AutomatedSupplierContactPayload;
}

function computeNonDestructiveFieldUpdates(ctx: FillableFieldsContext): {
  patch: Record<string, unknown>;
  changedFields: string[];
} {
  const patch: Record<string, unknown> = {};
  const changedFields: string[] = [];
  const entries: Array<[SupplierManualLockableField, string | null, string | null]> = [
    ["nif", ctx.existing.nif, normalizeNifKey(ctx.payload.nif ?? null)],
    ["billingEmail", ctx.existing.billingEmail, normalizeSupplierEmail(ctx.payload.billingEmail)],
    ["phone", ctx.existing.phone, normalizeSupplierPhone(ctx.payload.phone)],
    ["whatsapp", ctx.existing.whatsapp, normalizeWhatsappNumber(ctx.payload.whatsapp)],
    ["website", ctx.existing.website, normalizeHttpUrl(ctx.payload.website)],
    ["notes", ctx.existing.notes, ctx.payload.notes?.trim() || null],
  ];
  for (const [field, current, candidate] of entries) {
    if (!candidate || current || ctx.locked.has(field)) continue;
    patch[field] = candidate;
    changedFields.push(field);
  }
  return { patch, changedFields };
}

function buildNewAutomatedSupplierDoc(
  payload: AutomatedSupplierContactPayload,
  now: number,
): Record<string, unknown> {
  const nif = normalizeNifKey(payload.nif ?? null);
  const name = payload.name.trim().slice(0, 160);
  const supplierKey = resolveCanonicalSupplierKey({
    name,
    nif,
    fallbackKey: payload.supplierKey,
  });
  const billingEmail = normalizeSupplierEmail(payload.billingEmail);
  const phone = normalizeSupplierPhone(payload.phone);
  const whatsapp = normalizeWhatsappNumber(payload.whatsapp);
  const website = normalizeHttpUrl(payload.website);

  return {
    supplierKey,
    name,
    nif,
    aliases: mergeUniqueAliases([name], payload.aliases ?? []),
    billingEmail,
    phone,
    whatsapp,
    website,
    preferredChannel: resolvePreferredChannel({ billingEmail, whatsapp }),
    notes: payload.notes?.trim() || null,
    contactSource: payload.source,
    manualLockedFields: [],
    createdAt: now,
    updatedAt: now,
  };
}

function applyChannelAndSourcePatch(params: {
  patch: Record<string, unknown>;
  changedCount: number;
  existing: AdminSupplier;
  locked: ReadonlySet<SupplierManualLockableField>;
  source: AutomatedSupplierContactPayload["source"];
}): void {
  const { patch, changedCount, existing, locked, source } = params;
  if (changedCount === 0) return;
  if (!locked.has("preferredChannel")) {
    patch.preferredChannel = resolvePreferredChannel({
      billingEmail: (patch.billingEmail as string | null | undefined) ?? existing.billingEmail,
      whatsapp: (patch.whatsapp as string | null | undefined) ?? existing.whatsapp,
    });
  }
  if (existing.contactSource !== "manual") patch.contactSource = source;
}

function buildExistingSupplierUpdatePatch(params: {
  existing: AdminSupplier;
  name: string;
  payload: AutomatedSupplierContactPayload;
  now: number;
}): { patch: Record<string, unknown>; changedFields: string[] } {
  const { existing, name, payload, now } = params;
  const locked = new Set(existing.manualLockedFields);
  const { patch, changedFields } = computeNonDestructiveFieldUpdates({ existing, locked, payload });

  const nextAliases = mergeUniqueAliases(existing.aliases, [name, ...(payload.aliases ?? [])]);
  if (nextAliases.length > existing.aliases.length) patch.aliases = nextAliases;
  applyChannelAndSourcePatch({
    patch,
    changedCount: changedFields.length,
    existing,
    locked,
    source: payload.source,
  });
  if (Object.keys(patch).length > 0) patch.updatedAt = now;
  return { patch, changedFields };
}

/**
 * Creates or enriches a supplier record without overwriting manually locked fields or existing
 * contact data. Returns the upserted supplier plus whether it was created or updated.
 */
export async function upsertSupplierContactFromSource(
  db: Db,
  payload: AutomatedSupplierContactPayload,
  existingId?: string,
  nowMs?: number,
): Promise<{ supplier: AdminSupplier; created: boolean; updatedFields: string[] }> {
  const now = nowMs ?? Date.now();
  const nif = normalizeNifKey(payload.nif ?? null);
  const name = payload.name.trim().slice(0, 160) || "Sin proveedor";
  const supplierKey = resolveCanonicalSupplierKey({ name, nif, fallbackKey: payload.supplierKey });
  const col = db.collection<Record<string, unknown>>(SUPPLIERS_COLLECTION);
  const existingDoc = await findExistingSupplierDoc(db, {
    id: existingId,
    supplierKey,
    nif,
    name,
    billingEmail: payload.billingEmail,
    phone: payload.phone,
    whatsapp: payload.whatsapp,
  });

  if (!existingDoc) {
    const newDoc = buildNewAutomatedSupplierDoc({ ...payload, name, nif, supplierKey }, now);
    const inserted = await col.insertOne(newDoc);
    const normalized = normalizeSupplierDoc({ ...newDoc, _id: inserted.insertedId });
    if (!normalized) throw new Error("Failed to normalize inserted supplier");
    return { supplier: normalized, created: true, updatedFields: [] };
  }

  const existing = normalizeSupplierDoc(existingDoc);
  if (!existing) throw new Error("Failed to normalize existing supplier");
  const { patch, changedFields } = buildExistingSupplierUpdatePatch({ existing, name, payload, now });

  if (Object.keys(patch).length > 0) {
    await col.updateOne({ _id: existingDoc._id }, { $set: patch });
  }
  const refreshed = await col.findOne({ _id: existingDoc._id });
  return {
    supplier: (refreshed ? normalizeSupplierDoc(refreshed) : null) ?? existing,
    created: false,
    updatedFields: changedFields,
  };
}

export async function upsertSupplierFromInvoiceRecord(
  db: Db,
  invoice: Pick<
    SupplierInvoice,
    "supplierName" | "supplierNif" | "supplierEmail" | "supplierPhone" | "supplierWhatsapp" | "supplierWebsite" | "fromName" | "fromEmail"
  >,
): Promise<void> {
  const externalFromName = isOwnCompanyEmail(invoice.fromEmail) ? "" : invoice.fromName.trim();
  const name = invoice.supplierName?.trim() || externalFromName;
  if (!name) return;

  const extractedEmail = normalizeSupplierEmail(invoice.supplierEmail);
  const billingEmail = extractedEmail ?? normalizeSupplierEmail(invoice.fromEmail);
  const source: Exclude<SupplierContactSource, "manual"> =
    extractedEmail || invoice.supplierPhone || invoice.supplierWhatsapp || invoice.supplierWebsite
      ? "invoice_ai"
      : "email_header";

  await upsertSupplierContactFromSource(db, {
    name,
    nif: invoice.supplierNif,
    aliases: [externalFromName, invoice.supplierName ?? ""].filter(Boolean),
    billingEmail,
    phone: invoice.supplierPhone,
    whatsapp: invoice.supplierWhatsapp,
    website: invoice.supplierWebsite,
    source,
  });
}
