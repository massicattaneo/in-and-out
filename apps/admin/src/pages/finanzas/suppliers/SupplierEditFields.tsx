import type { SupplierPreferredChannel } from "@in-and-out/domain";

export interface SupplierFormBindings {
  name: () => string;
  setName: (v: string) => void;
  nif: () => string;
  setNif: (v: string) => void;
  billingEmail: () => string;
  setBillingEmail: (v: string) => void;
  phone: () => string;
  setPhone: (v: string) => void;
  whatsapp: () => string;
  setWhatsapp: (v: string) => void;
  website: () => string;
  setWebsite: (v: string) => void;
  preferredChannel: () => SupplierPreferredChannel;
  setPreferredChannel: (v: SupplierPreferredChannel) => void;
  notes: () => string;
  setNotes: (v: string) => void;
}

export function SupplierEditFields(props: { form: SupplierFormBindings }) {
  return (
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div class="sm:col-span-2">
        <label for="sup-name" class="block font-semibold text-stone-600">
          Nombre del proveedor *
        </label>
        <input
          id="sup-name"
          required
          value={props.form.name()}
          onInput={(e) => props.form.setName(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-1.5 text-xs focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div>
        <label for="sup-nif" class="block font-semibold text-stone-600">
          NIF / CIF
        </label>
        <input
          id="sup-nif"
          value={props.form.nif()}
          onInput={(e) => props.form.setNif(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-1.5 text-xs focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div>
        <label for="sup-channel" class="block font-semibold text-stone-600">
          Canal preferido
        </label>
        <select
          id="sup-channel"
          value={props.form.preferredChannel()}
          onChange={(e) =>
            props.form.setPreferredChannel(e.currentTarget.value as SupplierPreferredChannel)
          }
          class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs focus:border-[#56ab29] focus:outline-none"
        >
          <option value="email">Email</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="manual">Manual</option>
        </select>
      </div>

      <div class="sm:col-span-2">
        <label for="sup-email" class="block font-semibold text-stone-600">
          Email facturación
        </label>
        <input
          id="sup-email"
          type="email"
          value={props.form.billingEmail()}
          onInput={(e) => props.form.setBillingEmail(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-1.5 text-xs focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div>
        <label for="sup-phone" class="block font-semibold text-stone-600">
          Teléfono
        </label>
        <input
          id="sup-phone"
          type="tel"
          value={props.form.phone()}
          onInput={(e) => props.form.setPhone(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-1.5 text-xs focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div>
        <label for="sup-wa" class="block font-semibold text-stone-600">
          WhatsApp
        </label>
        <input
          id="sup-wa"
          type="tel"
          placeholder="+34 612 345 678"
          value={props.form.whatsapp()}
          onInput={(e) => props.form.setWhatsapp(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-1.5 text-xs focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div class="sm:col-span-2">
        <label for="sup-web" class="block font-semibold text-stone-600">
          Sitio web
        </label>
        <input
          id="sup-web"
          type="url"
          value={props.form.website()}
          onInput={(e) => props.form.setWebsite(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-1.5 text-xs focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div class="sm:col-span-2">
        <label for="sup-notes" class="block font-semibold text-stone-600">
          Notas internas
        </label>
        <textarea
          id="sup-notes"
          rows={2}
          value={props.form.notes()}
          onInput={(e) => props.form.setNotes(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-1.5 text-xs focus:border-[#56ab29] focus:outline-none"
        />
      </div>
    </div>
  );
}
