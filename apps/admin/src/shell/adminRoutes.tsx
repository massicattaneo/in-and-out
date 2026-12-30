import type { AdminApiClient } from "@in-and-out/api-client";
import type { DesktopUser } from "@in-and-out/domain";
import { Navigate, Route } from "@solidjs/router";
import type { Accessor } from "solid-js";
import { AjustesPage } from "../pages/AjustesPage";
import { BeautyPartiesPage } from "../pages/BeautyPartiesPage";
import { BonosPage } from "../pages/BonosPage";
import { CalendarioPage } from "../pages/CalendarioPage";
import { CentrosPage } from "../pages/CentrosPage";
import { CierresPage } from "../pages/CierresPage";
import { CitasRapidasPage } from "../pages/CitasRapidasPage";
import { ClientesPage } from "../pages/ClientesPage";
import { EmpleadosPage } from "../pages/EmpleadosPage";
import { EquiposPage } from "../pages/EquiposPage";
import { EstadisticasPage } from "../pages/EstadisticasPage";
import { FotosPage } from "../pages/FotosPage";
import { FusionarClientesPage } from "../pages/FusionarClientesPage";
import { HomePage } from "../pages/HomePage";
import { LogsCitasPage } from "../pages/LogsCitasPage";
import { MantenimientoPage } from "../pages/MantenimientoPage";
import { NovedadesPage } from "../pages/NovedadesPage";
import { ProductosPage } from "../pages/ProductosPage";
import { PromocionesPage } from "../pages/PromocionesPage";
import { SesionesPage } from "../pages/SesionesPage";
import { TratamientosPage } from "../pages/TratamientosPage";
import { TrimestresPage } from "../pages/TrimestresPage";
import { FinanceIvaPage } from "../pages/finanzas/FinanceIvaPage";
import { FinanceReconciliationPage } from "../pages/finanzas/FinanceReconciliationPage";
import { FinanceSummaryPage } from "../pages/finanzas/FinanceSummaryPage";
import { FinanceSuppliersPage } from "../pages/finanzas/FinanceSuppliersPage";

export interface AdminRouteDependencies {
  adminClient: Accessor<AdminApiClient>;
  apiBaseUrl: Accessor<string>;
  user: Accessor<DesktopUser | null>;
}

function createFinancePageShells(deps: AdminRouteDependencies) {
  return {
    FinanceReconciliationShell: () => (
      <FinanceReconciliationPage adminClient={deps.adminClient()} apiBaseUrl={deps.apiBaseUrl()} />
    ),
    FinanceSuppliersShell: () => <FinanceSuppliersPage adminClient={deps.adminClient()} />,
    FinanceIvaShell: () => (
      <FinanceIvaPage adminClient={deps.adminClient()} apiBaseUrl={deps.apiBaseUrl()} />
    ),
    FinanceSummaryShell: () => (
      <FinanceSummaryPage adminClient={deps.adminClient()} apiBaseUrl={deps.apiBaseUrl()} />
    ),
  };
}

function createClientShells(deps: AdminRouteDependencies) {
  return {
    ClientesShell: () => (
      <ClientesPage adminClient={deps.adminClient()} defaultTestEmail={deps.user()?.otp[0]} />
    ),
    ClientesFidelizacionShell: () => (
      <ClientesPage adminClient={deps.adminClient()} routeTab="estadisticas" />
    ),
    ClientesCarteraShell: () => (
      <ClientesPage adminClient={deps.adminClient()} routeTab="cartera" />
    ),
    ClientesNewslettersShell: () => (
      <ClientesPage
        adminClient={deps.adminClient()}
        routeTab="newsletters"
        defaultTestEmail={deps.user()?.otp[0]}
      />
    ),
  };
}

