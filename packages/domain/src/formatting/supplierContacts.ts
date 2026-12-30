const OWN_HOST_RE = /(?:^|\.)(?:inandoutbelleza|hidime)\.[a-z]{2,}$/i;
const NO_REPLY_LOCAL_PART_RE = /^(?:no[-_.]?reply|donotreply|do[-_.]?not[-_.]?reply|mailer[-_.]?daemon|postmaster|bounces?|notifications?)$/i;
const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const COMPANY_FISCAL_INFO = {
  legalName: "HIDIME BELLEZA S.L.",
  brandName: "In&Out Belleza",
  nif: "B93140986",
  address: "Calle Salitre 11, 29002 Málaga",
  defaultReplyTo: "facturas@inandoutbelleza.com",
} as const;

export function isOwnCompanyEmail(raw: string | null | undefined): boolean {
  const email = raw?.trim().toLowerCase() ?? "";
  const atIndex = email.lastIndexOf("@");
  if (atIndex < 0) return false;
  const domain = email.slice(atIndex + 1);
  return OWN_HOST_RE.test(domain);
}

export function isUsableSupplierEmail(raw: string | null | undefined): boolean {
  const email = raw?.trim().toLowerCase() ?? "";
  if (!SIMPLE_EMAIL_RE.test(email)) return false;
  const [localPart, domain] = email.split("@");
  if (!localPart || !domain) return false;
  if (OWN_HOST_RE.test(domain)) {
    return false;
  }
  return !NO_REPLY_LOCAL_PART_RE.test(localPart);
}

export function normalizeSupplierEmail(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^mailto:/i, "")
    .replace(/[<>(),;]+$/g, "")
    .toLowerCase();
  return isUsableSupplierEmail(cleaned) ? cleaned : null;
}

export function normalizeSupplierPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/[^\d+\s().-]/g, "").replace(/\s+/g, " ");
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return cleaned;
}

export function normalizeWhatsappNumber(raw: string | null | undefined): string | null {
  const phone = normalizeSupplierPhone(raw);
  if (!phone) return null;
  const trimmed = phone.trim();
  const digitsOnly = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) return `+${digitsOnly}`;
  if (digitsOnly.startsWith("00") && digitsOnly.length >= 10) {
    return `+${digitsOnly.slice(2)}`;
  }
  if (digitsOnly.length === 9 && /^[6789]/.test(digitsOnly)) {
    return `+34${digitsOnly}`;
  }
  return `+${digitsOnly}`;
}

export function normalizeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname.includes(".")) return null;
    if (OWN_HOST_RE.test(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function buildWhatsappSendUrl(whatsapp: string, message: string): string | null {
  const normalized = normalizeWhatsappNumber(whatsapp);
  if (!normalized) return null;
  const digits = normalized.replace(/\D/g, "");
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildMissingInvoiceRequestCopy(params: {
  supplierName: string;
  items: ReadonlyArray<{ date: number; description: string; missingEur: number; isPartial?: boolean }>;
  replyToEmail: string;
  isReminder?: boolean;
}): { subject: string; bodyText: string } {
  const count = params.items.length;
  const prefix = params.isReminder ? "Recordatorio: solicitud" : "Solicitud";
  const subject =
    count === 1
      ? `${prefix} de factura pendiente — ${COMPANY_FISCAL_INFO.legalName}`
      : `${prefix} de ${count} facturas pendientes — ${COMPANY_FISCAL_INFO.legalName}`;

  const lines = params.items.map((item) => {
    const dateStr = new Date(item.date).toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
    const amountStr = `${item.missingEur.toFixed(2).replace(".", ",")} €`;
    const suffix = item.isPartial ? " (importe pendiente)" : "";
    return `• ${dateStr} — ${amountStr}${suffix} (${item.description})`;
  });

  const intro = params.isReminder
    ? `Les escribimos de nuevo como recordatorio, ya que todavía no hemos recibido ${
        count === 1 ? "la factura correspondiente al siguiente pago" : "las facturas correspondientes a los siguientes pagos"
      }:`
    : `Necesitamos por favor que nos envíen ${
        count === 1 ? "la factura correspondiente al siguiente pago realizado" : "las facturas correspondientes a los siguientes pagos realizados"
      }:`;

  const bodyText = [
    `Hola equipo de ${params.supplierName},`,
    "",
    intro,
    "",
    ...lines,
    "",
    `Por favor, envíen ${count === 1 ? "la factura en PDF" : "las facturas en PDF"} respondiendo a este correo (${params.replyToEmail}) con los siguientes datos de facturación:`,
    "",
    `Razón social: ${COMPANY_FISCAL_INFO.legalName}`,
    `NIF / CIF: ${COMPANY_FISCAL_INFO.nif}`,
    `Dirección: ${COMPANY_FISCAL_INFO.address}`,
    "",
    "Muchas gracias de antemano,",
    `Administración — ${COMPANY_FISCAL_INFO.brandName}`,
  ].join("\n");

  return { subject, bodyText };
}
