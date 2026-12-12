import { Navigate, useSearchParams } from "@solidjs/router";
import { readSearchParam } from "../components/trimestres/FinanceShell";

const LEGACY_TAB_ROUTES: Record<string, string> = {
  extractos: "/finanzas/bbva",
  facturas: "/finanzas/iva",
  recibidas: "/finanzas/recibidas",
  gastos: "/finanzas/gastos",
  beneficios: "/finanzas/beneficios",
};

/**
 * Legacy `/trimestres` redirector that preserves query parameters (`q`, `types`, `vat`, `cat`, `view`)
 * and forwards old `?tab=...` bookmarks to the corresponding dedicated `/finanzas/*` page.
 */
export function TrimestresPage() {
  const [searchParams] = useSearchParams<{
    q?: string;
    tab?: string;
    view?: string;
    types?: string;
    vat?: string;
    cat?: string;
  }>();

  const tab = readSearchParam(searchParams.tab);
  const targetPath = LEGACY_TAB_ROUTES[tab] ?? "/finanzas/bbva";

  const params = new URLSearchParams();
  for (const key of ["q", "view", "types", "vat", "cat"] as const) {
    const val = readSearchParam(searchParams[key]);
    if (val) params.set(key, val);
  }
  if (tab === "extractos") {
    params.set("upload", "1");
  }

  const qs = params.toString();
  return <Navigate href={qs ? `${targetPath}?${qs}` : targetPath} />;
}
