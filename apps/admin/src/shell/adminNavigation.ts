export interface AdminNavItem {
  href: string;
  label: string;
  end?: boolean;
}

export interface AdminNavGroup {
  label: string;
  items: ReadonlyArray<AdminNavItem>;
}

export interface AdminBreadcrumb {
  groupLabel: string;
  itemLabel: string;
}

export const ADMIN_DROPDOWN_GROUP_LABELS: ReadonlySet<string> = new Set([
  "Finanzas",
  "Clientes",
  "Equipo",
  "Estudio",
  "Catálogo",
  "Marketing",
  "Sistema",
]);

export const ADMIN_NAV_GROUPS: ReadonlyArray<AdminNavGroup> = [
  {
    label: "Inicio",
    items: [{ href: "/", label: "Inicio", end: true }],
  },
  {
    label: "Estadísticas",
    items: [{ href: "/estadisticas", label: "Estadísticas" }],
  },
  {
    label: "Finanzas",
    items: [
      { href: "/finanzas/conciliacion", label: "Conciliación" },
      { href: "/finanzas/proveedores", label: "Proveedores" },
      { href: "/finanzas/iva", label: "IVA y Facturas" },
      { href: "/finanzas/resumen", label: "Resumen" },
    ],
  },
  {
    label: "Clientes",
    items: [
      { href: "/clientes/fidelizacion", label: "Fidelización" },
      { href: "/clientes/cartera", label: "Cartera y Stats" },
    ],
  },
  {
    label: "Equipo",
    items: [
      { href: "/empleados", label: "Empleados" },
      { href: "/cierres", label: "Cierres" },
      { href: "/calendario", label: "Calendario" },
    ],
  },
  {
    label: "Estudio",
    items: [
      { href: "/centros", label: "Centros" },
      { href: "/equipos", label: "Equipos" },
      { href: "/citas-rapidas", label: "Citas Rápidas" },
    ],
  },
  {
    label: "Catálogo",
    items: [
      { href: "/tratamientos", label: "Tratamientos" },
      { href: "/productos", label: "Productos" },
      { href: "/bonos", label: "Bonos" },
      { href: "/beauty-parties", label: "Beauty Parties" },
      { href: "/fotos", label: "Fotos" },
    ],
  },
  {
    label: "Marketing",
    items: [
      { href: "/promociones", label: "Promociones" },
      { href: "/novedades", label: "Novedades" },
      { href: "/newsletters", label: "Newsletters" },
    ],
  },
  {
    label: "Sistema",
    items: [
      { href: "/ajustes", label: "Ajustes" },
      { href: "/mantenimiento", label: "Mantenimiento" },
      { href: "/fusionar-clientes", label: "Fusionar Clientes" },
      { href: "/logs-citas", label: "Logs de Citas" },
      { href: "/sesiones", label: "Sesiones" },
    ],
  },
];

function matchesNavItem(pathname: string, itemHref: string): boolean {
  return pathname === itemHref || pathname.endsWith(itemHref);
}

const LEGACY_GROUP_FALLBACKS: Record<string, AdminBreadcrumb> = {
  "/clientes": { groupLabel: "Clientes", itemLabel: "Fidelización" },
};

export function isNavGroupActive(
  pathname: string,
  items: ReadonlyArray<Pick<AdminNavItem, "href">>,
): boolean {
  if (items.some((item) => matchesNavItem(pathname, item.href))) return true;
  const legacy = LEGACY_GROUP_FALLBACKS[pathname];
  if (!legacy) return false;
  return items.some((item) => item.href.startsWith(`${pathname}/`));
}

export function resolveActiveSubmenuBreadcrumb(pathname: string): AdminBreadcrumb | null {
  for (const group of ADMIN_NAV_GROUPS) {
    if (!ADMIN_DROPDOWN_GROUP_LABELS.has(group.label)) continue;
    const matched = group.items.find((item) => matchesNavItem(pathname, item.href));
    if (matched) {
      return { groupLabel: group.label, itemLabel: matched.label };
    }
  }
  return LEGACY_GROUP_FALLBACKS[pathname] ?? null;
}
