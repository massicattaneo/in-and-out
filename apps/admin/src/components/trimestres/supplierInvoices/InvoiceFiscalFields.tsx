import { BBVA_VAT_PROFILES, type BbvaVatProfile } from "@in-and-out/domain";
import { For } from "solid-js";
import type { InvoiceReviewForm } from "./createInvoiceReviewForm";
import { VAT_PROFILE_LABELS } from "./invoiceFormatting";

export interface InvoiceFiscalFieldsProps {
  form: InvoiceReviewForm;
}

export function InvoiceFiscalFields(props: InvoiceFiscalFieldsProps) {
  return (
    <div class="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
      <label class="col-span-2 space-y-0.5 sm:col-span-2">
        <span class="text-[10px] font-semibold text-stone-500">Proveedor</span>
        <input
          type="text"
          value={props.form.supplier()}
          onInput={(e) => props.form.setSupplier(e.currentTarget.value)}
          class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
        />
      </label>

      <label class="space-y-0.5">
        <span class="text-[10px] font-semibold text-stone-500">NIF / CIF</span>
        <input
          type="text"
          value={props.form.nif()}
          onInput={(e) => props.form.setNif(e.currentTarget.value)}
          class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs uppercase"
        />
      </label>

      <label class="space-y-0.5">
        <span class="text-[10px] font-semibold text-stone-500">Nº Factura</span>
        <input
          type="text"
          value={props.form.invoiceNumber()}
          onInput={(e) => props.form.setInvoiceNumber(e.currentTarget.value)}
          class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
        />
      </label>

      <label class="space-y-0.5 sm:col-span-2">
        <span class="text-[10px] font-semibold text-stone-500">Fecha factura</span>
        <input
          type="date"
          value={props.form.date()}
          onInput={(e) => props.form.setDate(e.currentTarget.value)}
          class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
        />
      </label>

      <label class="space-y-0.5 sm:col-span-2">
        <span class="text-[10px] font-semibold text-stone-500">Perfil IVA</span>
        <select
          value={props.form.profile()}
          onChange={(e) => props.form.setProfile(e.currentTarget.value as BbvaVatProfile)}
          class="w-full rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-xs"
        >
          <For each={BBVA_VAT_PROFILES}>
            {(profile) => <option value={profile}>{VAT_PROFILE_LABELS[profile]}</option>}
          </For>
        </select>
      </label>

      <label class="space-y-0.5">
        <span class="text-[10px] font-semibold text-stone-500">Base (€)</span>
        <input
          type="number"
          step="0.01"
          value={props.form.base()}
          onInput={(e) => props.form.setBase(e.currentTarget.value)}
          class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
        />
      </label>

      <label class="space-y-0.5">
        <span class="text-[10px] font-semibold text-stone-500">Cuota IVA (€)</span>
        <input
          type="number"
          step="0.01"
          value={props.form.vat()}
          onInput={(e) => props.form.setVat(e.currentTarget.value)}
          class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
        />
      </label>

      <label class="space-y-0.5">
        <span class="text-[10px] font-semibold text-stone-500">IRPF (€)</span>
        <input
          type="number"
          step="0.01"
          value={props.form.irpf()}
          onInput={(e) => props.form.setIrpf(e.currentTarget.value)}
          class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
        />
      </label>

      <label class="space-y-0.5">
        <span class="text-[10px] font-semibold text-stone-500">Total (€)</span>
        <input
          type="number"
          step="0.01"
          value={props.form.total()}
          onInput={(e) => props.form.setTotal(e.currentTarget.value)}
          class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
        />
      </label>
    </div>
  );
}
