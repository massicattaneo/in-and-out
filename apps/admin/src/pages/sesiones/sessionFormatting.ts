import type { AdminDesktopSessionItem, DesktopActorKind } from "@in-and-out/domain";

export const KIND_LABELS: Record<DesktopActorKind, string> = {
  admin: "Admin",
  center: "Centro",
  worker: "Empleado",
};

export const KIND_BADGE_CLASSES: Record<DesktopActorKind, string> = {
  admin: "bg-amber-100 text-amber-800 border-amber-200",
  center: "bg-sky-100 text-sky-800 border-sky-200",
  worker: "bg-emerald-100 text-emerald-800 border-emerald-200",
};

export function formatSessionDateTime(ts: number | null | undefined): string {
  if (!ts) return "—";
  try {
    return new Intl.DateTimeFormat("es-ES", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toISOString();
  }
}

export function formatRelativeSessionActivity(ts: number | null | undefined): string {
  if (!ts) return "Sin actividad registrada";
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60_000));
  if (diffMin < 2) return "Ahora mismo";
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `Hace ${diffH} h`;
  const diffD = Math.round(diffH / 24);
  return `Hace ${diffD} día${diffD === 1 ? "" : "s"}`;
}

function detectBrowserName(ua: string): string {
  if (ua.includes("Edg/")) return "Edge";
  if (ua.includes("Chrome/") && !ua.includes("Chromium/")) return "Chrome";
  if (ua.includes("Firefox/")) return "Firefox";
  if (ua.includes("Safari/") && !ua.includes("Chrome/")) return "Safari";
  return "Navegador";
}

function detectOperatingSystem(ua: string): string {
  if (ua.includes("iPhone") || ua.includes("iPad")) return "iOS";
  if (ua.includes("Android")) return "Android";
  if (ua.includes("Mac OS X")) return "macOS";
  if (ua.includes("Windows")) return "Windows";
  if (ua.includes("Linux")) return "Linux";
  return "";
}

export function summarizeSessionUserAgent(ua: string | null): string {
  if (!ua) return "Dispositivo sin identificar";
  const browser = detectBrowserName(ua);
  const os = detectOperatingSystem(ua);
  return os ? `${browser} · ${os}` : browser;
}

export function matchesSessionQuery(
  session: AdminDesktopSessionItem,
  normalizedQuery: string,
): boolean {
  return (
    session.userName.toLowerCase().includes(normalizedQuery) ||
    session.userId.toLowerCase().includes(normalizedQuery) ||
    (session.ip?.toLowerCase().includes(normalizedQuery) ?? false) ||
    (session.userAgent?.toLowerCase().includes(normalizedQuery) ?? false)
  );
}

export function formatBulkRevokeFeedback(revokedCount: number): string {
  if (revokedCount === 0) return "No había otras sesiones activas que cerrar.";
  return `Se han cerrado ${revokedCount} sesión${revokedCount === 1 ? "" : "es"}.`;
}
