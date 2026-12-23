import {
  summarizeInvoiceVatLines,
  type BbvaVatProfile,
  type SupplierInvoice,
} from "@in-and-out/domain";
import { createEffect, createSignal, onCleanup, type Accessor } from "solid-js";
import {
  appendVatLineDraft,
  parseOptionalNumber,
  toInvoiceFormSnapshot,
  updateVatLineDraftBase,
  updateVatLineDraftRate,
  updateVatLineDraftVat,
  type InvoiceFormSnapshot,
  type VatLineDraft,
} from "./invoiceFormatting";
import { fetchInvoicePdfBlob } from "./invoiceRequests";

function createFormSignals() {
  const [supplier, setSupplier] = createSignal("");
  const [nif, setNif] = createSignal("");
  const [invoiceNumber, setInvoiceNumber] = createSignal("");
  const [date, setDate] = createSignal("");
  const [profile, setProfile] = createSignal<BbvaVatProfile>("standard_21");
  const [base, setBase] = createSignal("");
  const [vat, setVat] = createSignal("");
  const [irpf, setIrpf] = createSignal("");
  const [total, setTotal] = createSignal("");
  const [vatLines, setVatLines] = createSignal<VatLineDraft[]>([]);

  return {
    supplier,
    setSupplier,
    nif,
    setNif,
    invoiceNumber,
    setInvoiceNumber,
    date,
    setDate,
    profile,
    setProfile,
    base,
    setBase,
    vat,
    setVat,
    irpf,
    setIrpf,
    total,
    setTotal,
    vatLines,
    setVatLines,
  };
}

type FormSignals = ReturnType<typeof createFormSignals>;

function applyInvoiceToForm(fields: FormSignals, inv: SupplierInvoice) {
  const snap = toInvoiceFormSnapshot(inv);
  fields.setSupplier(snap.supplier);
  fields.setNif(snap.nif);
  fields.setInvoiceNumber(snap.invoiceNumber);
  fields.setDate(snap.date);
  fields.setProfile(snap.profile);
  fields.setBase(snap.base);
  fields.setVat(snap.vat);
  fields.setIrpf(snap.irpf);
  fields.setTotal(snap.total);
  fields.setVatLines(snap.vatLines);
}

function readFormSnapshot(fields: FormSignals): InvoiceFormSnapshot {
  return {
    supplier: fields.supplier(),
    nif: fields.nif(),
    invoiceNumber: fields.invoiceNumber(),
    date: fields.date(),
    profile: fields.profile(),
    base: fields.base(),
    vat: fields.vat(),
    irpf: fields.irpf(),
    total: fields.total(),
    vatLines: fields.vatLines(),
  };
}

function createVatLineActions(fields: FormSignals) {
  const syncTotalsFromVatLines = (lines: VatLineDraft[]) => {
    fields.setVatLines(lines);
    if (lines.length === 0) return;
    const summary = summarizeInvoiceVatLines(
      lines.map((l) => ({
        baseEur: parseOptionalNumber(l.baseEur) ?? 0,
        vatEur: parseOptionalNumber(l.vatEur) ?? 0,
      })),
      parseOptionalNumber(fields.irpf()) ?? 0,
    );
    fields.setBase(String(summary.baseEur));
    fields.setVat(String(summary.vatEur));
    fields.setTotal(String(summary.totalEur));
  };

  return {
    addVatLine: () => {
      syncTotalsFromVatLines(appendVatLineDraft(fields.vatLines(), fields.base(), fields.vat()));
    },
    updateVatLineRate: (idx: number, rate: number) => {
      syncTotalsFromVatLines(updateVatLineDraftRate(fields.vatLines(), idx, rate));
    },
    updateVatLineBase: (idx: number, baseEur: string) => {
      syncTotalsFromVatLines(updateVatLineDraftBase(fields.vatLines(), idx, baseEur));
    },
    updateVatLineVat: (idx: number, vatEur: string) => {
      syncTotalsFromVatLines(updateVatLineDraftVat(fields.vatLines(), idx, vatEur));
    },
    removeVatLine: (idx: number) => {
      syncTotalsFromVatLines(fields.vatLines().filter((_, i) => i !== idx));
    },
  };
}

function createPdfPreview(params: {
  apiBaseUrl: () => string;
  selectedInvoice: Accessor<SupplierInvoice | null>;
}) {
  const [pdfBlobUrl, setPdfBlobUrl] = createSignal<string | null>(null);
  const [loadingPdf, setLoadingPdf] = createSignal(false);

  const replaceBlobUrl = (nextUrl: string | null) => {
    setPdfBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
  };

  createEffect(() => {
    const inv = params.selectedInvoice();
    if (!inv || !inv.fileId) {
      replaceBlobUrl(null);
      return;
    }

    let cancelled = false;
    setLoadingPdf(true);
    void fetchInvoicePdfBlob(params.apiBaseUrl(), inv.id)
      .then((blob) => {
        if (!cancelled) replaceBlobUrl(blob ? URL.createObjectURL(blob) : null);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadingPdf(false);
      });

    return () => {
      cancelled = true;
    };
  });

  onCleanup(() => {
    const current = pdfBlobUrl();
    if (current) URL.revokeObjectURL(current);
  });

  return { pdfBlobUrl, loadingPdf };
}

export function createInvoiceReviewForm(params: {
  apiBaseUrl: () => string;
  selectedInvoice: Accessor<SupplierInvoice | null>;
}) {
  const fields = createFormSignals();
  const vatLineActions = createVatLineActions(fields);
  const pdf = createPdfPreview(params);

  createEffect(() => {
    const inv = params.selectedInvoice();
    if (inv) applyInvoiceToForm(fields, inv);
  });

  return {
    ...fields,
    ...vatLineActions,
    readSnapshot: () => readFormSnapshot(fields),
    pdfBlobUrl: pdf.pdfBlobUrl,
    loadingPdf: pdf.loadingPdf,
  };
}

export type InvoiceReviewForm = ReturnType<typeof createInvoiceReviewForm>;
