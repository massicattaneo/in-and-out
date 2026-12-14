import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminQuarterPreviewResponse } from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { formatEuro } from "./quarterUtils";

export interface QuarterBillsTabProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  fromMs: number;
  toMs: number;
  quarterKey?: string;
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
  const [busyAction, setBusyAction] = createSignal<"related" | "emit" | "pdf" | "carryover" | null>(
    null,
  );
  const [confirmEmitOpen, setConfirmEmitOpen] = createSignal(false);
  const [carryOverInput, setCarryOverInput] = createSignal("0");

  createEffect(() => {
    const fromMs = props.fromMs;
    const toMs = props.toMs;
    const quarterKey = props.quarterKey;
    void props.refreshNonce;
    let cancelled = false;

    setLoading(true);
    setError(null);

    void props.adminClient.finance.quarterPreview
      .query({ fromMs, toMs, quarterKey })
      .then((res) => {
        if (!cancelled) {
          setPreview(res);
          setCarryOverInput(String(res.vatSummary.carryOverCreditEur));
        }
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

  const handleSaveCarryOver = async () => {
    const quarterKey = props.quarterKey;
    if (!quarterKey || busyAction()) return;
    const parsed = Number.parseFloat(carryOverInput().replace(",", "."));
    const amount = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;

    setBusyAction("carryover");
    setError(null);
    setStatusMessage(null);
    try {
      await props.adminClient.finance.updateQuarterTaxSettings.mutate({
        quarterKey,
        carryOverVatCreditEur: amount,
      });
      setStatusMessage("IVA a compensar actualizado.");
      props.onBillsUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar el IVA a compensar.");
    } finally {
      setBusyAction(null);
    }
  };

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
      const response = await fetch(`${props.apiBaseUrl}/api/admin/finance/bills-pdf`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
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
            Calculando liquidación Modelo 303 e IVA...
          </div>
        }
      >
        {(data) => {
          const vat = () => data().vatSummary;
          return (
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
                <div
                  class={`rounded-xl border p-2.5 ${
                    vat().isCredit
                      ? "border-sky-200 bg-sky-50/80"
                      : "border-[#56ab29]/30 bg-[#56ab29]/10"
                  }`}
                >
                  <p
                    class={`text-[11px] font-medium ${
                      vat().isCredit ? "text-sky-800" : "text-[#3d7c1c]"
                    }`}
                  >
                    {vat().isCredit ? "IVA a compensar" : "IVA a ingresar"}
                  </p>
                  <p class="mt-0.5 text-base font-bold text-stone-900 tabular-nums">
                    {formatEuro(Math.abs(vat().netVatPayableEur))}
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
                          Entradas totales (IVA incl.)
                        </td>
                        <td class="px-3 py-2 text-right text-stone-900 tabular-nums" colSpan={2}>
                          {formatEuro(data().totals.inputsEur)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Modelo 303 Breakdown */}
                <div class="space-y-2 rounded-xl border border-stone-200 bg-white p-3.5 text-xs">
                  <div class="flex items-center justify-between">
                    <h3 class="font-semibold text-stone-900">Liquidación IVA (Modelo 303)</h3>
                    <span class="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-700">
                      {vat().coverage.coveragePct.toFixed(0)}% verificado
                    </span>
                  </div>

                  {/* Coverage Progress Bar */}
                  <div class="space-y-1">
                    <div class="h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                      <div
                        class="h-full rounded-full bg-[#56ab29] transition-all"
                        style={{ width: `${Math.min(100, vat().coverage.coveragePct)}%` }}
                      />
                    </div>
                    <p class="text-[10px] text-stone-500">
                      {vat().coverage.verifiedCount} de {vat().coverage.totalExpensesCount} gastos
                      operativos clasificados ({vat().coverage.estimatedCount} estimados al 21%)
                    </p>
                  </div>

                  {/* IVA Repercutido */}
                  <div class="space-y-1 border-t border-stone-100 pt-2">
                    <div class="flex justify-between font-medium text-stone-800">
                      <span>
                        IVA Repercutido (21% s/ base {formatEuro(vat().repercutido.baseEur)})
                      </span>
                      <span class="tabular-nums">+{formatEuro(vat().repercutido.vatEur)}</span>
                    </div>
                    <Show when={vat().repercutido.refundsEur > 0}>
                      <p class="text-[10px] text-stone-500">
                        Incluye devoluciones/abonos por {formatEuro(vat().repercutido.refundsEur)}
                      </p>
                    </Show>
                  </div>

                  {/* IVA Soportado */}
                  <div class="space-y-1 border-t border-stone-100 pt-2">
                    <div class="flex justify-between font-medium text-stone-800">
                      <span>
                        IVA Soportado (s/ base {formatEuro(vat().soportado.totalBaseEur)})
                      </span>
                      <span class="text-[#3d7c1c] tabular-nums">
                        −{formatEuro(vat().soportado.totalVatEur)}
                      </span>
                    </div>
                    <div class="flex justify-between text-[11px] text-stone-500">
                      <span>Verificado / Reglas: {formatEuro(vat().soportado.verifiedVatEur)}</span>
                      <span>Estimado: {formatEuro(vat().soportado.estimatedVatEur)}</span>
                    </div>
                  </div>

                  {/* Intra-EU ISP info */}
                  <Show when={vat().intraEuIsp.count > 0}>
                    <div class="rounded-lg bg-sky-50/70 px-2.5 py-1.5 text-[11px] text-sky-900">
                      <span class="font-semibold">
                        Intracomunitario ISP ({vat().intraEuIsp.count}):
                      </span>{" "}
                      Base {formatEuro(vat().intraEuIsp.baseEur)} · IVA autoliquidado{" "}
                      {formatEuro(vat().intraEuIsp.vatEur)} · Impacto neto 0,00 €
                    </div>
                  </Show>

                  {/* Carry-over credit (Casilla 78) */}
                  <div class="flex items-center justify-between gap-2 border-t border-stone-100 pt-2">
                    <label for="carry-over-vat" class="text-stone-600">
                      A compensar Q anterior (Cas. 78)
                    </label>
                    <Show
                      when={props.quarterKey}
                      fallback={
                        <span class="font-medium text-stone-500 tabular-nums">
                          {formatEuro(vat().carryOverCreditEur)}
                        </span>
                      }
                    >
                      <div class="flex items-center gap-1">
                        <input
                          id="carry-over-vat"
                          type="text"
                          inputMode="decimal"
                          value={carryOverInput()}
                          onInput={(e) => setCarryOverInput(e.currentTarget.value)}
                          class="w-20 rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-right text-xs text-stone-900 tabular-nums focus:border-[#56ab29] focus:bg-white focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={busyAction() !== null}
                          onClick={() => void handleSaveCarryOver()}
                          class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                        >
                          OK
                        </button>
                      </div>
                    </Show>
                  </div>

                  {/* Final Result */}
                  <div class="flex justify-between border-t border-stone-200 pt-2 text-sm font-bold text-stone-900">
                    <span>
                      {vat().isCredit ? "Resultado: A compensar" : "Resultado: A ingresar"}
                    </span>
                    <span
                      class={`tabular-nums ${vat().isCredit ? "text-sky-700" : "text-[#3d7c1c]"}`}
                    >
                      {formatEuro(vat().netVatPayableEur)}
                    </span>
                  </div>
                </div>

                {/* Reconciliation alert (POS/Stripe BBVA vs Cash) */}
                <Show when={Math.abs(vat().reconciliationCheck.diffEur) > 10}>
                  <div class="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
                    <span class="font-semibold">Control TPV/Online vs BBVA:</span> Tarjetas caja{" "}
                    {formatEuro(vat().reconciliationCheck.cashCardEur)} vs ingresos TPV/Stripe BBVA{" "}
                    {formatEuro(vat().reconciliationCheck.bbvaPosAndStripeEur)} (dif.{" "}
                    {formatEuro(vat().reconciliationCheck.diffEur)}).
                  </div>
                </Show>

                {/* Non-VAT expenses & IRPF withholdings info */}
                <div class="space-y-1.5 rounded-xl border border-stone-200 bg-stone-50/50 p-3 text-xs">
                  <p class="text-[11px] font-semibold text-stone-500">
                    Otros conceptos (exentos de IVA)
                  </p>
                  <div class="flex justify-between">
                    <span class="text-stone-600">Seguridad Social (0% IVA)</span>
                    <span class="font-medium text-stone-800 tabular-nums">
                      {formatEuro(data().expensesByType.socialSecurityEur)}
                    </span>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-stone-600">Salarios / Nóminas (0% IVA)</span>
                    <span class="font-medium text-stone-800 tabular-nums">
                      {formatEuro(data().expensesByType.salariesEur)}
                    </span>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-stone-600">Tributos e Impuestos (0% IVA)</span>
                    <span class="font-medium text-stone-800 tabular-nums">
                      {formatEuro(data().expensesByType.taxesEur)}
                    </span>
                  </div>
                  <Show
                    when={
                      vat().withholdingsInfo.rentIrpf115Eur > 0 ||
                      vat().withholdingsInfo.professionalIrpf111Eur > 0
                    }
                  >
                    <div class="my-1.5 border-t border-stone-200" />
                    <Show when={vat().withholdingsInfo.rentIrpf115Eur > 0}>
                      <div class="flex justify-between text-violet-800">
                        <span>Retención IRPF Alquileres (Mod. 115)</span>
                        <span class="font-semibold tabular-nums">
                          {formatEuro(vat().withholdingsInfo.rentIrpf115Eur)}
                        </span>
                      </div>
                    </Show>
                    <Show when={vat().withholdingsInfo.professionalIrpf111Eur > 0}>
                      <div class="flex justify-between text-purple-800">
                        <span>Retención IRPF Profesionales (Mod. 111)</span>
                        <span class="font-semibold tabular-nums">
                          {formatEuro(vat().withholdingsInfo.professionalIrpf111Eur)}
                        </span>
                      </div>
                    </Show>
                  </Show>
                </div>

                <Show
                  when={data().toEmitCount > 0}
                  fallback={
                    <Show when={data().allBillNumbers.length > 0}>
                      <div class="rounded-xl border border-stone-200 bg-white p-3">
                        <div class="flex items-center justify-between text-xs">
                          <span class="font-medium text-stone-700">Total facturas emitidas</span>
                          <span class="font-bold text-stone-900">
                            {data().allBillNumbers.length}
                          </span>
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
                      segundos. Debe ejecutarse{" "}
                      <strong>SOLO una vez que el trimestre haya terminado</strong>. ¿Deseas
                      continuar?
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
          );
        }}
      </Show>
    </div>
  );
}
