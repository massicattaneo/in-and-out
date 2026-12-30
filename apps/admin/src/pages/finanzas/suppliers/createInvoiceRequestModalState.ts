import type { AdminApiClient } from "@in-and-out/api-client";
import {
  buildMissingInvoiceRequestCopy,
  COMPANY_FISCAL_INFO,
  type AdminSendInvoiceRequestsBatchResponse,
  type MissingInvoiceSupplierGroup,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal } from "solid-js";
import {
  createComposerSignals,
  populateComposerForGroup,
  runCopyRequestText,
  runEnrichActiveGroupFromInvoices,
  runOpenWhatsappRequest,
  runSaveActiveGroupContact,
  runSendBatchRequests,
  runSendSingleRequest,
  selectInitialGroupKey,
  syncGreetingWithSupplierName,
  type ComposerSignals,
  type InvoiceRequestModalTarget,
} from "./invoiceRequestActions";
import {
  matchesRequestGroupFilter,
  type RequestGroupFilter,
} from "./supplierPresentation";

export type { InvoiceRequestModalTarget };

export interface CreateInvoiceRequestModalStateParams {
  getAdminClient: () => AdminApiClient;
  getOpen: () => boolean;
  getPeriod: () => { fromMs: number; toMs: number };
  getTarget: () => InvoiceRequestModalTarget | null;
  onChanged: () => void;
}

function createModalCoreSignals() {
  const [groups, setGroups] = createSignal<MissingInvoiceSupplierGroup[]>([]);
  const [replyToEmail, setReplyToEmail] = createSignal<string>(COMPANY_FISCAL_INFO.defaultReplyTo);
  const [aiAvailable, setAiAvailable] = createSignal(false);
  const [loading, setLoading] = createSignal(false);
  const [sending, setSending] = createSignal(false);
  const [enriching, setEnriching] = createSignal(false);
  const [savingContact, setSavingContact] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [notice, setNotice] = createSignal<string | null>(null);
  const [filter, setFilter] = createSignal<RequestGroupFilter>("all");
  const [search, setSearch] = createSignal("");
  const [activeKey, setActiveKey] = createSignal<string | null>(null);
  const [batchMode, setBatchMode] = createSignal(false);
  const [batchExcludedKeys, setBatchExcludedKeys] = createSignal<string[]>([]);
  const [batchResult, setBatchResult] = createSignal<AdminSendInvoiceRequestsBatchResponse | null>(
    null,
  );
  const [pendingManualChannel, setPendingManualChannel] = createSignal<
    "whatsapp" | "copied" | null
  >(null);
  return {
    groups,
    setGroups,
    replyToEmail,
    setReplyToEmail,
    aiAvailable,
    setAiAvailable,
    loading,
    setLoading,
    sending,
    setSending,
    enriching,
    setEnriching,
    savingContact,
    setSavingContact,
    error,
    setError,
    notice,
    setNotice,
    filter,
    setFilter,
    search,
    setSearch,
    activeKey,
    setActiveKey,
    batchMode,
    setBatchMode,
    batchExcludedKeys,
    setBatchExcludedKeys,
    batchResult,
    setBatchResult,
    pendingManualChannel,
    setPendingManualChannel,
  };
}

function createGroupLoader(
  params: CreateInvoiceRequestModalStateParams,
  core: ReturnType<typeof createModalCoreSignals>,
  composer: ComposerSignals,
) {
  return async (preserveKey?: string | null) => {
    const target = params.getTarget();
    if (target?.overrideGroup) {
      core.setGroups([target.overrideGroup]);
      core.setActiveKey(target.overrideGroup.supplierKey);
      populateComposerForGroup({
        composer,
        group: target.overrideGroup,
        replyToEmail: core.replyToEmail(),
      });
      core.setLoading(false);
      return;
    }

    core.setLoading(true);
    core.setError(null);
    try {
      const res = await params.getAdminClient().finance.suppliers.missingGroups.query(
        params.getPeriod(),
      );
      core.setGroups(res.groups);
      core.setReplyToEmail(res.replyToEmail);
      core.setAiAvailable(res.aiAvailable);
      const nextKey =
        (preserveKey && res.groups.some((g) => g.supplierKey === preserveKey)
          ? preserveKey
          : selectInitialGroupKey(res.groups, target)) ?? null;
      core.setActiveKey(nextKey);
      const selected = res.groups.find((g) => g.supplierKey === nextKey);
      if (selected) {
        populateComposerForGroup({
          composer,
          group: selected,
          replyToEmail: res.replyToEmail,
          onlyBbvaIds: target?.bbvaEntryId ? [target.bbvaEntryId] : undefined,
        });
      }
    } catch (err) {
      core.setError(err instanceof Error ? err.message : "No se pudieron cargar las pendientes.");
    } finally {
      core.setLoading(false);
    }
  };
}

