import type { AdminApiClient } from "@in-and-out/api-client";
import { Show } from "solid-js";
import { CierresFilterBar } from "./cierres/CierresFilterBar";
import { CierresHeader } from "./cierres/CierresHeader";
import { CierresTable } from "./cierres/CierresTable";
import { CreateClosureModal } from "./cierres/CreateClosureModal";
import { DeleteClosureModal } from "./cierres/DeleteClosureModal";
import { createCierresState } from "./cierres/createCierresState";

export interface CierresPageProps {
  adminClient: AdminApiClient;
}

export function CierresPage(props: CierresPageProps) {
  const state = createCierresState(() => props.adminClient);

  return (
    <section
      aria-label="Festividades y Cierres"
      class="flex h-full flex-col overflow-y-auto bg-[#eeeeee] p-4 md:p-6"
    >
      <div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
        <CierresHeader onOpenCreate={state.createModal.openModal} />

        <CierresFilterBar
          selectedYear={state.selectedYear()}
          availableYears={state.availableYears()}
          onYearChange={state.setSelectedYear}
          selectedCenter={state.selectedCenter()}
          centers={state.centers()}
          onCenterChange={state.setSelectedCenter}
          selectedType={state.selectedType()}
          onTypeChange={state.setSelectedType}
          searchQuery={state.searchQuery()}
          onSearchChange={state.setSearchQuery}
        />

        <Show when={state.error()}>
          {(err) => (
            <div
              role="alert"
              class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
            >
              {err()}
            </div>
          )}
        </Show>

        <CierresTable
          loading={state.loading()}
          selectedYear={state.selectedYear()}
          items={state.visibleItems()}
          centerColorMap={state.centerColorMap()}
          onRequestDelete={state.deleteModal.requestDelete}
        />
      </div>

      <CreateClosureModal
        open={state.createModal.open()}
        type={state.createModal.type()}
        description={state.createModal.description()}
        fromDate={state.createModal.fromDate()}
        toDate={state.createModal.toDate()}
        centers={state.centers()}
        centerIndexes={state.createModal.centerIndexes()}
        error={state.createModal.error()}
        saving={state.createModal.saving()}
        onDescriptionChange={state.createModal.setDescription}
        onFromDateChange={state.createModal.updateFromDate}
        onToDateChange={state.createModal.setToDate}
        onToggleCenter={state.createModal.toggleCenter}
        onSelectDefaultCenters={state.createModal.selectDefaultCenters}
        onClearCenters={state.createModal.clearCenters}
        onClose={state.createModal.closeModal}
        onSubmit={(event) => void state.createModal.submit(event)}
      />

      <DeleteClosureModal
        target={state.deleteModal.target()}
        deleting={state.deleteModal.deleting()}
        onCancel={state.deleteModal.cancelDelete}
        onConfirm={() => void state.deleteModal.confirm()}
      />
    </section>
  );
}
