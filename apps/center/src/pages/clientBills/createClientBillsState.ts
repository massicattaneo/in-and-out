import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  stripTrailingSlashes,
  type DesktopBillInfo,
  type DesktopClientBillDay,
  type DesktopClientDetail,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, type Accessor } from "solid-js";
import {
  createBillEmailAction,
  createBillSaveAction,
  createClientBillsLoader,
} from "./clientBillActions";
import { createBillingFormState, type BillingFormState } from "./createBillingFormState";

export type { BillingFormState };

function appendPdfQueryParams(
  apiBaseUrl: string,
  previewPath: string,
  extra: URLSearchParams,
): string {
  const base = stripTrailingSlashes(apiBaseUrl);
  const separator = previewPath.includes("?") ? "&" : "?";
  const suffix = extra.toString();
  return `${base}${previewPath}${suffix ? `${separator}${suffix}` : ""}`;
}

function buildPdfPreviewUrl(apiBaseUrl: string, previewPath: string, revision: number): string {
  const extra = new URLSearchParams();
  if (revision) extra.set("v", String(revision));
  return appendPdfQueryParams(apiBaseUrl, previewPath, extra);
}

function buildPdfDownloadUrl(apiBaseUrl: string, previewPath: string, revision: number): string {
  const extra = new URLSearchParams();
  extra.set("download", "1");
  if (revision) extra.set("v", String(revision));
  return appendPdfQueryParams(apiBaseUrl, previewPath, extra);
}

interface BillDerivedViewParams {
  getApiBaseUrl: Accessor<string>;
  client: Accessor<DesktopClientDetail | null>;
  selectedDay: Accessor<DesktopClientBillDay | null>;
  form: BillingFormState;
  previewRevision: Accessor<number>;
}

function createBillDerivedView(params: BillDerivedViewParams) {
  const hasUnsavedChanges = createMemo(() => params.form.hasUnsavedChanges(params.selectedDay()));
  const canDownloadPdf = createMemo(() => Boolean(params.selectedDay()?.previewPath));

  const canSendEmail = createMemo(() => {
    const detail = params.client();
    const day = params.selectedDay();
    return Boolean(
      detail?.email?.trim() &&
      day?.billNumber &&
      day?.previewPath &&
      params.form.isComplete() &&
      !hasUnsavedChanges(),
    );
  });

  const previewUrl = createMemo(() => {
    const path = params.selectedDay()?.previewPath;
    if (!path) return null;
    return buildPdfPreviewUrl(params.getApiBaseUrl(), path, params.previewRevision());
  });

  const downloadUrl = createMemo(() => {
    const path = params.selectedDay()?.previewPath;
    if (!path) return null;
    return buildPdfDownloadUrl(params.getApiBaseUrl(), path, params.previewRevision());
  });

  return { hasUnsavedChanges, canDownloadPdf, canSendEmail, previewUrl, downloadUrl };
}

function createBillSelectionState(form: BillingFormState) {
  const [client, setClient] = createSignal<DesktopClientDetail | null>(null);
  const [days, setDays] = createSignal<DesktopClientBillDay[]>([]);
  const [lastBillDetails, setLastBillDetails] = createSignal<DesktopBillInfo | null>(null);
  const [selectedDateStr, setSelectedDateStr] = createSignal<string | null>(null);

  const selectedDay = createMemo(() => {
    const dateStr = selectedDateStr();
    return dateStr ? (days().find((d) => d.dateStr === dateStr) ?? null) : null;
  });

  const applyBillSaved = (savedDay: DesktopClientBillDay) => {
    setDays((prev) => prev.map((d) => (d.dateStr === savedDay.dateStr ? savedDay : d)));
    setLastBillDetails(savedDay.billInfo);
  };

  const applyBillsLoaded = (
    detail: DesktopClientDetail,
    loadedDays: DesktopClientBillDay[],
    fallbackDetails: DesktopBillInfo | null,
  ) => {
    setClient(detail);
    setDays(loadedDays);
    setLastBillDetails(fallbackDetails);
    const firstDay = loadedDays[0] ?? null;
    setSelectedDateStr(firstDay?.dateStr ?? null);
    form.populateForDay(firstDay, fallbackDetails, detail);
  };

  const resetOnLoadFailed = () => {
    setClient(null);
    setDays([]);
    setSelectedDateStr(null);
  };

  const selectBillDay = (day: DesktopClientBillDay) => {
    setSelectedDateStr(day.dateStr);
    form.populateForDay(day, lastBillDetails(), client());
  };

  return {
    state: { client, setClient, days, selectedDateStr, selectedDay },
    applyBillSaved,
    applyBillsLoaded,
    resetOnLoadFailed,
    selectBillDay,
  };
}

export interface CreateClientBillsStateParams {
  getDesktopClient: Accessor<DesktopApiClient>;
  getApiBaseUrl: Accessor<string>;
  clientId: Accessor<string>;
}

export function createClientBillsState(params: CreateClientBillsStateParams) {
  const [editClientOpen, setEditClientOpen] = createSignal(false);
  const form = createBillingFormState();
  const selection = createBillSelectionState(form);

  const email = createBillEmailAction({
    getDesktopClient: params.getDesktopClient,
    clientId: params.clientId,
    selectedDay: selection.state.selectedDay,
  });

  const save = createBillSaveAction({
    getDesktopClient: params.getDesktopClient,
    clientId: params.clientId,
    selectedDay: selection.state.selectedDay,
    trimmedFields: form.trimmedFields,
    clearEmailSuccess: email.clearSuccess,
    onBillSaved: selection.applyBillSaved,
  });

  const loader = createClientBillsLoader({
    getDesktopClient: params.getDesktopClient,
    clearTransientNotices: () => {
      save.clearStatus();
      email.clearSuccess();
    },
    onLoaded: selection.applyBillsLoaded,
    onLoadFailed: selection.resetOnLoadFailed,
  });

  const derived = createBillDerivedView({
    getApiBaseUrl: params.getApiBaseUrl,
    client: selection.state.client,
    selectedDay: selection.state.selectedDay,
    form,
    previewRevision: save.previewRevision,
  });

  createEffect(() => {
    void loader.loadClientBills(params.clientId());
  });

  const selectDay = (day: DesktopClientBillDay) => {
    save.clearStatus();
    email.clearStatus();
    selection.selectBillDay(day);
  };

  return {
    ...selection.state,
    editClientOpen,
    setEditClientOpen,
    selectDay,
    form,
    save,
    email,
    loader,
    derived,
  };
}
