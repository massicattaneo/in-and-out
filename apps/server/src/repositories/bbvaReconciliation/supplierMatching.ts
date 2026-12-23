const GENERIC_SUPPLIER_STOPWORDS = new Set([
  "slu",
  "sl",
  "sa",
  "sau",
  "sll",
  "sc",
  "scp",
  "ltd",
  "gmbh",
  "inc",
  "sas",
  "spain",
  "espana",
  "espanola",
  "iberia",
  "iberica",
  "europe",
  "europa",
  "malaga",
  "madrid",
  "barcelona",
  "sevilla",
  "valencia",
  "andalucia",
  "facturas",
  "factura",
  "facturacion",
  "contabilidad",
  "administracion",
  "billing",
  "noreply",
  "info",
  "gmail",
  "hotmail",
  "outlook",
  "yahoo",
  "icloud",
  "live",
  "pago",
  "pagos",
  "tarjeta",
  "transferencia",
  "transferencias",
  "adeudo",
  "domiciliacion",
  "recibo",
  "cuota",
  "compra",
  "compras",
  "comercio",
  "comercial",
  "servicios",
  "servicio",
  "productos",
  "producto",
  "gestion",
  "grupo",
  "centro",
  "centros",
  "belleza",
  "estetica",
  "estetico",
  "esteticos",
  "clinica",
  "salon",
  "cosmetica",
  "cosmeticos",
  "distribucion",
  "distribuciones",
  "suministros",
  "profesional",
  "profesionales",
  "sociedad",
  "limitada",
  "anonima",
  "online",
  "digital",
  "internacional",
  "international",
  "trading",
  "solutions",
  "system",
  "systems",
  "store",
  "shop",
  "tiendas",
  "tienda",
  "local",
  "corriente",
  "mensual",
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
  "hidime",
  "inandout",
  "inandoutbelleza",
  "bbva",
]);

export function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractEmailDomainToken(email: string): string | null {
  const domain = email.toLowerCase().split("@")[1] ?? "";
  if (!domain) return null;
  const parts = domain.split(".").filter(Boolean);
  const base = parts[0] ?? "";
  if (base.length < 4 || GENERIC_SUPPLIER_STOPWORDS.has(base)) return null;
  return base;
}

export function extractSupplierTokens(raw: string, email = ""): string[] {
  const tokens = normalizeSearchText(raw)
    .split(" ")
    .filter(
      (token) =>
        token.length >= 4 && !GENERIC_SUPPLIER_STOPWORDS.has(token) && !/^\d+$/.test(token),
    );
  const domainToken = extractEmailDomainToken(email);
  if (domainToken && !tokens.includes(domainToken)) {
    tokens.push(domainToken);
  }
  return tokens;
}

export function hasSupplierOverlap(
  bbvaText: string,
  invoiceText: string,
  invoiceEmail = "",
): boolean {
  const tokens = extractSupplierTokens(invoiceText, invoiceEmail);
  if (tokens.length === 0) return false;
  const normBbva = normalizeSearchText(bbvaText);
  return tokens.some((token) => normBbva.includes(token));
}

export function hasInvoiceNumberInBbva(
  bbvaDescription: string,
  invoiceNumber: string | null,
): boolean {
  if (!invoiceNumber) return false;
  const cleanNum = invoiceNumber
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (cleanNum.length < 4 || !/\d/.test(cleanNum)) return false;
  // Avoid matching bare 4-digit years like "2026"
  if (/^20\d{2}$/.test(cleanNum)) return false;
  const cleanBbva = bbvaDescription.toLowerCase().replace(/[^a-z0-9]/g, "");
  return cleanBbva.includes(cleanNum);
}
