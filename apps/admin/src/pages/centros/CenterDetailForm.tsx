import type { AdminCenterDetail } from "@in-and-out/domain";
import { Show } from "solid-js";
import { CenterRoomsSection } from "./CenterRoomsSection";

interface CenterGeneralFieldsSectionProps {
  label: string;
  address: string;
  phone: string;
  mobile: string;
  color: string;
  onLabelChange: (value: string) => void;
  onAddressChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  onMobileChange: (value: string) => void;
  onColorChange: (value: string) => void;
}

function CenterGeneralFieldsSection(props: CenterGeneralFieldsSectionProps) {
  return (
    <section class="grid grid-cols-1 gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs sm:grid-cols-2">
      <div>
        <label
          for="center-label"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Nombre corto *
        </label>
        <input
          id="center-label"
          type="text"
          required
          value={props.label}
          onInput={(e) => props.onLabelChange(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
        />
      </div>

      <div>
        <label
          for="center-color"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Color *
        </label>
        <div class="mt-1.5 flex items-center gap-2">
          <input
            id="center-color"
            type="color"
            value={props.color}
            onInput={(e) => props.onColorChange(e.currentTarget.value)}
            class="h-10 w-14 cursor-pointer rounded-xl border border-stone-300 bg-white p-1"
          />
          <input
            aria-label="Código de color hexadecimal"
            type="text"
            value={props.color}
            onInput={(e) => props.onColorChange(e.currentTarget.value)}
            class="w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 font-mono text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
          />
        </div>
      </div>

      <div class="sm:col-span-2">
        <label
          for="center-address"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Dirección
        </label>
        <input
          id="center-address"
          type="text"
          value={props.address}
          onInput={(e) => props.onAddressChange(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
        />
      </div>

      <div>
        <label
          for="center-phone"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Teléfono
        </label>
        <input
          id="center-phone"
          type="text"
          value={props.phone}
          onInput={(e) => props.onPhoneChange(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
        />
      </div>

      <div>
        <label
          for="center-mobile"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Móvil
        </label>
        <input
          id="center-mobile"
          type="text"
          value={props.mobile}
          onInput={(e) => props.onMobileChange(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
        />
      </div>
    </section>
  );
}

export interface CenterDetailFormProps {
  center: AdminCenterDetail;
  label: string;
  address: string;
  phone: string;
  mobile: string;
  color: string;
  rooms: string[];
  newRoom: string;
  onLabelChange: (value: string) => void;
  onAddressChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  onMobileChange: (value: string) => void;
  onColorChange: (value: string) => void;
  onNewRoomChange: (value: string) => void;
  onAddRoom: () => void;
  onRemoveRoom: (roomName: string) => void;
  onSubmit: (event: SubmitEvent) => void;
}

export function CenterDetailForm(props: CenterDetailFormProps) {
  return (
    <div class="mx-auto max-w-3xl p-4 md:p-6">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
        <div class="flex items-center gap-3">
          <span
            class="h-4 w-4 rounded-full border border-black/10"
            style={{ "background-color": props.color }}
          />
          <div>
            <h2 class="text-lg font-bold text-stone-900">{props.center.label}</h2>
            <p class="text-xs text-stone-500">
              ID: <span class="font-mono">{props.center.id}</span> · Índice #{props.center.index}
            </p>
          </div>
        </div>
        <div class="flex items-center gap-1.5">
          <span class="rounded-full bg-stone-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
            {props.center.physical ? "Centro físico" : "Canal online"}
          </span>
          <Show when={props.center.closed}>
            <span class="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
              Cerrado
            </span>
          </Show>
        </div>
      </div>

      <form id="admin-centro-form" onSubmit={(e) => props.onSubmit(e)} class="mt-5 space-y-5">
        <CenterGeneralFieldsSection
          label={props.label}
          address={props.address}
          phone={props.phone}
          mobile={props.mobile}
          color={props.color}
          onLabelChange={(value) => props.onLabelChange(value)}
          onAddressChange={(value) => props.onAddressChange(value)}
          onPhoneChange={(value) => props.onPhoneChange(value)}
          onMobileChange={(value) => props.onMobileChange(value)}
          onColorChange={(value) => props.onColorChange(value)}
        />

        <CenterRoomsSection
          rooms={props.rooms}
          newRoom={props.newRoom}
          roomEquipmentUsage={props.center.roomEquipmentUsage}
          onNewRoomChange={(value) => props.onNewRoomChange(value)}
          onAddRoom={() => props.onAddRoom()}
          onRemoveRoom={(room) => props.onRemoveRoom(room)}
        />

        <section class="rounded-2xl border border-stone-200 bg-stone-50/80 p-4 text-xs text-stone-600">
          <div class="font-semibold text-stone-800">
            Referencias internas de facturación (solo lectura)
          </div>
          <div class="mt-1.5 flex flex-wrap gap-x-6 gap-y-1">
            <span>
              Ref. factura:{" "}
              <strong class="font-mono text-stone-900">{props.center.billRef || "—"}</strong>
            </span>
            <span>
              Ref. BBVA:{" "}
              <strong class="font-mono text-stone-900">{props.center.bbvaRef || "—"}</strong>
            </span>
          </div>
        </section>
      </form>
    </div>
  );
}
