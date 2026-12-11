import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminQuarterPreviewResponse } from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { formatEuro } from "./quarterUtils";

export interface QuarterBillsTabProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
  fromMs: number;
  toMs: number;
  periodLabel: string;
  canEmit: boolean;
  refreshNonce: number;
  onBillsUpdated: () => void;
}

export function QuarterBillsTab(props: QuarterBillsTabProps) {
  const [preview, setPreview] = createSignal<AdminQuarterPreviewResponse | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [statusMessage, setStatusMessage] = createSignal<string | null>(null);
  const [busyAction, setBusyAction] = createSignal<"related" | "emit" | "pdf" | null>(null);
  const [confirmEmitOpen, setConfirmEmitOpen] = createSignal(false);

  createEffect(() => {
    const fromMs = props.fromMs;
    const toMs = props.toMs;
    void props.refreshNonce;
    let cancelled = false;

    setLoading(true);
    setError(null);

    void props.adminClient.finance.quarterPreview
      .query({ fromMs, toMs })
      .then((res) => {
        if (!cancelled) setPreview(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "No se pudo cargar el resumen de facturas.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  });

  const handleGenerate = async (ids: string[], mode: "related" | "emit") => {
    if (ids.length === 0 || busyAction()) return;
    setBusyAction(mode);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await props.adminClient.finance.generateBills.mutate({ ids });
      setConfirmEmitOpen(false);
      setStatusMessage(
        mode === "related"
          ? `Relacionadas actualizadas (${res.updatedEntries} movimientos).`
          : `Facturas generadas correctamente (${res.generatedBills} nuevas facturas, ${res.updatedEntries} movimientos).`,
      );
      props.onBillsUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al generar las facturas.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPdf = async () => {
    const data = preview();
    if (!data || data.allBillNumbers.length === 0 || busyAction()) return;
    setBusyAction("pdf");
    setError(null);
    setStatusMessage(null);
    try {
      const token = props.getBearerToken();
      const response = await fetch(`${props.apiBaseUrl}/api/admin/finance/bills-pdf`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          billNumbers: data.allBillNumbers,
          periodLabel: props.periodLabel,
        }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "No se pudo generar el PDF de facturas.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `facturas-${props.periodLabel.replace(/\s+/g, "-")}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 500);
      setStatusMessage("PDF de facturas descargado.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al descargar el PDF.");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div class="space-y-3">
      <Show when={error()}>
        {(msg) => (
          <p
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>

      <Show when={statusMessage()}>
        {(msg) => (
          <p
            role="status"
            class="rounded-xl border border-[#56ab29]/30 bg-[#56ab29]/10 px-3 py-2 text-xs font-medium text-[#3d7c1c]"
          >
            {msg()}
          </p>
        )}
      </Show>

      <Show
        when={!loading() && preview()}
        fallback={
          <div class="py-10 text-center text-xs text-stone-400">
            Calculando resumen de facturación e IVA...
          </div>
        }
      >
        {(data) => (
          <>
            <div class="grid grid-cols-3 gap-2">
              <div class="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5">
                <p class="text-[11px] font-medium text-stone-500">Emitidas</p>
                <p class="mt-0.5 text-base font-bold text-stone-900 tabular-nums">
                  {data().preemittedCount}
                </p>
              </div>
              <div class="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5">
                <p class="text-[11px] font-medium text-stone-500">Por emitir</p>
                <p class="mt-0.5 text-base font-bold text-stone-900 tabular-nums">
                  {data().toEmitCount}
                </p>
              </div>
              <div class="rounded-xl border border-[#56ab29]/30 bg-[#56ab29]/10 p-2.5">
                <p class="text-[11px] font-medium text-[#3d7c1c]">IVA a pagar</p>
                <p class="mt-0.5 text-base font-bold text-stone-900 tabular-nums">
                  {formatEuro(data().vatPayableEur)}
                </p>
              </div>
            </div>

            <Show when={!data().canPreview}>
              <div class="rounded-xl border border-amber-300 bg-amber-50 p-3.5">
                <div class="flex items-center justify-between gap-2">
                  <p class="text-xs font-semibold text-amber-900">
                    Relacionadas con facturas emitidas
                  </p>
                  <span class="rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-950">
                    {data().relatedToUpdateCount}
                  </span>
                </div>
                <p class="mt-1 text-xs text-amber-800">
                  Hay movimientos del mismo cliente y día que una factura ya emitida. Asócialos
                  antes de revisar o emitir el resto del trimestre.
                </p>
                <Show
                  when={props.canEmit}
                  fallback={
                    <p class="mt-2 text-[11px] font-medium text-amber-900">
                      Selecciona un único trimestre para generar las relacionadas.
                    </p>
                  }
                >
                  <button
                    type="button"
                    disabled={busyAction() !== null}
                    onClick={() => void handleGenerate(data().relatedToUpdateIds, "related")}
                    class="mt-3 w-full cursor-pointer rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busyAction() === "related"
                      ? "Asociando relacionadas..."
                      : `Generar relacionadas (${data().relatedToUpdateCount})`}
                  </button>
                </Show>
              </div>
            </Show>

            <Show when={data().canPreview}>
              <div class="overflow-hidden rounded-xl border border-stone-200">
                <table class="w-full text-left text-xs">
                  <thead class="bg-stone-50 text-[11px] font-semibold text-stone-500">
                    <tr>
                      <th class="px-3 py-2">Centro</th>
                      <th class="px-2 py-2 text-right">Tarjetas</th>
                      <th class="px-2 py-2 text-right">Efectivo</th>
                      <th class="px-3 py-2 text-right">Clientes</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-stone-100">
                    <For each={data().centersBreakdown}>
                      {(row) => (
                        <tr>
                          <td class="px-3 py-2 font-medium text-stone-800">{row.label}</td>
                          <td class="px-2 py-2 text-right text-stone-600 tabular-nums">
                            {formatEuro(row.cardEur)}
                          </td>
                          <td class="px-2 py-2 text-right text-stone-600 tabular-nums">
                            {formatEuro(row.cashEur)}
                          </td>
                          <td class="px-3 py-2 text-right text-stone-600 tabular-nums">
                            {row.newClientsCount}
                          </td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                  <tfoot class="border-t border-stone-200 bg-stone-50 font-semibold text-stone-900">
                    <tr>
                      <td class="px-3 py-2">Totales</td>
                      <td class="px-2 py-2 text-right tabular-nums">
                        {formatEuro(data().totals.cardEur)}
                      </td>
                      <td class="px-2 py-2 text-right tabular-nums">
                        {formatEuro(data().totals.cashEur)}
                      </td>
                      <td class="px-3 py-2 text-right tabular-nums">
                        {data().totals.newClientsCount}
                      </td>
                    </tr>
                    <tr class="border-t border-stone-200 bg-white">
                      <td class="px-3 py-2 text-stone-600" colSpan={2}>
                        Entradas totales
                      </td>
                      <td class="px-3 py-2 text-right text-stone-900 tabular-nums" colSpan={2}>
                        {formatEuro(data().totals.inputsEur)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div class="space-y-1.5 rounded-xl border border-stone-200 bg-stone-50/50 p-3 text-xs">
                <div class="flex justify-between">
                  <span class="text-stone-600">Seguridad Social</span>
                  <span class="font-medium text-stone-800 tabular-nums">
                    {formatEuro(data().expensesByType.socialSecurityEur)}
                  </span>
                </div>
                <div class="flex justify-between">
                  <span class="text-stone-600">Salarios</span>
                  <span class="font-medium text-stone-800 tabular-nums">
                    {formatEuro(data().expensesByType.salariesEur)}
                  </span>
                </div>
                <div class="flex justify-between">
                  <span class="text-stone-600">Tributos e Impuestos</span>
                  <span class="font-medium text-stone-800 tabular-nums">
                    {formatEuro(data().expensesByType.taxesEur)}
                  </span>
                </div>
                <div class="my-1.5 border-t border-stone-200" />
                <div class="flex justify-between">
                  <span class="text-stone-600">Gastos deducibles</span>
                  <span class="font-medium text-stone-800 tabular-nums">
                    {formatEuro(data().expensesByType.deductibleOutputsEur)}
                  </span>
                </div>
                <div class="flex justify-between">
                  <span class="text-stone-600">Sujeto a IVA</span>
                  <span class="font-medium text-stone-800 tabular-nums">
                    {formatEuro(data().vatSubjectEur)}
                  </span>
                </div>
                <div class="my-1.5 border-t border-stone-200" />
                <div class="flex justify-between text-sm font-bold text-stone-900">
                  <span>IVA a pagar (21%)</span>
                  <span class="text-[#3d7c1c] tabular-nums">
                    {formatEuro(data().vatPayableEur)}
                  </span>
                </div>
              </div>

              <Show
                when={data().toEmitCount > 0}
                fallback={
                  <Show when={data().allBillNumbers.length > 0}>
                    <div class="rounded-xl border border-stone-200 bg-white p-3">
                      <div class="flex items-center justify-between text-xs">
                        <span class="font-medium text-stone-700">Total facturas emitidas</span>
                        <span class="font-bold text-stone-900">{data().allBillNumbers.length}</span>
                      </div>
                      <button
                        type="button"
                        disabled={busyAction() !== null}
                        onClick={() => void handleDownloadPdf()}
                        class="mt-2.5 w-full cursor-pointer rounded-xl bg-stone-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busyAction() === "pdf"
                          ? "Preparando PDF de facturas..."
                          : "Descargar facturas (PDF)"}
                      </button>
                    </div>
                  </Show>
                }
              >
                <div class="rounded-xl border border-stone-200 bg-white p-3">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-medium text-stone-700">Facturas pendientes de emitir</span>
                    <span class="font-bold text-stone-900">{data().toEmitCount}</span>
                  </div>
                  <Show
                    when={props.canEmit}
                    fallback={
                      <p class="mt-2 text-[11px] text-stone-500">
                        Selecciona un único trimestre para habilitar la emisión de facturas.
                      </p>
                    }
                  >
                    <button
                      type="button"
                      disabled={busyAction() !== null}
                      onClick={() => setConfirmEmitOpen(true)}
                      class="mt-2.5 w-full cursor-pointer rounded-xl bg-[#56ab29] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {busyAction() === "emit" ? "Generando facturas..." : "Generar facturas"}
                    </button>
                  </Show>
                </div>
              </Show>
            </Show>

            <Show when={confirmEmitOpen()}>
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Confirmar generación de facturas"
                class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
              >
                <div class="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
                  <h3 class="text-base font-semibold text-stone-900">Generación de facturas</h3>
                  <p class="mt-2 text-xs leading-relaxed text-stone-600">
                    El proceso asignará números de factura correlativos a{" "}
                    <strong>{data().toEmitCount}</strong> movimientos y puede tardar varios
                    segundos. Debe ejecutarse <strong>SOLO una vez que el trimestre haya terminado</strong>.
                    ¿Deseas continuar?
                  </p>
                  <div class="mt-4 flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={busyAction() !== null}
                      onClick={() => setConfirmEmitOpen(false)}
                      class="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={busyAction() !== null}
                      onClick={() => void handleGenerate(data().toEmitIds, "emit")}
                      class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
                    >
                      {busyAction() === "emit" ? "Generando..." : "Sí, generar facturas"}
                    </button>
                  </div>
                </div>
              </div>
            </Show>
          </>
        )}
      </Show>
    </div>
  );
}
