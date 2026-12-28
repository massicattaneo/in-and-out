import { Navigate, useSearchParams } from "@solidjs/router";
import { readSearchParam } from "../components/trimestres/FinanceShell";

const LEGACY_TAB_ROUTES: Record<string, string> = {
  extractos: "/finanzas/conciliacion",
  conciliacion: "/finanzas/conciliacion",
  recibidas: "/finanzas/conciliacion",
  facturas: "/finanzas/iva",
  iva: "/finanzas/iva",
  gastos: "/finanzas/resumen",
  beneficios: "/finanzas/resumen",
  resumen: "/finanzas/resumen",
};

/**
 * Legacy `/trimestres` redirector that forwards old bookmarks to the simplified `/finanzas/*` pages.
 */
export function TrimestresPage() {
  const [searchParams] = useSearchParams<{ q?: string; tab?: string }>();
  const tab = readSearchParam(searchParams.tab);
  const targetPath = LEGACY_TAB_ROUTES[tab] ?? "/finanzas/conciliacion";
  const q = readSearchParam(searchParams.q);
  return <Navigate href={q ? `${targetPath}?q=${encodeURIComponent(q)}` : targetPath} />;
}
