import {
  desktopClientsPageSchema,
  type DesktopClientSummary,
  type DesktopClientsPage,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { normalizeClientDoc } from "./clientRecordParsing.js";

const ACCENT_EQUIVALENTS: Record<string, string> = {
  a: "[aáàäâ]",
  e: "[eéèëê]",
  i: "[iíìïî]",
  o: "[oóòöô]",
  u: "[uúùüû]",
  n: "[nñ]",
  c: "[cç]",
};

function buildAccentInsensitiveWordRegex(word: string): RegExp {
  const folded = word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  let pattern = "";
  for (const ch of folded) {
    const mapped = ACCENT_EQUIVALENTS[ch];
    if (mapped) {
      pattern += mapped;
    } else {
      pattern += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(pattern, "i");
}

function buildDesktopClientsFilter(search?: string): Record<string, unknown> {
  const baseFilter: Record<string, unknown> = {
    deleted: { $ne: true },
    isSmartInactive: { $ne: true },
  };
  const words = (search ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 6);

  if (words.length === 0) return baseFilter;

  const wordFilters = words.map((word) => {
    const rx = buildAccentInsensitiveWordRegex(word);
    return {
      $or: [{ name: rx }, { surname: rx }, { tel: rx }, { email: rx }],
    };
  });

  return {
    ...baseFilter,
    $and: wordFilters,
  };
}

/**
 * Fetches a paginated, case/accent-insensitive sorted slice of active clients for the desktop UI.
 */
export async function fetchDesktopClientsPage(
  db: Db,
  options: { offset?: number; limit?: number; search?: string } = {},
): Promise<DesktopClientsPage> {
  const offset = Math.max(0, Math.trunc(options.offset ?? 0));
  const limit = Math.min(200, Math.max(1, Math.trunc(options.limit ?? 50)));
  const filter = buildDesktopClientsFilter(options.search);
  const usersCol = db.collection("users");

  const [total, rawClients] = await Promise.all([
    usersCol.countDocuments(filter),
    usersCol
      .find(filter, {
        projection: { _id: 1, name: 1, surname: 1, tel: 1, email: 1, user: 1 },
        collation: { locale: "es", strength: 1 },
      })
      .sort({ name: 1, surname: 1, _id: 1 })
      .skip(offset)
      .limit(limit)
      .toArray(),
  ]);

  const items: DesktopClientSummary[] = [];
  for (const raw of rawClients) {
    const normalized = normalizeClientDoc(raw as Record<string, unknown>);
    if (normalized) items.push(normalized);
  }

  const nextOffset =
    rawClients.length > 0 && offset + rawClients.length < total ? offset + rawClients.length : null;

  return desktopClientsPageSchema.parse({
    items,
    total,
    nextOffset,
  });
}
