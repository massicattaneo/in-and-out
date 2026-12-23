import type { AdminApiClient } from "@in-and-out/api-client";
import type { WorkerHolidayCategory } from "@in-and-out/domain";
import type { AllocationModalMode, HolidayConfirmAction } from "./holidayBalanceFormat";

export interface SaveAllocationPayload {
  mode: AllocationModalMode;
  year: number;
  workerIndexes: number[];
  days: number;
  category: WorkerHolidayCategory;
  description: string;
  expiresAt: string | null;
}

export interface InitializeYearPayload {
  fromYear: number;
  toYear: number;
  includeCarryover: boolean;
  carryoverExpiresAt: string | null;
}

export interface CreateAbsencePayload {
  type: "holiday" | "exception";
  workerIndex: number;
  fromDate: string;
  toDate: string;
  description: string | undefined;
}

export async function saveHolidayAllocation(
  adminClient: AdminApiClient,
  payload: SaveAllocationPayload,
): Promise<string> {
  if (payload.mode.kind === "create") {
    await adminClient.workerHolidays.create.mutate({
      workerIndexes: payload.workerIndexes,
      year: payload.year,
      days: payload.days,
      category: payload.category,
      description: payload.description,
      expiresAt: payload.expiresAt,
    });
    return "Movimiento de vacaciones añadido.";
  }

  await adminClient.workerHolidays.update.mutate({
    id: payload.mode.entry.id,
    days: payload.days,
    category: payload.category,
    description: payload.description,
    expiresAt: payload.expiresAt,
  });
  return "Movimiento de vacaciones actualizado.";
}

export async function importLegacyHolidayQuotas(
  adminClient: AdminApiClient,
  year: number,
): Promise<string> {
  const result = await adminClient.workerHolidays.importLegacy.mutate({ year });
  return `Importadas ${result.insertedCount} cuotas legacy para ${result.year} (${result.skippedCount} omitidas).`;
}

export async function initializeHolidayYear(
  adminClient: AdminApiClient,
  payload: InitializeYearPayload,
): Promise<string> {
  const res = await adminClient.workerHolidays.initializeYear.mutate({
    fromYear: payload.fromYear,
    toYear: payload.toYear,
    includeCarryover: payload.includeCarryover,
    carryoverExpiresAt: payload.carryoverExpiresAt,
  });
  return `Año ${res.toYear} inicializado: ${res.annualInsertedCount} cuotas anuales y ${res.carryoverInsertedCount} remanentes.`;
}

export async function createWorkerAbsenceRecord(
  adminClient: AdminApiClient,
  payload: CreateAbsencePayload,
): Promise<string> {
  await adminClient.closures.createWorkerAbsence.mutate({
    type: payload.type,
    workerIndex: payload.workerIndex,
    fromDate: payload.fromDate,
    toDate: payload.toDate,
    description: payload.description,
  });
  return payload.type === "holiday" ? "Vacaciones registradas." : "Baja registrada.";
}

export async function executeHolidayConfirmation(
  adminClient: AdminApiClient,
  action: HolidayConfirmAction,
): Promise<string> {
  switch (action.kind) {
    case "approve":
    case "reject": {
      const status = action.kind === "approve" ? "accepted" : "rejected";
      const res = await adminClient.closures.updateStatus.mutate({
        id: action.closure.id,
        status,
      });
      const emailNote = res.emailSent ? " y correo enviado al empleado" : "";
      const verb = status === "accepted" ? "aprobada" : "rechazada";
      return `Solicitud ${verb}${emailNote}.`;
    }
    case "deleteClosure":
      await adminClient.closures.delete.mutate({ id: action.closure.id });
      return "Registro eliminado.";
    case "deleteEntry":
      await adminClient.workerHolidays.delete.mutate({ id: action.entry.id });
      return "Movimiento de vacaciones eliminado.";
  }
}
