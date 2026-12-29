import type { AdminApiClient } from "@in-and-out/api-client";
import { Show } from "solid-js";
import { AdminSaveBar } from "../components/shared/AdminSaveBar";
import {
  BookingOnlineSection,
  CashAdjustmentsSection,
  EmployeeHolidaySection,
  OnlineShippingSection,
} from "./ajustes/AjustesFormSections";
import { createAjustesState } from "./ajustes/createAjustesState";
import { FtpImagesCleanupSection } from "./ajustes/FtpImagesCleanupSection";
import { MongoMediaCleanupSection } from "./ajustes/MongoMediaCleanupSection";
import { MongoStorageStatsSection } from "./ajustes/MongoStorageStatsSection";
import { SeasonalAnimationsSection } from "./ajustes/SeasonalAnimationsSection";

export interface AjustesPageProps {
  adminClient: AdminApiClient;
}

export function AjustesPage(props: AjustesPageProps) {
  const state = createAjustesState(() => props.adminClient);

  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
        <div class="mx-auto max-w-3xl space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 class="text-xl font-bold tracking-tight text-stone-900">Ajustes Generales</h1>
              <p class="mt-0.5 text-xs text-stone-500">
                Configuración global de reservas online, ajustes de caja, vacaciones y envíos.
              </p>
            </div>
          </div>

          <Show when={state.loadError()}>
            {(err) => (
              <div
                role="alert"
                class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
              >
                <div class="font-semibold">Error al cargar ajustes</div>
                <div class="mt-1 text-xs">{err()}</div>
                <button
                  type="button"
                  onClick={() => void state.loadSettings()}
                  class="mt-3 cursor-pointer rounded-lg bg-rose-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
                >
                  Reintentar
                </button>
              </div>
            )}
          </Show>

          <Show
            when={!state.loading() && state.settings()}
            fallback={
              <Show when={state.loading()}>
                <div class="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-500">
                  Cargando ajustes...
                </div>
              </Show>
            }
          >
            {(current) => (
              <form
                id="admin-ajustes-form"
                onSubmit={(e) => void state.handleSave(e)}
                class="space-y-4"
              >
                <BookingOnlineSection
                  enabled={state.draft.bookingOnlineEnabled()}
                  onToggle={state.draft.setBookingOnlineEnabled}
                />

                <CashAdjustmentsSection
                  physicalCenters={current().physicalCenters}
                  cashAdjustments={state.draft.cashAdjustments()}
                  onCashChange={state.draft.updateCashForCenter}
                />

                <EmployeeHolidaySection
                  minDaysHolidayRequest={state.draft.minDaysHolidayRequest()}
                  onMinDaysChange={state.draft.setMinDaysHolidayRequest}
                />

                <OnlineShippingSection
                  sendingCharge={state.draft.sendingCharge()}
                  freeChargeLimit={state.draft.freeChargeLimit()}
                  onSendingChargeChange={state.draft.setSendingCharge}
                  onFreeChargeLimitChange={state.draft.setFreeChargeLimit}
                />

                <SeasonalAnimationsSection
                  seasonalAnimations={state.draft.seasonalAnimations()}
                  activeCount={state.draft.activeSeasonalCount()}
                  onToggle={state.draft.toggleSeasonalAnimation}
                />
              </form>
            )}
          </Show>

          <MongoStorageStatsSection adminClient={props.adminClient} />

          <MongoMediaCleanupSection adminClient={props.adminClient} />

          <FtpImagesCleanupSection adminClient={props.adminClient} />
        </div>
      </div>

      <Show when={!state.loading() && state.settings()}>
        <AdminSaveBar
          formId="admin-ajustes-form"
          saving={state.saving()}
          disabled={!state.isDirty()}
          onReset={state.resetChanges}
          label="Guardar cambios"
          error={state.saveError()}
          success={state.saveSuccess()}
        />
      </Show>
    </div>
  );
}
