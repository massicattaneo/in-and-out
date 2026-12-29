import type { AdminApiClient } from "@in-and-out/api-client";
import { FtpImagesCleanupSection } from "./mantenimiento/FtpImagesCleanupSection";
import { MongoHistoryCleanupSection } from "./mantenimiento/MongoHistoryCleanupSection";
import { MongoMediaCleanupSection } from "./mantenimiento/MongoMediaCleanupSection";
import { MongoStorageStatsSection } from "./mantenimiento/MongoStorageStatsSection";

export interface MantenimientoPageProps {
  adminClient: AdminApiClient;
}

export function MantenimientoPage(props: MantenimientoPageProps) {
  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
        <div class="mx-auto max-w-3xl space-y-5">
          <div>
            <h1 class="text-xl font-bold tracking-tight text-stone-900">Mantenimiento</h1>
            <p class="mt-0.5 text-xs text-stone-500">
              Supervisión de almacenamiento en MongoDB y limpieza segura de histórico antiguo e
              imágenes huérfanas.
            </p>
          </div>

          <MongoStorageStatsSection adminClient={props.adminClient} />

          <MongoHistoryCleanupSection adminClient={props.adminClient} />

          <MongoMediaCleanupSection adminClient={props.adminClient} />

          <FtpImagesCleanupSection adminClient={props.adminClient} />
        </div>
      </div>
    </div>
  );
}
