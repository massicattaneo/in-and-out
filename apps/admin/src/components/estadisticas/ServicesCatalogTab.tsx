import type { AdminStatisticsOverviewResponse } from "@in-and-out/domain";
import { createSignal } from "solid-js";
import { CatalogTopSalesCard } from "./servicesCatalog/CatalogTopSalesCard";
import { CategoriesProfitabilitySection } from "./servicesCatalog/CategoriesProfitabilitySection";
import { TreatmentsRankingTable } from "./servicesCatalog/TreatmentsRankingTable";

interface ServicesCatalogTabProps {
  data: AdminStatisticsOverviewResponse;
}

export function ServicesCatalogTab(props: ServicesCatalogTabProps) {
  const [selectedCategory, setSelectedCategory] = createSignal<string>("");

  return (
    <div class="space-y-5">
      <CategoriesProfitabilitySection
        categories={props.data.categories}
        selectedCategory={selectedCategory()}
        onSelectCategory={setSelectedCategory}
      />

      <TreatmentsRankingTable
        treatments={props.data.topTreatments}
        selectedCategory={selectedCategory()}
      />

      <div class="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <CatalogTopSalesCard
          title="Top Productos Vendidos"
          subtitle="Artículos retail con más salida en el periodo."
          emptyMessage="Sin ventas de productos registradas en este periodo."
          items={props.data.topProducts}
          badgeTone="neutral"
        />
        <CatalogTopSalesCard
          title="Top Bonos Vendidos"
          subtitle="Packs y tarjetas bono más comprados."
          emptyMessage="Sin ventas de bonos registradas en este periodo."
          items={props.data.topBonuses}
          badgeTone="brand"
        />
      </div>
    </div>
  );
}