function createDraftSelectionHelpers(
  core: ReturnType<typeof createModalCoreSignals>,
  composer: ComposerSignals,
  activeGroup: () => MissingInvoiceSupplierGroup | null,
) {
  const regenerateDraft = (nextIds: string[], nextReminder: boolean) => {
    const group = activeGroup();
    if (!group || nextIds.length === 0) return;
    composer.setSelectedBbvaIds(nextIds);
    composer.setIsReminder(nextReminder);
    const copy = buildMissingInvoiceRequestCopy({
      supplierName: composer.supplierName().trim() || group.supplierName,
      items: group.bbvaItems.filter((b) => nextIds.includes(b.id)),
      replyToEmail: core.replyToEmail(),
      isReminder: nextReminder,
    });
    composer.setSubject(copy.subject);
    composer.setBodyText(copy.bodyText);
  };

  return {
    updateSupplierName: (next: string) => {
      const prev = composer.supplierName().trim() || activeGroup()?.supplierName || "";
      composer.setSupplierName(next);
      const nextTrimmed = next.trim();
      if (prev && nextTrimmed && prev !== nextTrimmed) {
        composer.setBodyText((body) => syncGreetingWithSupplierName(body, prev, nextTrimmed));
      }
    },
    selectGroup: (supplierKey: string) => {
      core.setBatchMode(false);
      core.setActiveKey(supplierKey);
      core.setPendingManualChannel(null);
      core.setError(null);
      core.setNotice(null);
      const group = core.groups().find((g) => g.supplierKey === supplierKey);
      if (group) populateComposerForGroup({ composer, group, replyToEmail: core.replyToEmail() });
    },
    toggleBbvaItem: (entryId: string) => {
      const current = composer.selectedBbvaIds();
      const next = current.includes(entryId)
        ? current.filter((id) => id !== entryId)
        : [...current, entryId];
      regenerateDraft(next, composer.isReminder());
    },
    setReminderMode: (next: boolean) => regenerateDraft(composer.selectedBbvaIds(), next),
    toggleBatchExclude: (key: string) =>
      core.setBatchExcludedKeys((prev) =>
        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
      ),
  };
}

interface ModalMutationDeps {
  stateParams: CreateInvoiceRequestModalStateParams;
  core: ReturnType<typeof createModalCoreSignals>;
  composer: ComposerSignals;
  activeGroup: () => MissingInvoiceSupplierGroup | null;
  filteredGroups: () => MissingInvoiceSupplierGroup[];
  readyForBatchGroups: () => MissingInvoiceSupplierGroup[];
  loadGroups: (preserveKey?: string | null) => Promise<void>;
}

function createContactActions(deps: ModalMutationDeps) {
  const enrichActiveFromInvoices = async () => {
    const group = deps.activeGroup();
    if (!group || deps.core.enriching()) return;
    deps.core.setEnriching(true);
    deps.core.setError(null);
    deps.core.setNotice(null);
    await runEnrichActiveGroupFromInvoices({
      adminClient: deps.stateParams.getAdminClient(),
      group,
      composer: deps.composer,
      setGroups: deps.core.setGroups,
      setNotice: deps.core.setNotice,
      setError: deps.core.setError,
    });
    deps.core.setEnriching(false);
  };

  const saveActiveContact = async () => {
    const group = deps.activeGroup();
    if (!group || deps.core.savingContact()) return;
    deps.core.setSavingContact(true);
    deps.core.setError(null);
    deps.core.setNotice(null);
    await runSaveActiveGroupContact({
      adminClient: deps.stateParams.getAdminClient(),
      group,
      composer: deps.composer,
      setGroups: deps.core.setGroups,
      setActiveKey: deps.core.setActiveKey,
      onChanged: deps.stateParams.onChanged,
      setNotice: deps.core.setNotice,
      setError: deps.core.setError,
    });
    deps.core.setSavingContact(false);
  };

  return { enrichActiveFromInvoices, saveActiveContact };
}

