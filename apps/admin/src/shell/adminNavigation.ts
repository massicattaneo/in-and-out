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
    label: "Finanzas",
    items: [
      { href: "/finanzas/bbva", label: "Gastos BBVA" },
      { href: "/finanzas/conciliacion", label: "Conciliación" },
      { href: "/finanzas/iva", label: "Facturas e IVA" },
      { href: "/finanzas/recibidas", label: "Facturas recibidas" },
      { href: "/finanzas/gastos", label: "Dónde va el dinero" },
      { href: "/finanzas/beneficios", label: "Beneficios" },
    ],
  },
  {
    label: "Estadísticas",
    items: [{ href: "/estadisticas", label: "Estadísticas" }],
  },
  {
    label: "Clientes",
    items: [{ href: "/clientes", label: "Clientes" }],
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
    ],
  },
  {
    label: "Sistema",
    items: [
      { href: "/ajustes", label: "Ajustes" },
      { href: "/sesiones", label: "Sesiones" },
    ],
  },
];

export function isNavGroupActive(
  pathname: string,
  items: ReadonlyArray<Pick<AdminNavItem, "href">>,
): boolean {
  return items.some((item) => pathname === item.href || pathname.endsWith(item.href));
}

export function resolveActiveSubmenuBreadcrumb(pathname: string): AdminBreadcrumb | null {
  for (const group of ADMIN_NAV_GROUPS) {
    if (!ADMIN_DROPDOWN_GROUP_LABELS.has(group.label)) continue;
    const matched = group.items.find(
      (item) => pathname === item.href || pathname.endsWith(item.href),
    );
    if (matched) {
      return { groupLabel: group.label, itemLabel: matched.label };
    }
  }
  return null;
}
