import {
  desktopBillInfoInputSchema,
  type DesktopBillInfo,
  type DesktopClientBillDay,
  type DesktopClientDetail,
} from "@in-and-out/domain";
import { createMemo, createSignal, type Accessor } from "solid-js";

function emptyBillingFields(): DesktopBillInfo {
  return { name: "", nif: "", address: "", city: "", cap: "" };
}

function billingFieldsMatch(left: DesktopBillInfo, right: DesktopBillInfo): boolean {
  return (
    left.name === right.name &&
    left.nif === right.nif &&
    left.address === right.address &&
    left.city === right.city &&
    left.cap === right.cap
  );
}

export interface BillingFormState {
  billName: Accessor<string>;
  setBillName: (value: string) => void;
  billNif: Accessor<string>;
  setBillNif: (value: string) => void;
  billAddress: Accessor<string>;
  setBillAddress: (value: string) => void;
  billCity: Accessor<string>;
  setBillCity: (value: string) => void;
  billCap: Accessor<string>;
  setBillCap: (value: string) => void;
  trimmedFields: Accessor<DesktopBillInfo>;
  isComplete: Accessor<boolean>;
  populateForDay: (
    day: DesktopClientBillDay | null,
    fallbackDetails: DesktopBillInfo | null,
    clientDetail: DesktopClientDetail | null,
  ) => void;
  hasUnsavedChanges: (day: DesktopClientBillDay | null) => boolean;
}

export function createBillingFormState(): BillingFormState {
  const [billName, setBillName] = createSignal("");
  const [billNif, setBillNif] = createSignal("");
  const [billAddress, setBillAddress] = createSignal("");
  const [billCity, setBillCity] = createSignal("");
  const [billCap, setBillCap] = createSignal("");

  const populateForDay = (
    day: DesktopClientBillDay | null,
    fallbackDetails: DesktopBillInfo | null,
    clientDetail: DesktopClientDetail | null,
  ) => {
    const source = day?.billInfo ?? fallbackDetails;
    if (source) {
      setBillName(source.name);
      setBillNif(source.nif);
      setBillAddress(source.address);
      setBillCity(source.city);
      setBillCap(source.cap);
      return;
    }
    const empty = emptyBillingFields();
    const defaultName = clientDetail ? `${clientDetail.name} ${clientDetail.surname}`.trim() : "";
    setBillName(defaultName || empty.name);
    setBillNif(empty.nif);
    setBillAddress(empty.address);
    setBillCity(empty.city);
    setBillCap(empty.cap);
  };

  const trimmedFields = createMemo<DesktopBillInfo>(() => ({
    name: billName().trim(),
    nif: billNif().trim(),
    address: billAddress().trim(),
    city: billCity().trim(),
    cap: billCap().trim(),
  }));

  const isComplete = createMemo(
    () => desktopBillInfoInputSchema.safeParse(trimmedFields()).success,
  );

  const hasUnsavedChanges = (day: DesktopClientBillDay | null): boolean => {
    if (!day || !day.billInfo) return true;
    return !billingFieldsMatch(trimmedFields(), day.billInfo);
  };

  return {
    billName,
    setBillName,
    billNif,
    setBillNif,
    billAddress,
    setBillAddress,
    billCity,
    setBillCity,
    billCap,
    setBillCap,
    trimmedFields,
    isComplete,
    populateForDay,
    hasUnsavedChanges,
  };
}
