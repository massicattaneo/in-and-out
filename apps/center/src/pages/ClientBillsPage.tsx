import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  desktopBillInfoInputSchema,
  stripTrailingSlashes,
  type DesktopBillInfo,
  type DesktopClientBillDay,
  type DesktopClientDetail,
} from "@in-and-out/domain";
import { A, useParams, useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { ConfirmActionDialog } from "./ClientActionDialogs";
import { ClientFormModal } from "./ClientFormModal";
import { formatCurrencyEur, formatLongSpanishDate } from "./cashDateUtils";

export interface ClientBillsPageProps {
  desktopClient: DesktopApiClient;
  apiBaseUrl: string;
}

function emptyBillInfo(): DesktopBillInfo {
  return { name: "", nif: "", address: "", city: "", cap: "" };
}

function buildAbsolutePdfUrl(
  apiBaseUrl: string,
  previewPath: string,
  options: { download?: boolean; revision?: number } = {},
): string {
  const base = stripTrailingSlashes(apiBaseUrl);
  const separator = previewPath.includes("?") ? "&" : "?";
  const extra = new URLSearchParams();
  if (options.download) extra.set("download", "1");
  if (options.revision) extra.set("v", String(options.revision));
  const suffix = extra.toString();
  return `${base}${previewPath}${suffix ? `${separator}${suffix}` : ""}`;
}

/** Client invoices workspace (`/clientes/:id/facturas`). */
export function ClientBillsPage(props: ClientBillsPageProps) {
  const params = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams<{ q?: string }>();
  const clientId = () => decodeURIComponent(params.id ?? "").trim();
  const querySuffix = () => {
    const q = typeof searchParams.q === "string" ? searchParams.q : "";
    return q ? `?q=${encodeURIComponent(q)}` : "";
  };

  const [client, setClient] = createSignal<DesktopClientDetail | null>(null);
  const [days, setDays] = createSignal<DesktopClientBillDay[]>([]);
  const [lastBillInfo, setLastBillInfo] = createSignal<DesktopBillInfo | null>(null);
  const [selectedDateStr, setSelectedDateStr] = createSignal<string | null>(null);

  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [editClientOpen, setEditClientOpen] = createSignal(false);

  const [billName, setBillName] = createSignal("");
  const [billNif, setBillNif] = createSignal("");
  const [billAddress, setBillAddress] = createSignal("");
  const [billCity, setBillCity] = createSignal("");
  const [billCap, setBillCap] = createSignal("");

  const [saving, setSaving] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveNotice, setSaveNotice] = createSignal<string | null>(null);
  const [previewRevision, setPreviewRevision] = createSignal(0);

  const [confirmEmailOpen, setConfirmEmailOpen] = createSignal(false);
  const [sendingEmail, setSendingEmail] = createSignal(false);
  const [emailError, setEmailError] = createSignal<string | null>(null);
  const [emailSuccess, setEmailSuccess] = createSignal<string | null>(null);

  let requestSeq = 0;

  const populateFormForDay = (
    day: DesktopClientBillDay | null,
    fallbackInfo: DesktopBillInfo | null,
    clientDetail: DesktopClientDetail | null,
  ) => {
    const source = day?.billInfo ?? fallbackInfo;
    if (source) {
      setBillName(source.name);
      setBillNif(source.nif);
      setBillAddress(source.address);
      setBillCity(source.city);
      setBillCap(source.cap);
      return;
    }
    const empty = emptyBillInfo();
    const defaultName = clientDetail ? `${clientDetail.name} ${clientDetail.surname}`.trim() : "";
    setBillName(defaultName || empty.name);
    setBillNif(empty.nif);
    setBillAddress(empty.address);
    setBillCity(empty.city);
    setBillCap(empty.cap);
  };

  const loadData = async (id: string) => {
    if (!id) return;
    const seq = ++requestSeq;
    setLoading(true);
    setLoadError(null);
    setSaveError(null);
    setSaveNotice(null);
    setEmailSuccess(null);
    try {
      const [detail, billDaysRes] = await Promise.all([
        props.desktopClient.clients.byId.query({ id }),
        props.desktopClient.clients.billDays.query({ clientId: id }),
      ]);
      if (seq !== requestSeq) return;
      setClient(detail);
      setDays(billDaysRes.days);
      setLastBillInfo(billDaysRes.lastBillInfo);

      const firstDay = billDaysRes.days[0] ?? null;
      setSelectedDateStr(firstDay?.dateStr ?? null);
      populateFormForDay(firstDay, billDaysRes.lastBillInfo, detail);
    } catch (err) {
      if (seq !== requestSeq) return;
      setClient(null);
      setDays([]);
      setSelectedDateStr(null);
      setLoadError(
        err instanceof Error ? err.message : "No se pudieron cargar las facturas del cliente.",
      );
    } finally {
      if (seq === requestSeq) {
        setLoading(false);
      }
    }
  };

  createEffect(() => {
    const id = clientId();
    void loadData(id);
  });

  const selectedDay = createMemo(() => {
    const dateStr = selectedDateStr();
    if (!dateStr) return null;
    return days().find((d) => d.dateStr === dateStr) ?? null;
  });

  const handleSelectDay = (day: DesktopClientBillDay) => {
    setSelectedDateStr(day.dateStr);
    setSaveError(null);
    setSaveNotice(null);
    setEmailError(null);
    setEmailSuccess(null);
    populateFormForDay(day, lastBillInfo(), client());
  };

  const formBillInfo = createMemo<DesktopBillInfo>(() => ({
    name: billName().trim(),
    nif: billNif().trim(),
    address: billAddress().trim(),
    city: billCity().trim(),
    cap: billCap().trim(),
  }));

  const isFormComplete = createMemo(
    () => desktopBillInfoInputSchema.safeParse(formBillInfo()).success,
  );

  const hasUnsavedChanges = createMemo(() => {
    const day = selectedDay();
    if (!day || !day.billInfo) return true;
    const cur = formBillInfo();
    return (
      cur.name !== day.billInfo.name ||
      cur.nif !== day.billInfo.nif ||
      cur.address !== day.billInfo.address ||
      cur.city !== day.billInfo.city ||
      cur.cap !== day.billInfo.cap
    );
  });

  const canDownloadPdf = createMemo(() => Boolean(selectedDay()?.previewPath));

  const canSendEmail = createMemo(() => {
    const detail = client();
    const day = selectedDay();
    return Boolean(
      detail?.email?.trim() &&
      day?.billNumber &&
      day?.previewPath &&
      isFormComplete() &&
      !hasUnsavedChanges(),
    );
  });

  const previewUrl = createMemo(() => {
    const path = selectedDay()?.previewPath;
    if (!path) return null;
    return buildAbsolutePdfUrl(props.apiBaseUrl, path, {
      download: false,
      revision: previewRevision(),
    });
  });

  const downloadUrl = createMemo(() => {
    const path = selectedDay()?.previewPath;
    if (!path) return null;
    return buildAbsolutePdfUrl(props.apiBaseUrl, path, {
      download: true,
      revision: previewRevision(),
    });
  });

  const handleSaveBill = async (event: SubmitEvent) => {
    event.preventDefault();
    const day = selectedDay();
    const id = clientId();
    if (!day || !id || saving()) return;

    const parsed = desktopBillInfoInputSchema.safeParse(formBillInfo());
    if (!parsed.success) {
      setSaveError(parsed.error.issues[0]?.message ?? "Completa todos los datos de facturación.");
      return;
    }

    setSaving(true);
    setSaveError(null);
    setSaveNotice(null);
    setEmailSuccess(null);
    try {
      const result = await props.desktopClient.clients.saveBillInfo.mutate({
        clientId: id,
        dateStr: day.dateStr,
        billInfo: parsed.data,
      });

      setDays((prev) => prev.map((d) => (d.dateStr === result.day.dateStr ? result.day : d)));
      setLastBillInfo(result.day.billInfo);
      setPreviewRevision((n) => n + 1);
      setSaveNotice(`Factura Nº ${result.day.billNumber} guardada.`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "No se pudo guardar la factura.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmSendEmail = async () => {
    const day = selectedDay();
    const id = clientId();
    if (!day || !id || sendingEmail()) return;

    setSendingEmail(true);
    setEmailError(null);
    setEmailSuccess(null);
    try {
      const res = await props.desktopClient.clients.sendBillEmail.mutate({
        clientId: id,
        dateStr: day.dateStr,
      });
      setConfirmEmailOpen(false);
      setEmailSuccess(`Factura ${res.billNumber} enviada a ${res.email}.`);
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : "No se pudo enviar el correo.");
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <section
      aria-label="Facturas del cliente"
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden p-3.5"
    >
      {/* Top navigation bar */}
      <div class="flex shrink-0 items-center justify-between gap-2">
        <div class="flex items-center gap-2.5">
          <A
            href={`/clientes/${encodeURIComponent(clientId())}${querySuffix()}`}
            class="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50 hover:text-stone-900"
          >
            <span aria-hidden="true">←</span>
            <span>Volver a la ficha</span>
          </A>
          <h1 class="text-sm font-semibold tracking-tight text-stone-900">Facturas del cliente</h1>
        </div>

        <button
          type="button"
          disabled={loading()}
          onClick={() => void loadData(clientId())}
          class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading() ? "Cargando..." : "Actualizar"}
        </button>
      </div>

      <Show when={loadError()}>
        {(err) => (
          <div class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <div class="flex items-center justify-between gap-3">
              <span>{err()}</span>
              <button
                type="button"
                onClick={() => void loadData(clientId())}
                class="cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
              >
                Reintentar
              </button>
            </div>
          </div>
        )}
      </Show>

      <Show
        when={!loading()}
        fallback={
          <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-4 text-xs text-stone-500 shadow-xs">
            Cargando días facturables del cliente...
          </div>
        }
      >
        <Show when={client()}>
          {(detail) => (
            <div class="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
              {/* Left column: Client summary + billable days */}
              <div class="flex min-h-0 flex-col gap-2.5 lg:col-span-4 xl:col-span-3">
                {/* Client summary card */}
                <div class="shrink-0 rounded-xl border border-stone-200/80 bg-white p-3 shadow-xs">
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <div class="truncate text-sm font-semibold text-stone-900 capitalize">
                        {detail().name.toLowerCase()} {detail().surname.toLowerCase()}
                      </div>
                      <div class="mt-0.5 text-xs text-stone-600">
                        {detail().tel || "Sin teléfono"}
                      </div>
                      <div class="mt-0.5 truncate text-xs">
                        <Show
                          when={detail().email}
                          fallback={
                            <span class="font-medium text-amber-700">Sin email registrado</span>
                          }
                        >
                          <span class="text-[#36671b]">{detail().email}</span>
                        </Show>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditClientOpen(true)}
                      class="shrink-0 cursor-pointer rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 transition hover:bg-stone-50"
                    >
                      Editar
                    </button>
                  </div>
                </div>

                {/* Billable days list */}
                <div class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-xs">
                  <div class="flex shrink-0 items-center justify-between border-b border-stone-200 px-3 py-2">
                    <span class="text-xs font-semibold tracking-wide text-stone-700 uppercase">
                      Días facturables
                    </span>
                    <span class="rounded-full bg-[#f2f9ee] px-2 py-0.5 text-[11px] font-semibold text-[#36671b]">
                      {days().length}
                    </span>
                  </div>

                  <div class="min-h-0 flex-1 divide-y divide-stone-100 overflow-y-auto">
                    <Show
                      when={days().length > 0}
                      fallback={
                        <div class="p-4 text-center text-xs text-stone-500">
                          Este cliente no tiene movimientos de caja facturables.
                        </div>
                      }
                    >
                      <For each={days()}>
                        {(day) => {
                          const isSelected = () => selectedDateStr() === day.dateStr;
                          return (
                            <button
                              type="button"
                              onClick={() => handleSelectDay(day)}
                              class={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left transition ${
                                isSelected()
                                  ? "bg-[#f2f9ee] ring-1 ring-[#56ab29]/30 ring-inset"
                                  : "hover:bg-stone-50"
                              }`}
                            >
                              <div class="min-w-0">
                                <div class="text-xs font-semibold text-stone-900">
                                  {formatLongSpanishDate(day.dateStr)}
                                </div>
                                <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                                  <span>
                                    {day.entriesCount}{" "}
                                    {day.entriesCount === 1 ? "movimiento" : "movimientos"}
                                  </span>
                                  <Show when={day.billNumber}>
                                    <span class="rounded-full bg-[#d3edc4] px-2 py-0.5 text-[10px] font-semibold text-[#36671b]">
                                      Nº {day.billNumber}
                                    </span>
                                  </Show>
                                </div>
                              </div>
                              <div class="shrink-0 text-right text-xs font-semibold text-stone-900 tabular-nums">
                                {formatCurrencyEur(day.totalAmountEur)}
                              </div>
                            </button>
                          );
                        }}
                      </For>
                    </Show>
                  </div>
                </div>
              </div>

              {/* Middle column: Datos factura form + actions */}
              <div class="flex min-h-0 flex-col overflow-y-auto rounded-xl border border-stone-200/80 bg-white p-4 shadow-xs lg:col-span-4 xl:col-span-4">
                <Show
                  when={selectedDay()}
                  fallback={
                    <div class="flex flex-1 items-center justify-center text-center text-xs text-stone-500">
                      Selecciona un día facturable de la lista para gestionar su factura.
                    </div>
                  }
                >
                  {(day) => (
                    <form onSubmit={(e) => void handleSaveBill(e)} class="flex flex-col gap-3">
                      <div class="border-b border-stone-200 pb-2.5">
                        <div class="flex items-center justify-between gap-2">
                          <h2 class="text-sm font-semibold text-stone-900">Datos factura</h2>
                          <Show
                            when={day().billNumber}
                            fallback={
                              <span class="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600 uppercase">
                                Sin emitir
                              </span>
                            }
                          >
                            <span class="rounded-full bg-[#d3edc4] px-2.5 py-0.5 text-[11px] font-semibold text-[#36671b]">
                              Factura Nº {day().billNumber}
                            </span>
                          </Show>
                        </div>
                        <p class="mt-1 text-xs text-stone-500">
                          {formatLongSpanishDate(day().dateStr)} · Total:{" "}
                          <strong class="font-semibold text-stone-800">
                            {formatCurrencyEur(day().totalAmountEur)}
                          </strong>
                        </p>
                      </div>

                      <div class="space-y-2.5">
                        <div>
                          <label
                            for="bill-info-name"
                            class="block text-[11px] font-semibold text-stone-600 uppercase"
                          >
                            Nombre / Razón social *
                          </label>
                          <input
                            id="bill-info-name"
                            type="text"
                            required
                            value={billName()}
                            onInput={(e) => setBillName(e.currentTarget.value)}
                            placeholder="Nombre completo o empresa"
                            class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            for="bill-info-nif"
                            class="block text-[11px] font-semibold text-stone-600 uppercase"
                          >
                            NIF / CIF *
                          </label>
                          <input
                            id="bill-info-nif"
                            type="text"
                            required
                            value={billNif()}
                            onInput={(e) => setBillNif(e.currentTarget.value)}
                            placeholder="Ej. 12345678A"
                            class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            for="bill-info-address"
                            class="block text-[11px] font-semibold text-stone-600 uppercase"
                          >
                            Dirección *
                          </label>
                          <input
                            id="bill-info-address"
                            type="text"
                            required
                            value={billAddress()}
                            onInput={(e) => setBillAddress(e.currentTarget.value)}
                            placeholder="Calle, número, piso..."
                            class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                          />
                        </div>

                        <div class="grid grid-cols-2 gap-2.5">
                          <div>
                            <label
                              for="bill-info-city"
                              class="block text-[11px] font-semibold text-stone-600 uppercase"
                            >
                              Ciudad *
                            </label>
                            <input
                              id="bill-info-city"
                              type="text"
                              required
                              value={billCity()}
                              onInput={(e) => setBillCity(e.currentTarget.value)}
                              placeholder="Málaga"
                              class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label
                              for="bill-info-cap"
                              class="block text-[11px] font-semibold text-stone-600 uppercase"
                            >
                              Código postal *
                            </label>
                            <input
                              id="bill-info-cap"
                              type="text"
                              required
                              value={billCap()}
                              onInput={(e) => setBillCap(e.currentTarget.value)}
                              placeholder="29002"
                              class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      <Show when={saveError()}>
                        {(msg) => (
                          <p
                            role="alert"
                            class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                          >
                            {msg()}
                          </p>
                        )}
                      </Show>

                      <Show when={saveNotice()}>
                        {(msg) => (
                          <p class="rounded-lg border border-[#56ab29]/30 bg-[#f2f9ee] px-3 py-2 text-xs font-medium text-[#36671b]">
                            {msg()}
                          </p>
                        )}
                      </Show>

                      <Show when={emailSuccess()}>
                        {(msg) => (
                          <p class="rounded-lg border border-[#56ab29]/30 bg-[#f2f9ee] px-3 py-2 text-xs font-medium text-[#36671b]">
                            {msg()}
                          </p>
                        )}
                      </Show>

                      <div class="mt-1 flex flex-col gap-2">
                        <button
                          type="submit"
                          disabled={saving() || !isFormComplete()}
                          class="w-full cursor-pointer rounded-lg bg-[#56ab29] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {saving() ? "Guardando..." : "Guardar / Vista previa"}
                        </button>

                        <div class="grid grid-cols-2 gap-2">
                          <Show
                            when={canDownloadPdf() && downloadUrl()}
                            fallback={
                              <button
                                type="button"
                                disabled
                                class="w-full cursor-not-allowed rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-400"
                              >
                                Descargar PDF
                              </button>
                            }
                          >
                            {(href) => (
                              <a
                                href={href()}
                                target="_blank"
                                rel="noopener noreferrer"
                                class="inline-flex w-full items-center justify-center rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-800 transition hover:bg-stone-50"
                              >
                                Descargar PDF
                              </a>
                            )}
                          </Show>

                          <button
                            type="button"
                            disabled={!canSendEmail() || sendingEmail()}
                            onClick={() => {
                              setEmailError(null);
                              setConfirmEmailOpen(true);
                            }}
                            class="w-full cursor-pointer rounded-lg border border-stone-900 bg-stone-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:border-stone-200 disabled:bg-stone-100 disabled:text-stone-400"
                          >
                            Enviar por correo
                          </button>
                        </div>

                        <Show when={!detail().email?.trim()}>
                          <p class="text-[11px] text-amber-700">
                            Añade un correo electrónico al cliente (botón Editar) para poder enviar
                            la factura por correo.
                          </p>
                        </Show>
                        <Show when={detail().email?.trim() && hasUnsavedChanges()}>
                          <p class="text-[11px] text-stone-500">
                            Guarda los datos de facturación para habilitar el envío por correo.
                          </p>
                        </Show>
                      </div>
                    </form>
                  )}
                </Show>
              </div>

              {/* Right column: Embedded PDF preview */}
              <div class="flex min-h-0 flex-col overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-xs lg:col-span-4 xl:col-span-5">
                <div class="flex shrink-0 items-center justify-between border-b border-stone-200 px-3 py-2">
                  <span class="text-xs font-semibold tracking-wide text-stone-700 uppercase">
                    Vista previa PDF
                  </span>
                  <Show when={selectedDay()?.billNumber}>
                    <span class="text-[11px] font-medium text-stone-500">
                      factura-{selectedDay()?.billNumber}.pdf
                    </span>
                  </Show>
                </div>

                <div class="min-h-0 flex-1 bg-stone-100 p-3">
                  <Show
                    when={previewUrl()}
                    fallback={
                      <div class="flex h-full min-h-[260px] flex-col items-center justify-center rounded-lg border border-dashed border-stone-300 bg-white/70 p-6 text-center text-xs text-stone-500">
                        <p class="font-medium text-stone-700">Sin vista previa disponible</p>
                        <p class="mt-1 max-w-xs">
                          Completa los datos fiscales y pulsa «Guardar / Vista previa» para generar
                          el PDF de la factura.
                        </p>
                      </div>
                    }
                  >
                    {(src) => (
                      <iframe
                        title={`Vista previa factura ${selectedDay()?.billNumber ?? ""}`}
                        src={src()}
                        class="h-full min-h-[360px] w-full rounded-lg border border-stone-200 bg-white"
                      />
                    )}
                  </Show>
                </div>
              </div>
            </div>
          )}
        </Show>
      </Show>

      {/* Quick edit client modal */}
      <ClientFormModal
        open={editClientOpen()}
        mode="edit"
        client={client()}
        desktopClient={props.desktopClient}
        onClose={() => setEditClientOpen(false)}
        onSaved={(updated) => {
          setClient(updated);
          setEditClientOpen(false);
        }}
      />

      {/* Confirm send invoice email dialog */}
      <ConfirmActionDialog
        open={confirmEmailOpen()}
        title="Enviar factura por correo"
        message={`¿Enviar la factura Nº ${selectedDay()?.billNumber ?? ""} a ${client()?.email ?? ""}?`}
        confirmLabel="Sí, enviar factura"
        busy={sendingEmail()}
        error={emailError()}
        onClose={() => {
          if (!sendingEmail()) {
            setConfirmEmailOpen(false);
            setEmailError(null);
          }
        }}
        onConfirm={() => void handleConfirmSendEmail()}
      />
    </section>
  );
}