function createManualChannelHandlers(deps: ModalMutationDeps) {
  const copyTextOnly = async () => {
    await runCopyRequestText({
      bodyText: deps.composer.bodyText(),
      setNotice: deps.core.setNotice,
      setError: deps.core.setError,
    });
    deps.core.setPendingManualChannel("copied");
  };

  const openWhatsappOnly = () => {
    const ok = runOpenWhatsappRequest({
      recipientWhatsapp: deps.composer.recipientWhatsapp().trim(),
      bodyText: deps.composer.bodyText(),
      setNotice: deps.core.setNotice,
      setError: deps.core.setError,
    });
    if (ok) deps.core.setPendingManualChannel("whatsapp");
  };

  return { copyTextOnly, openWhatsappOnly };
}

function createModalMutations(deps: ModalMutationDeps) {
  const { stateParams, core, composer, activeGroup, filteredGroups, readyForBatchGroups, loadGroups } =
    deps;

  const sendCurrent = async (channel: "email" | "whatsapp" | "copied", advanceNext = false) => {
    const group = activeGroup();
    if (!group || core.sending()) return;
    core.setSending(true);
    core.setError(null);
    core.setNotice(null);
    const ok = await runSendSingleRequest({
      adminClient: stateParams.getAdminClient(),
      group,
      channel,
      composer,
      onChanged: stateParams.onChanged,
      setNotice: core.setNotice,
      setError: core.setError,
    });
    core.setSending(false);
    if (!ok) return;
    core.setPendingManualChannel(null);
    if (stateParams.getTarget()?.overrideGroup) return;
    const list = filteredGroups();
    const idx = list.findIndex((g) => g.supplierKey === group.supplierKey);
    const nextKey = advanceNext ? (list[idx + 1]?.supplierKey ?? group.supplierKey) : group.supplierKey;
    await loadGroups(nextKey);
  };

  const sendBatchEmails = async () => {
    const excluded = new Set(core.batchExcludedKeys());
    const toSend = readyForBatchGroups().filter((g) => !excluded.has(g.supplierKey));
    if (toSend.length === 0 || core.sending()) return;
    core.setSending(true);
    core.setError(null);
    core.setNotice(null);
    const ok = await runSendBatchRequests({
      adminClient: stateParams.getAdminClient(),
      groups: toSend,
      onChanged: stateParams.onChanged,
      setBatchResult: core.setBatchResult,
      setNotice: core.setNotice,
      setError: core.setError,
    });
    core.setSending(false);
    if (ok && !stateParams.getTarget()?.overrideGroup) await loadGroups(core.activeKey());
  };

  return {
    ...createContactActions(deps),
    sendCurrent,
    ...createManualChannelHandlers(deps),
    confirmManualRequested: () => sendCurrent(core.pendingManualChannel() ?? "copied", false),
    sendBatchEmails,
  };
}

export function createInvoiceRequestModalState(params: CreateInvoiceRequestModalStateParams) {
  const core = createModalCoreSignals();
  const composer = createComposerSignals();
  const loadGroups = createGroupLoader(params, core, composer);
  const activeGroup = createMemo(
    () => core.groups().find((g) => g.supplierKey === core.activeKey()) ?? null,
  );
  const filteredGroups = createMemo(() =>
    core.groups().filter((g) => matchesRequestGroupFilter(g, core.filter(), core.search())),
  );
  const readyForBatchGroups = createMemo(() =>
    core.groups().filter((g) => Boolean(g.billingEmail) && g.bbvaItems.length > 0),
  );

  createEffect(() => {
    if (!params.getOpen()) return;
    core.setBatchMode(false);
    core.setBatchExcludedKeys([]);
    core.setBatchResult(null);
    core.setPendingManualChannel(null);
    core.setNotice(null);
    core.setError(null);
    void loadGroups();
  });

  return {
    ...core,
    ...composer,
    activeGroup,
    filteredGroups,
    readyForBatchGroups,
    ...createDraftSelectionHelpers(core, composer, activeGroup),
    ...createModalMutations({
      stateParams: params,
      core,
      composer,
      activeGroup,
      filteredGroups,
      readyForBatchGroups,
      loadGroups,
    }),
  };
}