function createCatalogAndOperationsShells(deps: AdminRouteDependencies) {
  return {
    HomeShell: () => <HomePage user={deps.user()} adminClient={deps.adminClient()} />,
    TrimestresShell: () => <TrimestresPage />,
    EstadisticasShell: () => <EstadisticasPage adminClient={deps.adminClient()} />,
    ...createClientShells(deps),
    EmpleadosShell: () => (
      <EmpleadosPage adminClient={deps.adminClient()} apiBaseUrl={deps.apiBaseUrl()} />
    ),
    CierresShell: () => <CierresPage adminClient={deps.adminClient()} />,
    CalendarioShell: () => <CalendarioPage adminClient={deps.adminClient()} />,
    CentrosShell: () => <CentrosPage adminClient={deps.adminClient()} />,
    EquiposShell: () => <EquiposPage adminClient={deps.adminClient()} />,
    CitasRapidasShell: () => <CitasRapidasPage adminClient={deps.adminClient()} />,
    TratamientosShell: () => (
      <TratamientosPage adminClient={deps.adminClient()} apiBaseUrl={deps.apiBaseUrl()} />
    ),
    ProductosShell: () => (
      <ProductosPage adminClient={deps.adminClient()} apiBaseUrl={deps.apiBaseUrl()} />
    ),
    BonosShell: () => <BonosPage adminClient={deps.adminClient()} />,
    BeautyPartiesShell: () => (
      <BeautyPartiesPage adminClient={deps.adminClient()} apiBaseUrl={deps.apiBaseUrl()} />
    ),
    FotosShell: () => <FotosPage adminClient={deps.adminClient()} apiBaseUrl={deps.apiBaseUrl()} />,
    PromocionesShell: () => (
      <PromocionesPage adminClient={deps.adminClient()} apiBaseUrl={deps.apiBaseUrl()} />
    ),
    NovedadesShell: () => (
      <NovedadesPage adminClient={deps.adminClient()} apiBaseUrl={deps.apiBaseUrl()} />
    ),
    AjustesShell: () => <AjustesPage adminClient={deps.adminClient()} />,
    MantenimientoShell: () => <MantenimientoPage adminClient={deps.adminClient()} />,
    FusionarClientesShell: () => <FusionarClientesPage adminClient={deps.adminClient()} />,
    LogsCitasShell: () => <LogsCitasPage adminClient={deps.adminClient()} />,
    SesionesShell: () => <SesionesPage adminClient={deps.adminClient()} />,
  };
}

export function renderAdminRoutes(deps: AdminRouteDependencies) {
  const finance = createFinancePageShells(deps);
  const pages = createCatalogAndOperationsShells(deps);

  return (
    <>
      <Route path="/" component={pages.HomeShell} />
      <Route path="/trimestres" component={pages.TrimestresShell} />
      <Route path="/finanzas" component={() => <Navigate href="/finanzas/conciliacion" />} />
      <Route path="/finanzas/conciliacion" component={finance.FinanceReconciliationShell} />
      <Route path="/finanzas/proveedores" component={finance.FinanceSuppliersShell} />
      <Route path="/finanzas/iva" component={finance.FinanceIvaShell} />
      <Route path="/finanzas/resumen" component={finance.FinanceSummaryShell} />
      <Route path="/finanzas/bbva" component={() => <Navigate href="/finanzas/conciliacion" />} />
      <Route
        path="/finanzas/recibidas"
        component={() => <Navigate href="/finanzas/conciliacion" />}
      />
      <Route path="/finanzas/gastos" component={() => <Navigate href="/finanzas/resumen" />} />
      <Route path="/finanzas/beneficios" component={() => <Navigate href="/finanzas/resumen" />} />
      <Route path="/estadisticas" component={pages.EstadisticasShell} />
      <Route path="/clientes" component={pages.ClientesShell} />
      <Route path="/clientes/fidelizacion" component={pages.ClientesFidelizacionShell} />
      <Route path="/clientes/cartera" component={pages.ClientesCarteraShell} />
      <Route path="/clientes/newsletters" component={() => <Navigate href="/newsletters" />} />
      <Route path="/empleados" component={pages.EmpleadosShell} />
      <Route path="/cierres" component={pages.CierresShell} />
      <Route path="/calendario" component={pages.CalendarioShell} />
      <Route path="/centros" component={pages.CentrosShell} />
      <Route path="/equipos" component={pages.EquiposShell} />
      <Route path="/citas-rapidas" component={pages.CitasRapidasShell} />
      <Route path="/tratamientos" component={pages.TratamientosShell} />
      <Route path="/productos" component={pages.ProductosShell} />
      <Route path="/bonos" component={pages.BonosShell} />
      <Route path="/beauty-parties" component={pages.BeautyPartiesShell} />
      <Route path="/fotos" component={pages.FotosShell} />
      <Route path="/promociones" component={pages.PromocionesShell} />
      <Route path="/novedades" component={pages.NovedadesShell} />
      <Route path="/newsletters" component={pages.ClientesNewslettersShell} />
      <Route path="/ajustes" component={pages.AjustesShell} />
      <Route path="/mantenimiento" component={pages.MantenimientoShell} />
      <Route path="/fusionar-clientes" component={pages.FusionarClientesShell} />
      <Route path="/logs-citas" component={pages.LogsCitasShell} />
      <Route path="/sesiones" component={pages.SesionesShell} />
      <Route path="*" component={() => <Navigate href="/" />} />
    </>
  );
}
