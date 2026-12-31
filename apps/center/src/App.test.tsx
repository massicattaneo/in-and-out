import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  adminMadridHourToUtcMs,
  getAdminMadridParts,
  type DesktopAuthMeResponse,
  type DesktopBookingCreateInput,
  type DesktopBookingDeleteInput,
  type DesktopBookingEvent,
  type DesktopBookingExceptionInput,
  type DesktopBookingsDayResponse,
  type DesktopBookingUpdateInput,
  type DesktopCashCreateInput,
  type DesktopCashDayResponse,
  type DesktopCashDepositInput,
  type DesktopCashEntry,
  type DesktopCashUpdateInput,
  type DesktopClientCreateInput,
  type DesktopClientDetail,
  type DesktopClientSummary,
  type DesktopClientUpdateInput,
  type DesktopClientWorkspaceResponse,
  type DesktopPendingOnlineGift,
  type DesktopPendingProductOrder,
  type DesktopTodayBookingsResponse,
  type DesktopUser,
} from "@in-and-out/domain";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-solid";
import { DesktopApp } from "./App";

const MOCK_ACCOUNTS: DesktopUser[] = [
  {
    id: "salitre",
    name: "Salitre",
    kind: "center",
    subject: "center:salitre",
    adminLevel: 0,
    permissions: { pages: [], centers: [] },
    otp: ["carmencitamr26@hotmail.com", "massi.cattaneo.it@gmail.com"],
  },
  {
    id: "maxi",
    name: "Maxi",
    kind: "admin",
    subject: "admin:maxi",
    adminLevel: 2,
    permissions: { pages: [], centers: [] },
    otp: ["massi.cattaneo.it@gmail.com"],
  },
  {
    id: "worker-1",
    name: "Elena Ruiz",
    kind: "worker",
    subject: "worker:worker-1",
    adminLevel: 1,
    permissions: { pages: [], centers: [] },
    otp: ["elena@inandoutbelleza.es"],
  },
];

const MOCK_CLIENTS: DesktopClientSummary[] = [
  {
    id: "cli-1",
    name: "Aaron",
    surname: "",
    tel: "625380633",
    email: "aaron@example.com",
    user: "salitre",
  },
  {
    id: "cli-2",
    name: "Lucía",
    surname: "Gómez",
    tel: "600111222",
    email: "lucia@example.com",
    user: "online",
  },
];

const MOCK_DETAILS: Record<string, DesktopClientDetail> = {
  "cli-1": {
    id: "cli-1",
    name: "Aaron",
    surname: "",
    tel: "625380633",
    email: "aaron@example.com",
    user: "salitre",
    notes: "",
    wantsNewsletter: false,
    inactive: false,
    created: Date.UTC(2025, 1, 5),
    lastVisited: null,
    lastVisitedCenterLabel: null,
    lastActionOnline: null,
  },
  "cli-2": {
    id: "cli-2",
    name: "Lucía",
    surname: "Gómez",
    tel: "600111222",
    email: "lucia@example.com",
    user: "online",
    notes: "Prefiere cita por la tarde",
    wantsNewsletter: true,
    inactive: false,
    created: Date.UTC(2025, 4, 10),
    lastVisited: Date.UTC(2026, 2, 1),
    lastVisitedCenterLabel: "Salitre",
    lastActionOnline: Date.UTC(2026, 3, 2),
  },
};

const MOCK_TODAY: DesktopTodayBookingsResponse = {
  centers: [
    { id: "buenaventura", index: 1, label: "Buenaventura", color: "#ffe1f0" },
    { id: "salitre", index: 0, label: "Salitre", color: "#cdfaff" },
    { id: "portanueva", index: 2, label: "Puertanueva", color: "#d3edc4" },
  ],
  bookings: [
    {
      id: "book-1",
      start: Date.now() + 60_000,
      end: Date.now() + 3_660_000,
      timeLabel: "10:00",
      endTimeLabel: "11:00",
      processId: 3,
      workerId: "w-1",
      workerLabel: "Elena",
      centerId: "salitre",
      centerLabel: "Salitre",
      centerColor: "#cdfaff",
      clientId: "cli-2",
      clientName: "Lucía",
      clientSurname: "Gómez",
      clientTel: "600111222",
      description: "Lpg Corporal",
      hasBlockedWith: false,
    },
  ],
};

function createMockDesktopClient(initialMe: DesktopAuthMeResponse): DesktopApiClient {
  let currentMe = initialMe;
  const clientsStore: DesktopClientSummary[] = MOCK_CLIENTS.map((c) => ({ ...c }));
  const detailsStore: Record<string, DesktopClientDetail> = {
    "cli-1": { ...MOCK_DETAILS["cli-1"]! },
    "cli-2": { ...MOCK_DETAILS["cli-2"]! },
  };
  const requestOtp = vi.fn(async ({ userId }: { userId: string }) => ({
    sent: true as const,
    userId,
  }));
  const verifyOtp = vi.fn(async ({ userId }: { userId: string; code: string }) => {
    const account = MOCK_ACCOUNTS.find((a) => a.id === userId) ?? MOCK_ACCOUNTS[0]!;
    currentMe = { authenticated: true, user: account };
    return { token: "desktop-otp-token", user: account };
  });

  return {
    health: {
      query: vi.fn(async () => ({ ok: true, service: "in-and-out-desktop" })),
    },
    centers: {
      list: {
        query: vi.fn(async () => [
          {
            id: "salitre",
            index: 0,
            label: "Salitre",
            color: "#cdfaff",
            address: "Calle Salitre 11, 29002 Málaga",
            phone: "952 00 11 22",
            mobile: "600 11 22 33",
            rooms: ["Cabina 1"],
            google: { latitude: "36.71", longitude: "-4.43", placeId: "p-salitre", embedSrc: "" },
            weeklyHours: [
              { dayOfWeek: 1, open: "09:30", close: "20:30" },
              { dayOfWeek: 2, open: "09:30", close: "20:30" },
              { dayOfWeek: 3, open: "09:30", close: "20:30" },
              { dayOfWeek: 4, open: "09:30", close: "20:30" },
              { dayOfWeek: 5, open: "09:30", close: "20:30" },
              { dayOfWeek: 6, open: "10:00", close: "14:00" },
            ],
            billRef: "14",
            bbvaRef: null,
          },
          {
            id: "buenaventura",
            index: 1,
            label: "Buenaventura",
            color: "#ffe1f0",
            address: "Plaza San Buenaventura 4, 29008 Málaga",
            phone: "952 33 44 55",
            mobile: "600 44 55 66",
            rooms: ["Cabina 1"],
            google: { latitude: "36.72", longitude: "-4.42", placeId: "p-bv", embedSrc: "" },
            weeklyHours: [
              { dayOfWeek: 1, open: "10:00", close: "20:00" },
              { dayOfWeek: 2, open: "10:00", close: "20:00" },
              { dayOfWeek: 3, open: "10:00", close: "20:00" },
              { dayOfWeek: 4, open: "10:00", close: "20:00" },
              { dayOfWeek: 5, open: "10:00", close: "20:00" },
            ],
            billRef: "15",
            bbvaRef: null,
          },
        ]),
      },
    },
    auth: {
      accounts: {
        query: vi.fn(async () => MOCK_ACCOUNTS),
      },
      me: {
        query: vi.fn(async () => currentMe),
      },
      requestOtp: {
        mutate: requestOtp,
      },
      verifyOtp: {
        mutate: verifyOtp,
      },
      logout: {
        mutate: vi.fn(async () => {
          currentMe = { authenticated: false, user: null };
          return { loggedOut: true as const };
        }),
      },
    },
    clients: {
      atRisk: {
        query: vi.fn(async (input?: { range?: string }) => {
          const allItems = [
            {
              id: "cli-1",
              name: "Lucia",
              surname: "Garcia",
              tel: "600123456",
              email: "lucia@example.com",
              wantsNewsletter: true,
              visitsCountYear: 4,
              lastVisitMs: Date.now() - 85 * 24 * 60 * 60 * 1000,
              daysSinceLastVisit: 85,
              centerLabel: "Salitre",
            },
            {
              id: "cli-2",
              name: "Elena",
              surname: "Lopez",
              tel: "600999888",
              email: "",
              wantsNewsletter: true,
              visitsCountYear: 3,
              lastVisitMs: Date.now() - 105 * 24 * 60 * 60 * 1000,
              daysSinceLastVisit: 105,
              centerLabel: "Salitre",
            },
            {
              id: "cli-3",
              name: "Marta",
              surname: "Diaz",
              tel: "600777666",
              email: "marta@example.com",
              wantsNewsletter: false,
              visitsCountYear: 5,
              lastVisitMs: Date.now() - 130 * 24 * 60 * 60 * 1000,
              daysSinceLastVisit: 130,
              centerLabel: "Salitre",
            },
          ];
          const range = input?.range ?? "all";
          const items =
            range === "60-90"
              ? [allItems[0]!]
              : range === "90-120"
                ? [allItems[1]!]
                : range === "120-150"
                  ? [allItems[2]!]
                  : range === "all"
                    ? allItems
                    : [];
          return {
            total: items.length,
            counts: { all: 3, "60-90": 1, "90-120": 1, "120-150": 1, "150-180": 0 },
            items,
          };
        }),
      },
      list: {
        query: vi.fn(async (input?: { offset?: number; limit?: number; search?: string }) => {
          const offset = input?.offset ?? 0;
          const limit = input?.limit ?? 50;
          const q = (input?.search ?? "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim();
          const filtered = q
            ? clientsStore.filter((c) =>
                `${c.name} ${c.surname} ${c.tel} ${c.email}`
                  .toLowerCase()
                  .normalize("NFD")
                  .replace(/[\u0300-\u036f]/g, "")
                  .includes(q),
              )
            : clientsStore;
          const items = filtered.slice(offset, offset + limit);
          const nextOffset =
            items.length > 0 && offset + items.length < filtered.length
              ? offset + items.length
              : null;
          return {
            items,
            total: filtered.length,
            nextOffset,
          };
        }),
      },
      byId: {
        query: vi.fn(async ({ id }: { id: string }) => {
          const detail = detailsStore[id];
          if (!detail) throw new Error("Cliente no encontrado");
          return detail;
        }),
      },
      create: {
        mutate: vi.fn(async (input: DesktopClientCreateInput) => {
          const newId = `cli-${clientsStore.length + 1}`;
          const created: DesktopClientDetail = {
            id: newId,
            name: input.name.trim(),
            surname: (input.surname ?? "").trim(),
            tel: (input.tel ?? "").trim(),
            email: (input.email ?? "").trim().toLowerCase(),
            user: currentMe.user?.kind === "center" ? currentMe.user.id : "salitre",
            notes: (input.notes ?? "").trim(),
            wantsNewsletter: input.wantsNewsletter ?? true,
            inactive: false,
            created: Date.now(),
            lastVisited: null,
            lastVisitedCenterLabel: null,
            lastActionOnline: null,
          };
          clientsStore.unshift({
            id: created.id,
            name: created.name,
            surname: created.surname,
            tel: created.tel,
            email: created.email,
            user: created.user,
          });
          detailsStore[created.id] = created;
          return created;
        }),
      },
      update: {
        mutate: vi.fn(async (input: DesktopClientUpdateInput) => {
          const existing = detailsStore[input.id];
          if (!existing) throw new Error("Cliente no encontrado");
          const updated: DesktopClientDetail = {
            ...existing,
            name: input.name.trim(),
            surname: (input.surname ?? "").trim(),
            tel: (input.tel ?? "").trim(),
            email: (input.email ?? "").trim().toLowerCase(),
            notes: (input.notes ?? "").trim(),
            wantsNewsletter: input.wantsNewsletter,
          };
          detailsStore[input.id] = updated;
          return updated;
        }),
      },
      delete: {
        mutate: vi.fn(async ({ id }: { id: string }) => {
          const existing = detailsStore[id];
          if (!existing) throw new Error("Cliente no encontrado");
          const deleted: DesktopClientDetail = {
            ...existing,
            email: "",
            inactive: true,
          };
          detailsStore[id] = deleted;
          const idx = clientsStore.findIndex((c) => c.id === id);
          if (idx >= 0) clientsStore.splice(idx, 1);
          return deleted;
        }),
      },
      ...(() => {
        const workspaceStore: Record<string, DesktopClientWorkspaceResponse> = {
          "cli-2": {
            clientId: "cli-2",
            bonuses: [
              {
                id: "bon-1",
                title: "2 Lpg Corporal",
                created: Date.now() - 86_400_000,
                price: 100,
                payed: 50,
                credit: 0,
                finished: false,
                expired: false,
                isCreditBonus: false,
                canDeleteWithCash: false,
                remainingAmountToPay: 50,
                remainingCredit: 0,
                treatments: [
                  {
                    index: 0,
                    treatmentId: "TRT-101",
                    title: "Lpg Corporal",
                    used: false,
                    usedAt: null,
                    centerId: null,
                    unpaid: false,
                  },
                  {
                    index: 1,
                    treatmentId: "TRT-101",
                    title: "Lpg Corporal",
                    used: false,
                    usedAt: null,
                    centerId: null,
                    unpaid: true,
                  },
                ],
                creditTransactions: [],
              },
              {
                id: "bon-finished",
                title: "Bono acabado antiguo",
                created: Date.UTC(2025, 0, 10),
                price: 80,
                payed: 80,
                credit: 0,
                finished: true,
                expired: true,
                isCreditBonus: false,
                canDeleteWithCash: false,
                remainingAmountToPay: 0,
                remainingCredit: 0,
                treatments: [
                  {
                    index: 0,
                    treatmentId: "TRT-101",
                    title: "Lpg Corporal",
                    used: true,
                    usedAt: Date.UTC(2025, 0, 12),
                    centerId: "salitre",
                    unpaid: false,
                  },
                ],
                creditTransactions: [],
              },
            ],
            orders: [
              {
                id: "ord-1",
                created: "2026-12-06T10:00:00.000Z",
                timestamp: Date.now() - 86_400_000,
                amountEur: 95,
                payed: true,
                expired: false,
                hasUnusedItems: true,
                sendTo: null,
                cartItems: [
                  {
                    id: "TRT-101",
                    title: "Presoterapia",
                    kind: "treatment",
                    used: false,
                    timestamp: null,
                  },
                ],
                gifts: [],
                activeTreatmentGroups: [
                  {
                    treatmentId: "TRT-101",
                    title: "Presoterapia",
                    unusedCount: 1,
                    allUsed: false,
                  },
                ],
                activeBonusAndProductItems: [],
              },
            ],
            cash: [
              {
                id: "cc-1",
                amount: 50,
                date: Date.now(),
                description: "Abono Lpg",
                type: "tarjeta",
                user: "salitre",
                cart: ["TAR-1"],
                isToday: true,
              },
            ],
            bookings: [
              {
                id: "bk-past",
                start: Date.UTC(2026, 9, 1, 10, 0),
                end: Date.UTC(2026, 9, 1, 11, 0),
                summary: "Higiene facial completa",
                centerLabel: "Salitre",
                workerLabel: "Elena",
                workerFullName: "Elena Ruiz",
                isFuture: false,
              },
            ],
            editableCenters: [{ id: "salitre", label: "Salitre" }],
            isMultipleCenter: false,
          },
        };

        const emptyWorkspace = (id: string): DesktopClientWorkspaceResponse => ({
          clientId: id,
          bonuses: [],
          orders: [],
          cash: [],
          bookings: [],
          editableCenters: [{ id: "salitre", label: "Salitre" }],
          isMultipleCenter: false,
        });

        return {
          workspace: {
            query: vi.fn(
              async ({ id }: { id: string }) => workspaceStore[id] ?? emptyWorkspace(id),
            ),
          },
          useBonusSession: {
            mutate: vi.fn(async ({ bonusId }: { bonusId: string; treatmentId: string }) => {
              const ws = workspaceStore["cli-2"];
              const bon = ws?.bonuses.find((b) => b.id === bonusId);
              const firstUnused = bon?.treatments.find((t) => !t.used);
              if (firstUnused) {
                firstUnused.used = true;
                firstUnused.usedAt = Date.now();
                firstUnused.centerId = "salitre";
              }
              return { ok: true as const };
            }),
          },
          reactivateBonusSession: {
            mutate: vi.fn(async () => ({ ok: true as const })),
          },
          useBonusCredit: {
            mutate: vi.fn(async () => ({ ok: true as const })),
          },
          completeBonusPayment: {
            mutate: vi.fn(async () => ({ ok: true as const })),
          },
          deleteBonusWithCash: {
            mutate: vi.fn(async () => ({ ok: true as const })),
          },
          useOrderTreatment: {
            mutate: vi.fn(async () => {
              const ws = workspaceStore["cli-2"];
              const ord = ws?.orders[0];
              if (ord) {
                ord.hasUnusedItems = false;
                if (ord.activeTreatmentGroups[0]) {
                  ord.activeTreatmentGroups[0].unusedCount = 0;
                  ord.activeTreatmentGroups[0].allUsed = true;
                }
              }
              return { ok: true as const };
            }),
          },
          convertOrderTreatmentBonus: {
            mutate: vi.fn(async () => ({ ok: true as const })),
          },
          convertOrderBonusCard: {
            mutate: vi.fn(async () => ({ ok: true as const })),
          },
          giftOrderItemToClient: {
            mutate: vi.fn(async ({ targetClientId }: { targetClientId: string }) => ({
              recipientClientId: targetClientId,
            })),
          },
          markOrderProductSent: {
            mutate: vi.fn(async () => ({ ok: true as const })),
          },
          catalog: {
            query: vi.fn(async () => ({
              items: [
                {
                  key: "promotions-PROMO-1",
                  id: "PROMO-1",
                  type: "promotions" as const,
                  label: "Promo Verano Lpg",
                  price: 90,
                  cart: ["TRT-101", "TRT-101"],
                  active: true,
                  canBookOnline: false,
                  available: true,
                  quantity: "",
                  credit: 0,
                  treatments: [],
                  promoFrom: 0,
                  promoTo: Date.UTC(2028, 0, 1),
                  disabled: false,
                },
                {
                  key: "bonusCards-TAR-CREDIT",
                  id: "TAR-CREDIT",
                  type: "bonusCards" as const,
                  label: "Tarjeta Regalo",
                  price: 0,
                  cart: [],
                  active: true,
                  canBookOnline: false,
                  available: true,
                  quantity: "",
                  credit: 50,
                  treatments: [],
                  promoFrom: 0,
                  promoTo: Date.UTC(2028, 0, 1),
                  disabled: false,
                },
                {
                  key: "treatments-TRT-101",
                  id: "TRT-101",
                  type: "treatments" as const,
                  label: "Lpg Corporal Corporales",
                  price: 50,
                  cart: [],
                  active: true,
                  canBookOnline: true,
                  available: true,
                  quantity: "",
                  credit: 0,
                  treatments: [],
                  promoFrom: null,
                  promoTo: null,
                  disabled: false,
                },
                {
                  key: "products-PRD-1",
                  id: "PRD-1",
                  type: "products" as const,
                  label: "Crema Hidratante",
                  price: 25,
                  cart: [],
                  active: true,
                  canBookOnline: false,
                  available: true,
                  quantity: "3 uds",
                  credit: 0,
                  treatments: [],
                  promoFrom: null,
                  promoTo: null,
                  disabled: false,
                },
              ],
            })),
          },
          purchaseCart: {
            mutate: vi.fn(async () => ({ ok: true as const })),
          },
          sellBonus: {
            mutate: vi.fn(async () => ({ ok: true as const })),
          },
          billDays: {
            query: vi.fn(async ({ clientId }: { clientId: string }) => ({
              clientId,
              days: [
                {
                  dateStr: "2026-12-10",
                  timestampMs: Date.UTC(2026, 11, 10, 10, 0),
                  totalAmountEur: 121,
                  billNumber: null,
                  billInfo: null,
                  entriesCount: 2,
                  centerId: "salitre" as const,
                  previewPath: null,
                },
              ],
              lastBillInfo: null,
            })),
          },
          saveBillInfo: {
            mutate: vi.fn(
              async ({
                clientId,
                dateStr,
                billInfo,
              }: {
                clientId: string;
                dateStr: string;
                billInfo: {
                  name: string;
                  nif: string;
                  address: string;
                  city: string;
                  cap: string;
                };
              }) => {
                const previewPath = `/api/pdf/bill/${clientId}/${dateStr}?token=mocktoken12345678901234567890123`;
                return {
                  day: {
                    dateStr,
                    timestampMs: Date.UTC(2026, 11, 10, 10, 0),
                    totalAmountEur: 121,
                    billNumber: "14000025",
                    billInfo,
                    entriesCount: 2,
                    centerId: "salitre" as const,
                    previewPath,
                  },
                  previewPath,
                  downloadPath: `${previewPath}&download=1`,
                };
              },
            ),
          },
          sendBillEmail: {
            mutate: vi.fn(async ({ clientId, dateStr }: { clientId: string; dateStr: string }) => ({
              sent: true as const,
              email: "lucia@example.com",
              billNumber: "14000025",
              pdfUrl: `http://localhost:4000/api/pdf/bill/${clientId}/${dateStr}?token=mocktoken12345678901234567890123&download=1`,
              communicationId: "comm-bill-1",
            })),
          },
          communications: {
            query: vi.fn(async ({ clientId }: { clientId: string }) => ({
              clientId,
              items: [
                {
                  id: "comm-hist-1",
                  type: "email" as const,
                  action: "dayBill" as const,
                  date: Date.UTC(2026, 11, 9, 10, 0),
                  sent: true,
                  email: "lucia@example.com",
                  subject: "Tu factura 14000010 · In&Out Belleza",
                  centerLabel: null,
                  billNumber: "14000010",
                  url: "http://localhost:4000/api/pdf/bill/cli-2/2026-12-09?token=abc",
                },
              ],
              centers: [
                {
                  id: "salitre" as const,
                  index: 0,
                  label: "Salitre",
                  placeId: "ChIJ-SALITRE",
                },
              ],
            })),
          },
          previewCommunication: {
            query: vi.fn(
              async (input: {
                clientId: string;
                mode: "draft" | "history";
                draft?: { action: string; centerId?: string; subject?: string; html?: string };
                communicationId?: string;
              }) => {
                if (input.mode === "history") {
                  return {
                    subject: "Tu factura 14000010 · In&Out Belleza",
                    html: "<html><body><p>Factura histórica 14000010</p></body></html>",
                  };
                }
                if (input.draft?.action === "privacyEmail") {
                  return {
                    subject: "Información sobre protección de datos y privacidad · In&Out Belleza",
                    html: "<html><body><p>Privacidad RGPD</p></body></html>",
                  };
                }
                if (input.draft?.action === "atRiskEmail") {
                  return {
                    subject: "¡Te echamos de menos en In&Out Belleza!",
                    html: "<html><body><p>Hace tiempo que no te vemos</p></body></html>",
                  };
                }
                return {
                  subject: "¿Qué tal tu experiencia en In&Out Salitre?",
                  html: "<html><body><p>Valoración Salitre</p></body></html>",
                };
              },
            ),
          },
          sendCommunication: {
            mutate: vi.fn(
              async ({
                draft,
              }: {
                clientId: string;
                draft: {
                  action: "googleReview" | "privacyEmail" | "atRiskEmail" | "customEmail";
                  subject?: string;
                };
              }) => ({
                sent: true as const,
                item: {
                  id: "comm-new-1",
                  type: "email" as const,
                  action: draft.action,
                  date: Date.UTC(2026, 11, 11, 15, 0),
                  sent: true,
                  email: "lucia@example.com",
                  subject:
                    draft.action === "privacyEmail"
                      ? "Información sobre protección de datos y privacidad · In&Out Belleza"
                      : draft.action === "atRiskEmail"
                        ? "¡Te echamos de menos en In&Out Belleza!"
                        : (draft.subject ?? "¿Qué tal tu experiencia en In&Out Salitre?"),
                  centerLabel: draft.action === "googleReview" ? "Salitre" : null,
                  billNumber: null,
                  url: null,
                },
              }),
            ),
          },
        };
      })(),
    },
    bookings: (() => {
      const todayStr = getAdminMadridParts(Date.now()).dateStr;
      const start10 = adminMadridHourToUtcMs(todayStr, 10);
      const end11 = adminMadridHourToUtcMs(todayStr, 11);
      const start18 = adminMadridHourToUtcMs(todayStr, 18);
      const end19 = adminMadridHourToUtcMs(todayStr, 19);
      const appointmentEvents: DesktopBookingEvent[] = [
        {
          id: "book-1",
          workerId: "w-1",
          summary: "",
          start: start10,
          end: end11,
          duration: 1,
          label: "",
          processId: 3,
          resolvedProcessId: 3,
          clientId: "cli-2",
          clientName: "Lucía",
          clientSurname: "Gómez",
          clientTel: "600111222",
          clientEmail: "lucia@example.com",
          treatments: ["TRT-101"],
          email: "lucia@example.com",
          blockedWith: "w-1",
          reminderSent: "email",
          created: Date.now() - 10_000,
          source: "admin",
        },
        {
          id: "book-late",
          workerId: "w-2",
          summary: "Cita tarde",
          start: start18,
          end: end19,
          duration: 1,
          label: "",
          processId: 98,
          resolvedProcessId: 98,
          clientId: "",
          clientName: "",
          clientSurname: "",
          clientTel: "",
          clientEmail: "",
          treatments: [],
          email: "",
          blockedWith: "",
          reminderSent: "none",
          created: Date.now() - 10_000,
          source: "admin",
        },
      ];
      let shifts = [
        {
          centerIndex: 0,
          workerIndex: 0,
          from: 9.5,
          to: 20,
          hasException: false,
          closureType: null,
        },
        {
          centerIndex: 1,
          workerIndex: 1,
          from: 9.5,
          to: 20,
          hasException: false,
          closureType: null,
        },
      ];

      return {
        today: {
          query: vi.fn(async () => MOCK_TODAY),
        },
        day: {
          query: vi.fn(async ({ date }: { date: string }): Promise<DesktopBookingsDayResponse> => {
            const isWorker = currentMe.user?.kind === "worker";
            return {
              date,
              centers: [
                {
                  id: "salitre",
                  index: 0,
                  label: "Salitre",
                  color: "#cdfaff",
                  rooms: ["Cabina 1"],
                },
                {
                  id: "buenaventura",
                  index: 1,
                  label: "Buenaventura",
                  color: "#ffe1f0",
                  rooms: ["Manicura"],
                },
              ],
              workers: [
                {
                  id: "w-1",
                  index: 0,
                  label: "Elena",
                  fullName: "Elena Ruiz",
                  email: "elena@inandoutbelleza.es",
                  breakTimeDuration: 0.5,
                  isWaitingList: false,
                  treatments: [{ id: "TRT-101", duration: 60 }],
                },
                {
                  id: "w-2",
                  index: 1,
                  label: "Sofia",
                  fullName: "Sofia Perez",
                  email: "sofia@inandoutbelleza.es",
                  breakTimeDuration: 0.5,
                  isWaitingList: false,
                  treatments: [{ id: "TRT-101", duration: 60 }],
                },
              ],
              processes: [
                { processId: 3, summary: "LPG", duration: 1, treatments: ["TRT-101"] },
                { processId: 98, summary: "Otros", duration: 0.5, treatments: [] },
                { processId: 99, summary: "Cierre", duration: 0, treatments: [] },
                { processId: 100, summary: "Vacaciones", duration: 0, treatments: [] },
                { processId: 101, summary: "Festivo", duration: 0, treatments: [] },
                { processId: 102, summary: "Descanso", duration: 0, treatments: [] },
              ],
              treatments: [
                {
                  id: "TRT-101",
                  title: "Lpg Corporal",
                  type: "Corporales",
                  price: 50,
                  averageDuration: 60,
                  needRoom: false,
                  equipments: [],
                },
              ],
              equipments: [],
              promotions: [],
              bonusCards: [],
              calendarId: "cal-1",
              dayShifts: shifts,
              bookings: isWorker
                ? appointmentEvents.filter((b) => b.workerId === "w-1")
                : [...appointmentEvents],
              editableCenters: isWorker
                ? []
                : [
                    { id: "salitre", label: "Salitre", color: "#cdfaff" },
                    { id: "buenaventura", label: "Buenaventura", color: "#ffe1f0" },
                  ],
              allowedCenterIds: isWorker ? [] : ["salitre", "buenaventura"],
              restrictedWorkerId: isWorker ? "w-1" : null,
            };
          }),
        },
        dayRevision: {
          query: vi.fn(async ({ date }: { date: string }) => ({
            date,
            revision: appointmentEvents.map((b) => `${b.id}@${b.start}`).join("|"),
          })),
        },
        byId: {
          query: vi.fn(async ({ id }: { id: string }) => {
            const found = appointmentEvents.find((b) => b.id === id);
            if (!found) throw new Error("Cita no encontrada");
            return found;
          }),
        },
        create: {
          mutate: vi.fn(async (input: DesktopBookingCreateInput) => {
            const client = input.clientId ? detailsStore[input.clientId] : undefined;
            const created: DesktopBookingEvent = {
              id: `book-${appointmentEvents.length + 10}`,
              workerId: input.workerId,
              summary: input.summary ?? "",
              start: input.start,
              end: input.end,
              duration: (input.end - input.start) / 3_600_000,
              label: input.label ?? "",
              processId: input.processId ?? 98,
              resolvedProcessId: input.treatments?.length ? 3 : (input.processId ?? 98),
              clientId: input.clientId ?? "",
              clientName: client?.name ?? "",
              clientSurname: client?.surname ?? "",
              clientTel: client?.tel ?? "",
              clientEmail: client?.email ?? input.email ?? "",
              treatments: input.treatments ?? [],
              email: input.email ?? "",
              blockedWith: input.blockedWith ?? "",
              reminderSent: "none",
              created: Date.now(),
              source: "admin",
            };
            appointmentEvents.push(created);
            return created;
          }),
        },
        update: {
          mutate: vi.fn(async (input: DesktopBookingUpdateInput) => {
            const idx = appointmentEvents.findIndex((b) => b.id === input.id);
            if (idx === -1) throw new Error("Cita no encontrada");
            const prev = appointmentEvents[idx]!;
            const client = input.clientId ? detailsStore[input.clientId] : undefined;
            const updated: DesktopBookingEvent = {
              ...prev,
              workerId: input.workerId,
              summary: input.summary ?? "",
              start: input.start,
              end: input.end,
              duration: (input.end - input.start) / 3_600_000,
              label: input.label ?? "",
              processId: input.processId ?? prev.processId,
              resolvedProcessId: input.treatments?.length ? 3 : (input.processId ?? prev.processId),
              clientId: input.clientId ?? "",
              clientName: client?.name ?? "",
              clientSurname: client?.surname ?? "",
              clientTel: client?.tel ?? "",
              clientEmail: client?.email ?? input.email ?? "",
              treatments: input.treatments ?? [],
              email: input.email ?? "",
              blockedWith: input.blockedWith ?? "",
            };
            appointmentEvents[idx] = updated;
            return updated;
          }),
        },
        delete: {
          mutate: vi.fn(async ({ id }: DesktopBookingDeleteInput) => {
            const idx = appointmentEvents.findIndex((b) => b.id === id);
            if (idx !== -1) appointmentEvents.splice(idx, 1);
            return { deleted: true as const, id };
          }),
        },
        upsertException: {
          mutate: vi.fn(async (input: DesktopBookingExceptionInput) => {
            shifts = shifts.map((s) =>
              s.workerIndex === input.workerIndex
                ? {
                    ...s,
                    centerIndex: input.centerIndex,
                    from: input.from,
                    to: input.to,
                    hasException: true,
                  }
                : s,
            );
            return { ok: true as const };
          }),
        },
      };
    })(),
    cash: (() => {
      let cashEntries: DesktopCashEntry[] = [
        {
          id: "cash-1",
          amount: 45,
          clientId: "cli-2",
          clientName: "Lucía Gómez",
          date: Date.UTC(2026, 11, 3, 10, 30),
          timeLabel: "11:30",
          description: "Manicura semi",
          type: "efectivo",
          user: "salitre",
          billNumber: null,
          cart: [],
          canModify: true,
        },
        {
          id: "cash-2",
          amount: 70,
          clientId: "cli-1",
          clientName: "Aaron",
          date: Date.UTC(2026, 11, 3, 12, 0),
          timeLabel: "13:00",
          description: "Factura cerrada",
          type: "tarjeta",
          user: "salitre",
          billNumber: "14000001",
          cart: ["TRT-101"],
          canModify: false,
        },
      ];

      const buildCashDayResponse = (date: string): DesktopCashDayResponse => {
        const cash = cashEntries
          .filter((e) => e.amount > 0 && e.type === "efectivo")
          .reduce((s, e) => s + e.amount, 0);
        const card = cashEntries
          .filter((e) => e.amount > 0 && e.type === "tarjeta")
          .reduce((s, e) => s + e.amount, 0);
        const debit = cashEntries
          .filter((e) => e.amount < 0 && e.description !== "Deposito en Banco")
          .reduce((s, e) => s - e.amount, 0);
        const deposit = cashEntries
          .filter((e) => e.amount < 0 && e.description === "Deposito en Banco")
          .reduce((s, e) => s - e.amount, 0);
        const actualCashBeforeToday = 4000 - cash;
        const totalDrawerCash = cash + actualCashBeforeToday;
        return {
          date,
          entries: [...cashEntries].sort((a, b) => b.date - a.date),
          summaries: [
            {
              centerId: "salitre",
              label: "Salitre",
              color: "#cdfaff",
              isOnline: false,
              card,
              debit,
              deposit,
              cash,
              actualCashBeforeToday,
              totalDrawerCash,
              sabadell: 0,
            },
          ],
          totalEntradas: card + cash,
          editableCenters: [{ id: "salitre", label: "Salitre", color: "#cdfaff" }],
          isMultipleCenter: false,
        };
      };

      return {
        day: {
          query: vi.fn(async ({ date }: { date: string }) => buildCashDayResponse(date)),
        },
        create: {
          mutate: vi.fn(async (input: DesktopCashCreateInput) => {
            const client = input.clientId ? detailsStore[input.clientId] : undefined;
            const created: DesktopCashEntry = {
              id: `cash-${cashEntries.length + 10}`,
              amount: input.amount,
              clientId: input.clientId ?? "",
              clientName: client ? [client.name, client.surname].filter(Boolean).join(" ") : "",
              date: input.date,
              timeLabel: "14:00",
              description: input.description,
              type: input.type,
              user: input.user,
              billNumber: null,
              cart: [],
              canModify: true,
            };
            cashEntries.push(created);
            return created;
          }),
        },
        createDeposit: {
          mutate: vi.fn(async (input: DesktopCashDepositInput) => {
            const created: DesktopCashEntry = {
              id: `cash-dep-${cashEntries.length + 10}`,
              amount: -Math.abs(input.amount),
              clientId: "",
              clientName: "",
              date: input.date,
              timeLabel: "18:00",
              description: "Deposito en Banco",
              type: "efectivo",
              user: input.user,
              billNumber: null,
              cart: [],
              canModify: true,
            };
            cashEntries.push(created);
            return created;
          }),
        },
        update: {
          mutate: vi.fn(async (input: DesktopCashUpdateInput) => {
            const idx = cashEntries.findIndex((e) => e.id === input.id);
            if (idx === -1) throw new Error("Not found");
            const updated: DesktopCashEntry = {
              ...cashEntries[idx]!,
              amount: input.amount,
              date: input.date,
              description: input.description,
              type: input.type,
              user: input.user,
            };
            cashEntries[idx] = updated;
            return updated;
          }),
        },
        delete: {
          mutate: vi.fn(async ({ id }: { id: string }) => {
            cashEntries = cashEntries.filter((e) => e.id !== id);
            return { deleted: true as const, id };
          }),
        },
      };
    })(),
    orders: (() => {
      let pendingOrders: DesktopPendingProductOrder[] = [
        {
          orderId: "ord-1",
          timestamp: Date.UTC(2026, 11, 1, 10, 0, 0),
          amountEur: 89.5,
          pendingProductCount: 2,
          client: {
            id: "cli-2",
            name: "Lucia",
            surname: "Garcia",
            email: "lucia@example.com",
          },
          products: [
            {
              productId: "PRD-10",
              title: "Sérum Vitamina C",
              productQuantity: "30ml",
              count: 2,
            },
          ],
          sendTo: {
            name: "Marta Ruiz",
            address: "Calle Larios 4",
            cap: "29005",
            city: "Málaga",
            tel: "600222333",
            isGift: true,
          },
        },
      ];

      let pendingGifts: DesktopPendingOnlineGift[] = [
        {
          giftId: "ord-gift-1-0",
          orderId: "ord-gift-1",
          timestamp: Date.UTC(2026, 11, 2, 11, 0, 0),
          expired: false,
          recipientName: "Paula Sánchez",
          amountEur: 120,
          creditAmountEur: 50,
          buyer: {
            id: "cli-1",
            name: "Ana",
            surname: "Perez",
            email: "ana@example.com",
          },
          cartIds: ["TRT-101"],
          items: [
            {
              id: "TRT-101",
              title: "Higiene Facial",
              type: "Faciales",
              kind: "treatment",
              count: 1,
            },
          ],
        },
      ];

      return {
        pendingProducts: {
          query: vi.fn(async () => pendingOrders.map((o) => ({ ...o }))),
        },
        markProductsSent: {
          mutate: vi.fn(async ({ orderId }: { orderId: string }) => {
            const target = pendingOrders.find((o) => o.orderId === orderId);
            pendingOrders = pendingOrders.filter((o) => o.orderId !== orderId);
            return { ok: true as const, markedCount: target?.pendingProductCount ?? 1 };
          }),
        },
        pendingGifts: {
          query: vi.fn(async () => pendingGifts.map((g) => ({ ...g }))),
        },
        markGiftUsed: {
          mutate: vi.fn(async ({ giftId }: { orderId: string; giftId: string }) => {
            pendingGifts = pendingGifts.filter((g) => g.giftId !== giftId);
            return { ok: true as const };
          }),
        },
        convertGiftToBonus: {
          mutate: vi.fn(
            async ({
              giftId,
              targetClientId,
            }: {
              orderId: string;
              giftId: string;
              targetClientId: string;
            }) => {
              pendingGifts = pendingGifts.filter((g) => g.giftId !== giftId);
              return { ok: true as const, targetClientId, createdBonusIds: ["b-new-1"] };
            },
          ),
        },
        resolveQr: {
          query: vi.fn(async ({ code }: { code: string }) => {
            const trimmed = code.trim();
            const giftMatch = trimmed.match(
              /(?:mi-tarjeta-regalo|my-gift-card|regalos)\/([^/?#]+)/i,
            );
            if (giftMatch?.[1]) {
              return { kind: "gift" as const, giftId: giftMatch[1] };
            }
            if (trimmed === "ord-1" || trimmed === "cli-2") {
              return { kind: "client" as const, clientId: "cli-2" };
            }
            if (trimmed === "cli-1") {
              return { kind: "client" as const, clientId: "cli-1" };
            }
            return { kind: "not_found" as const };
          }),
        },
      };
    })(),
  } as unknown as DesktopApiClient;
}

describe("DesktopApp", () => {
  it("lands on empty Inicio home at / with Inicio and Clientes header navigation", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/" />);

    await expect.element(screen.getByRole("region", { name: "Inicio" })).toBeVisible();
    const nav = screen.getByRole("navigation", { name: "Navegación principal" });
    const homeLink = nav.getByRole("link", { name: "Inicio" });
    const clientsLink = nav.getByRole("link", { name: "Clientes" });
    const cashLink = nav.getByRole("link", { name: "Caja" });
    await expect.element(homeLink).toHaveAttribute("href", "/");
    await expect.element(clientsLink).toHaveAttribute("href", "/clientes");
    await expect.element(cashLink).toHaveAttribute("href", "/caja");

    await clientsLink.click();
    await expect
      .element(
        screen.getByRole("heading", {
          name: "CLIENTES CON CITAS HOY en BUENAVENTURA, SALITRE, PUERTANUEVA:",
        }),
      )
      .toBeVisible();

    await homeLink.click();
    await expect.element(screen.getByRole("region", { name: "Inicio" })).toBeVisible();
  });

  it("renders Clientes split view, navigates to /clientes/:id basic info on click, and returns to today's bookings", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/clientes" />
    ));

    await expect.element(screen.getByRole("banner")).toBeVisible();
    await expect.element(screen.getByRole("complementary")).not.toBeInTheDocument();
    await expect.element(screen.getByRole("button", { name: "Logout" })).toBeVisible();

    await expect
      .element(
        screen.getByRole("heading", {
          name: "CLIENTES CON CITAS HOY en BUENAVENTURA, SALITRE, PUERTANUEVA:",
        }),
      )
      .toBeVisible();
    await expect.element(screen.getByText("625 380 633")).toBeVisible();
    await expect.element(screen.getByText("Lpg Corporal")).toBeVisible();

    // Status and center filter selections reflect in router URL params and survive round-tripping
    await screen.getByRole("button", { name: /^Próximas/ }).click();
    await screen.getByRole("button", { name: /^Salitre/ }).click();
    await expect
      .element(screen.getByRole("button", { name: /^Próximas/ }))
      .toHaveAttribute("aria-pressed", "true");
    await expect
      .element(screen.getByRole("button", { name: /^Salitre/ }))
      .toHaveAttribute("aria-pressed", "true");

    // Selecting a client opens /clientes/:id with basic info
    await screen.getByRole("button", { name: /lucía gómez/i }).click();

    await expect
      .element(screen.getByRole("region", { name: "Información básica del cliente" }))
      .toBeVisible();
    await expect.element(screen.getByText("lucia@example.com")).toBeVisible();
    await expect.element(screen.getByText("Prefiere cita por la tarde")).toBeVisible();
    await expect.element(screen.getByText("Newsletter: Sí")).toBeVisible();

    // Returning restores today's appointments and preserves URL filter selections
    await screen.getByRole("button", { name: /Citas de hoy/ }).click();
    await expect
      .element(
        screen.getByRole("heading", {
          name: "CLIENTES CON CITAS HOY en BUENAVENTURA, SALITRE, PUERTANUEVA:",
        }),
      )
      .toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: /^Próximas/ }))
      .toHaveAttribute("aria-pressed", "true");
    await expect
      .element(screen.getByRole("button", { name: /^Salitre/ }))
      .toHaveAttribute("aria-pressed", "true");

    // Logout returns to OTP login screen
    await screen.getByRole("button", { name: "Logout" }).click();
    await expect
      .element(screen.getByRole("heading", { name: "Acceso de Centros (OTP)" }))
      .toBeVisible();
  });

  it("opens the edit client modal in /clientes/:id, validates input, and updates client details", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/clientes/cli-2" />
    ));

    await expect
      .element(screen.getByRole("region", { name: "Información básica del cliente" }))
      .toBeVisible();

    await screen.getByRole("button", { name: "Editar" }).click();

    const dialog = screen.getByRole("dialog", { name: "Editar cliente" });
    await expect.element(dialog).toBeVisible();

    // Validation prevents empty name submission
    const nameInput = dialog.getByLabelText("Nombre *");
    await nameInput.fill("   ");
    await dialog.getByRole("button", { name: "Guardar cambios" }).click();
    await expect.element(dialog.getByRole("alert")).toHaveTextContent("El nombre es obligatorio.");
    expect(desktopClient.clients.update.mutate).not.toHaveBeenCalled();

    // Fill updated values and submit
    await nameInput.fill("Lucía Elena");
    await dialog.getByLabelText("Apellidos").fill("Gómez Ruiz");
    await dialog.getByLabelText("Teléfono").fill("611222333");
    await dialog.getByLabelText("Email").fill("lucia.nueva@example.com");
    await dialog.getByLabelText("Notas").fill("Prefiere cabinas tranquilas");
    await dialog.getByLabelText("Suscrito a newsletter y promociones").click();

    await dialog.getByRole("button", { name: "Guardar cambios" }).click();

    expect(desktopClient.clients.update.mutate).toHaveBeenCalledWith({
      id: "cli-2",
      name: "Lucía Elena",
      surname: "Gómez Ruiz",
      tel: "611222333",
      email: "lucia.nueva@example.com",
      notes: "Prefiere cabinas tranquilas",
      wantsNewsletter: false,
    });

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(screen.getByText("lucia.nueva@example.com")).toBeVisible();
    await expect.element(screen.getByText("Prefiere cabinas tranquilas")).toBeVisible();
    await expect.element(screen.getByText("611 222 333").first()).toBeVisible();
    await expect.element(screen.getByText("Newsletter: No")).toBeVisible();

    // Left rail and today's bookings reflect the updated name & phone
    await screen.getByRole("button", { name: /Citas de hoy/ }).click();
    await expect.element(screen.getByText("Tel: 611222333")).toBeVisible();
  });

  it("opens the create client modal from + in Clientes, validates input, creates client, and opens its detail", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/clientes" />
    ));

    await screen.getByRole("button", { name: "Nuevo cliente" }).click();

    const dialog = screen.getByRole("dialog", { name: "Nuevo cliente" });
    await expect.element(dialog).toBeVisible();

    // Validation requires non-empty name
    await dialog.getByRole("button", { name: "Crear cliente" }).click();
    await expect.element(dialog.getByRole("alert")).toHaveTextContent("El nombre es obligatorio.");
    expect(desktopClient.clients.create.mutate).not.toHaveBeenCalled();

    // Fill details and create client
    await dialog.getByLabelText("Nombre *").fill("Elena");
    await dialog.getByLabelText("Apellidos").fill("Vega");
    await dialog.getByLabelText("Teléfono").fill("633444555");
    await dialog.getByLabelText("Email").fill("elena.vega@example.com");
    await dialog.getByLabelText("Notas").fill("Primera visita");
    await dialog.getByRole("button", { name: "Crear cliente" }).click();

    expect(desktopClient.clients.create.mutate).toHaveBeenCalledWith({
      name: "Elena",
      surname: "Vega",
      tel: "633444555",
      email: "elena.vega@example.com",
      notes: "Primera visita",
      wantsNewsletter: true,
    });

    await expect.element(dialog).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("region", { name: "Información básica del cliente" }))
      .toBeVisible();
    await expect.element(screen.getByText("elena.vega@example.com")).toBeVisible();
    await expect.element(screen.getByText("Primera visita")).toBeVisible();
    await expect.element(screen.getByText("633 444 555").first()).toBeVisible();
  });

  it("completes the 2-step OTP-only login flow and lands on Inicio with Clientes navigation", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: false,
      user: null,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/" />);

    await expect.element(screen.getByRole("banner")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Logout" })).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("heading", { name: "Acceso de Centros (OTP)" }))
      .toBeVisible();
    await expect.element(screen.getByText("Usuarios")).not.toBeInTheDocument();
    await expect.element(screen.getByText("Elena Ruiz")).not.toBeInTheDocument();
    await expect.element(screen.getByText("Maxi")).not.toBeInTheDocument();
    await expect.element(screen.getByText("Centro Belleza").nth(1)).toBeVisible();

    await screen.getByRole("button", { name: /Salitre/ }).click();
    await screen.getByRole("button", { name: "CONFIRMA" }).click();

    await expect.element(screen.getByText("Introduce el código de seguridad")).toBeVisible();

    for (let i = 0; i < 6; i += 1) {
      await screen.getByLabelText(`OTP digit ${i + 1}`).fill(String(i + 1));
    }
    await screen.getByRole("button", { name: "ENTRA" }).click();

    await expect.element(screen.getByRole("region", { name: "Inicio" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Logout" })).toBeVisible();
    await screen.getByRole("link", { name: "Clientes" }).click();

    await expect
      .element(
        screen.getByRole("heading", {
          name: "CLIENTES CON CITAS HOY en BUENAVENTURA, SALITRE, PUERTANUEVA:",
        }),
      )
      .toBeVisible();
  });

  it("renders Caja with URL-persisted date, calendar selection, summary, and cash/deposit CRUD modals", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/caja?date=2026-12-03" />
    ));

    // Loads initial URL date
    await expect.element(screen.getByText("3 de diciembre de 2026")).toBeVisible();
    expect(desktopClient.cash.day.query).toHaveBeenCalledWith({ date: "2026-12-03" });
    await expect.element(screen.getByText("Manicura semi")).toBeVisible();
    await expect.element(screen.getByText("Factura cerrada")).toBeVisible();
    await expect.element(screen.getByText("ENTRADAS: 115,00 €")).toBeVisible();

    // Billed entry cannot be edited or deleted
    await expect
      .element(screen.getByRole("button", { name: "Editar movimiento Factura cerrada" }))
      .toBeDisabled();
    await expect
      .element(screen.getByRole("button", { name: "Eliminar movimiento Factura cerrada" }))
      .toBeDisabled();

    // Clicking a date in MiniCalendar updates URL date & queries new date
    await screen.getByRole("button", { name: "2026-12-04" }).click();
    await expect.element(screen.getByText("4 de diciembre de 2026")).toBeVisible();
    expect(desktopClient.cash.day.query).toHaveBeenCalledWith({ date: "2026-12-04" });
    await expect
      .element(screen.getByRole("button", { name: "2026-12-04" }))
      .toHaveAttribute("aria-pressed", "true");

    // Clicking a client in the left rail opens the new cash entry modal linked to that client
    await screen
      .getByRole("region", { name: "Lista de clientes" })
      .getByRole("button", { name: /lucía gómez/i })
      .click();
    const createDialog = screen.getByRole("dialog", { name: "Nueva caja" });
    await expect.element(createDialog).toBeVisible();
    await expect.element(createDialog.getByLabelText("Cliente")).toHaveValue("Lucía Gómez");
    await createDialog.getByLabelText("Valor (€) *").fill("30");
    await createDialog.getByLabelText("Descripción *").fill("Pedicura");
    await createDialog.getByLabelText("Efectivo").click();
    await createDialog.getByRole("button", { name: "Guardar" }).click();
    await expect.element(createDialog).not.toBeInTheDocument();
    await expect.element(screen.getByText("Pedicura")).toBeVisible();

    // Clicking + DEPOSITO opens the new deposit modal and creates deposit
    await screen.getByRole("button", { name: /DEPOSITO/ }).click();
    const depositDialog = screen.getByRole("dialog", { name: "Nuevo depósito" });
    await expect.element(depositDialog).toBeVisible();
    await depositDialog.getByLabelText("Valor (positivo) *").fill("250");
    await depositDialog.getByRole("button", { name: "Guardar depósito" }).click();
    await expect.element(depositDialog).not.toBeInTheDocument();
    await expect.element(screen.getByText("Deposito en Banco")).toBeVisible();

    // Editing an entry updates it
    await screen.getByRole("button", { name: "Editar movimiento Pedicura" }).click();
    const editDialog = screen.getByRole("dialog", { name: "Modifica caja" });
    await expect.element(editDialog).toBeVisible();
    await editDialog.getByLabelText("Descripción *").fill("Pedicura spa");
    await editDialog.getByRole("button", { name: "Guardar" }).click();
    await expect.element(editDialog).not.toBeInTheDocument();
    await expect.element(screen.getByText("Pedicura spa")).toBeVisible();

    // Deleting an entry opens confirmation dialog and deletes on confirm
    await screen.getByRole("button", { name: "Eliminar movimiento Pedicura spa" }).click();
    const deleteDialog = screen.getByRole("dialog", { name: "¿Estás seguro?" });
    await expect.element(deleteDialog).toBeVisible();
    await deleteDialog.getByRole("button", { name: "Eliminar" }).click();
    await expect.element(deleteDialog).not.toBeInTheDocument();
    await expect.element(screen.getByText("Pedicura spa")).not.toBeInTheDocument();
  });

  it("hides Caja navigation for worker accounts", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[2]!, // worker-1
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/" />);
    const nav = screen.getByRole("navigation", { name: "Navegación principal" });
    await expect.element(nav.getByRole("link", { name: "Clientes" })).toBeVisible();
    await expect.element(nav.getByRole("link", { name: "Caja" })).not.toBeInTheDocument();
  });

  it("renders all 5 tabs in /clientes/:id and supports bonus session & online order actions", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/clientes/cli-2" />
    ));

    // Verify all 5 tabs match legacy order
    const tablist = screen.getByRole("tablist", { name: "Secciones del cliente" });
    await expect.element(tablist.getByRole("tab", { name: "BONOS ACTIVOS" })).toBeVisible();
    await expect.element(tablist.getByRole("tab", { name: "BONOS ACABADOS" })).toBeVisible();
    await expect.element(tablist.getByRole("tab", { name: "ONLINE" })).toBeVisible();
    await expect.element(tablist.getByRole("tab", { name: "CAJA" })).toBeVisible();
    await expect.element(tablist.getByRole("tab", { name: "HISTORICO CITAS" })).toBeVisible();

    // Tab 1 (active bonuses): shows purchased today, unused online purchases, and active bonus
    await expect.element(screen.getByText("COMPRADO HOY:")).toBeVisible();
    await expect.element(screen.getByText("Abono Lpg")).toBeVisible();
    await expect.element(screen.getByText("COMPRAS ONLINE NO USADAS")).toBeVisible();
    await expect.element(screen.getByText("2 Lpg Corporal")).toBeVisible();

    // Expand active bonus and consume a session
    await screen.getByRole("button", { name: /2 Lpg Corporal/ }).click();
    await expect.element(screen.getByText("TERMINAR DE PAGAR")).toBeVisible();
    await screen.getByRole("button", { name: "Utilizar sesión Lpg Corporal" }).first().click();
    const confirmDialog = screen.getByRole("dialog", { name: "Confirma" });
    await confirmDialog.getByRole("button", { name: "Confirmar" }).click();
    expect(desktopClient.clients.useBonusSession.mutate).toHaveBeenCalledWith({
      bonusId: "bon-1",
      treatmentId: "TRT-101",
    });

    // Switch to the finished bonuses tab
    await tablist.getByRole("tab", { name: "BONOS ACABADOS" }).click();
    await expect.element(screen.getByText("Bono acabado antiguo")).toBeVisible();

    // Switch to the online tab
    await tablist.getByRole("tab", { name: "ONLINE" }).click();
    await expect.element(screen.getByText("Presoterapia")).toBeVisible();

    // Switch to the cash tab
    await tablist.getByRole("tab", { name: "CAJA" }).click();
    await expect.element(screen.getByText("Abono Lpg")).toBeVisible();

    // Switch to the appointment history tab
    await tablist.getByRole("tab", { name: "HISTORICO CITAS" }).click();
    await expect.element(screen.getByText("Higiene facial completa")).toBeVisible();
    await expect.element(screen.getByText("Salitre - Elena Ruiz")).toBeVisible();
  });

  it("uses the Finder sidebar to add cart items, create bonuses, and sell credit/promo cards", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/clientes/cli-2" />
    ));

    // Finder sidebar renders catalog items and filters by search query
    const finderInput = screen.getByLabelText(/Tratamientos, bonos, productos/i);
    await expect.element(finderInput).toBeVisible();
    await expect.element(screen.getByText("Promo Verano Lpg")).toBeVisible();
    await expect.element(screen.getByText("Tarjeta Regalo")).toBeVisible();
    await expect.element(screen.getByText("Lpg Corporal Corporales")).toBeVisible();
    await expect.element(screen.getByText("Crema Hidratante")).toBeVisible();

    await finderInput.fill("Lpg");
    await expect.element(screen.getByText("Crema Hidratante")).not.toBeInTheDocument();
    await finderInput.fill("");

    // Add treatment -> create bonus and confirm purchase buttons both appear
    await screen.getByRole("button", { name: /Lpg Corporal Corporales/i }).click();
    await expect.element(screen.getByText("COMPRAS PENDIENTE:")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "CREA BONO" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "CONFIRMA COMPRA" })).toBeVisible();

    // Add product -> only the confirm purchase button remains
    await screen.getByRole("button", { name: /Crema Hidratante/i }).click();
    await expect.element(screen.getByRole("button", { name: "CREA BONO" })).not.toBeInTheDocument();

    // Confirm cart purchase
    await screen.getByRole("button", { name: "CONFIRMA COMPRA" }).click();
    const saleDialog = screen.getByRole("dialog", { name: "Termina compra" });
    await expect.element(saleDialog).toBeVisible();
    await saleDialog.getByRole("radio", { name: "Efectivo" }).click();
    await saleDialog.getByRole("button", { name: "Guardar" }).click();
    expect(desktopClient.clients.purchaseCart.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        clientId: "cli-2",
        cart: ["TRT-101", "PRD-1"],
        amount: 75,
        type: "efectivo",
      }),
    );

    // Sell credit bonus card (gift card)
    await screen.getByRole("button", { name: /Tarjeta Regalo/i }).click();
    const creditDialog = screen.getByRole("dialog", { name: "Tarjeta regalo" });
    await expect.element(creditDialog).toBeVisible();
    await creditDialog.getByLabelText("Valor (€) *").fill("50");
    await creditDialog.getByRole("radio", { name: "Tarjeta" }).click();
    await creditDialog.getByRole("button", { name: "Guardar" }).click();
    expect(desktopClient.clients.sellBonus.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        clientId: "cli-2",
        credit: 50,
        type: "tarjeta",
      }),
    );

    // Sell promotion
    await screen.getByRole("button", { name: /Promo Verano Lpg/i }).click();
    const promoDialog = screen.getByRole("dialog", { name: "Compra promoción" });
    await expect.element(promoDialog).toBeVisible();
    await promoDialog.getByRole("radio", { name: "Efectivo" }).click();
    await promoDialog.getByRole("button", { name: "Guardar" }).click();
    expect(desktopClient.clients.sellBonus.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        clientId: "cli-2",
        title: "Promo Verano Lpg",
        price: 90,
        cart: ["TRT-101", "TRT-101"],
      }),
    );
  });

  it("renders Citas calendar, toggles centers, edits notes/exceptions, opens EventMenu for Pagar cita & Elimina cita", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!, // Maxi admin
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/citas" />);

    // Nav link and both center columns visible
    await expect.element(screen.getByRole("link", { name: "Citas", exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Elena" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Sofia" })).toBeVisible();
    await expect.element(screen.getByText("Lucía Gómez")).toBeVisible();

    // Centers filter section starts collapsed by default; expanding persists in localStorage
    const centrosToggle = screen.getByRole("button", { name: /Centros/i });
    await expect.element(centrosToggle).toHaveAttribute("aria-expanded", "false");
    await centrosToggle.click();
    await expect.element(centrosToggle).toHaveAttribute("aria-expanded", "true");
    expect(window.localStorage.getItem("inout.center.citas.centersExpanded")).toBe("true");

    // Unchecking Buenaventura hides Sofia's column
    await screen.getByRole("checkbox", { name: /Buenaventura/i }).click();
    await expect.element(screen.getByRole("button", { name: "Sofia" })).not.toBeInTheDocument();
    await screen.getByRole("checkbox", { name: /Buenaventura/i }).click();
    await expect.element(screen.getByRole("button", { name: "Sofia" })).toBeVisible();

    // Add a day note on Elena's column
    await screen.getByRole("button", { name: "NOTAS" }).first().click();
    const noteDialog = screen.getByRole("dialog", { name: "NOTAS:" });
    await noteDialog.getByLabelText("Nota").fill("Revisar cabina 1");
    await noteDialog.getByRole("button", { name: "Guardar" }).click();
    expect(desktopClient.bookings.create.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        workerId: "w-1",
        processId: 96,
        summary: "Revisar cabina 1",
        skipCheckAvailability: true,
      }),
    );

    // Edit worker schedule exception
    await screen.getByRole("button", { name: "Elena" }).click();
    const excDialog = screen.getByRole("dialog", { name: /Cambiar el horario/i });
    await excDialog.getByLabelText("DESDE").selectOptions("10");
    await excDialog.getByLabelText("HASTA").selectOptions("18");
    await excDialog.getByRole("button", { name: "Guardar" }).click();
    expect(desktopClient.bookings.upsertException.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        workerIndex: 0,
        from: 10,
        to: 18,
      }),
    );

    // Click existing event -> EventMenu -> pay appointment pre-fills CashEntryModal
    await screen.getByText("Lucía Gómez").click();
    const menuDialog = screen.getByRole("dialog", { name: "Detalle de cita" });
    await expect.element(menuDialog.getByText(/Bloqueada con Elena/)).toBeVisible();
    await expect.element(menuDialog.getByText(/Correo de recordatorio enviado/)).toBeVisible();

    // Verify the appointment detail modal sits above late-day booking cards (z-index isolation)
    const lateCard = document.querySelector('[data-booking-id="book-late"]') as HTMLElement | null;
    expect(lateCard).not.toBeNull();
    const lateRect = lateCard!.getBoundingClientRect();
    const topElAtLateCard = document.elementFromPoint(
      lateRect.left + lateRect.width / 2,
      lateRect.top + lateRect.height / 2,
    );
    expect(lateCard!.contains(topElAtLateCard)).toBe(false);

    await menuDialog.getByRole("button", { name: "Pagar cita" }).click();

    const cashDialog = screen.getByRole("dialog", { name: "Nueva caja" });
    await expect.element(cashDialog.getByLabelText("Valor (€) *")).toHaveValue(50);
    await expect.element(cashDialog.getByLabelText("Descripción *")).toHaveValue("Lpg Corporal");
    await cashDialog.getByRole("radio", { name: "Tarjeta" }).click();
    await cashDialog.getByRole("button", { name: "Guardar" }).click();
    expect(desktopClient.cash.create.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 50,
        clientId: "cli-2",
        description: "Lpg Corporal",
        cart: ["TRT-101"],
      }),
    );

    // Delete booking with motivation prompt
    await screen.getByText("Lucía Gómez").click();
    const menuDialog2 = screen.getByRole("dialog", { name: "Detalle de cita" });
    await menuDialog2.getByRole("button", { name: "Elimina cita" }).click();
    const delDialog = screen.getByRole("dialog", { name: "Eliminar cita" });
    await delDialog.getByLabelText("Detalles").fill("Maxi - cancelada");
    await delDialog.getByRole("button", { name: "Eliminar" }).click();
    expect(desktopClient.bookings.delete.mutate).toHaveBeenCalledWith({
      id: "book-1",
      motivation: "Maxi - cancelada",
    });
  });

  it("silently reloads the Citas grid when another center changes the day", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!, // Maxi admin
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/citas" />);
    await expect.element(screen.getByText("Lucía Gómez")).toBeVisible();
    const dayCallsBefore = vi.mocked(desktopClient.bookings.day.query).mock.calls.length;

    // Unchanged revision: focusing the window must not refetch the day
    window.dispatchEvent(new Event("focus"));
    await expect
      .poll(() => vi.mocked(desktopClient.bookings.dayRevision.query).mock.calls.length)
      .toBeGreaterThan(1);
    expect(vi.mocked(desktopClient.bookings.day.query).mock.calls.length).toBe(dayCallsBefore);

    // Simulate a booking created from another center, then regain focus
    const todayStr = getAdminMadridParts(Date.now()).dateStr;
    await desktopClient.bookings.create.mutate({
      workerId: "w-2",
      start: adminMadridHourToUtcMs(todayStr, 17),
      end: adminMadridHourToUtcMs(todayStr, 18),
      summary: "Reservada en otro centro",
      label: "",
      processId: 98,
      clientId: "",
      email: "",
      treatments: [],
      blockedWith: "",
      sendConfirmationEmail: false,
      skipCheckAvailability: true,
    });
    window.dispatchEvent(new Event("focus"));

    await expect.element(screen.getByText("Reservada en otro centro")).toBeVisible();
    expect(vi.mocked(desktopClient.bookings.day.query).mock.calls.length).toBe(dayCallsBefore + 1);
    // Grid stayed mounted: no loading placeholder during the background refresh
    expect(screen.getByText("Cargando citas...").query()).toBeNull();
  });

  it("opens the new appointment editor when clicking or dragging a slot range in Citas", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    // 1. Single click (pointerdown + pointerup) on a 15-min slot opens the editor for that slot
    const clickScreen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/citas" />
    ));
    await expect.element(clickScreen.getByRole("button", { name: "Elena" })).toBeVisible();

    const slot12 = document.querySelector(
      '[data-worker-id="w-1"][data-hour="12"]',
    ) as HTMLElement | null;
    expect(slot12).not.toBeNull();
    slot12!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
    slot12!.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0 }));

    await expect
      .element(clickScreen.getByRole("region", { name: "Formulario de cita" }))
      .toBeVisible();
    await expect.element(clickScreen.getByText("12:00 - 12:15")).toBeVisible();
    await expect.element(clickScreen.getByRole("button", { name: "GUARDAR CITA" })).toBeVisible();

    clickScreen.unmount();

    // 2. Drag selection (pointerdown + pointermove + pointerup) opens the editor with the dragged range
    const dragScreen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/citas" />
    ));
    await expect.element(dragScreen.getByRole("button", { name: "Elena" })).toBeVisible();

    const slot13 = document.querySelector(
      '[data-worker-id="w-1"][data-hour="13"]',
    ) as HTMLElement | null;
    const slot1345 = document.querySelector(
      '[data-worker-id="w-1"][data-hour="13.75"]',
    ) as HTMLElement | null;
    expect(slot13).not.toBeNull();
    expect(slot1345).not.toBeNull();

    slot13!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
    slot1345!.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, button: 0 }));
    slot1345!.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0 }));

    await expect
      .element(dragScreen.getByRole("region", { name: "Formulario de cita" }))
      .toBeVisible();
    await expect.element(dragScreen.getByText("13:00 - 14:00")).toBeVisible();
  });

  it("shows hover tooltip in Citas only for 1-slot (15m) and 2-slot (30m) non-break appointments", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const todayStr = getAdminMadridParts(Date.now()).dateStr;
    await desktopClient.bookings.create.mutate({
      workerId: "w-1",
      start: adminMadridHourToUtcMs(todayStr, 12),
      end: adminMadridHourToUtcMs(todayStr, 12.25),
      summary: "Cita 15 min",
      label: "",
      processId: 98,
      clientId: "",
      email: "",
      treatments: [],
      blockedWith: "",
      sendConfirmationEmail: false,
      skipCheckAvailability: true,
    });
    await desktopClient.bookings.create.mutate({
      workerId: "w-1",
      start: adminMadridHourToUtcMs(todayStr, 13),
      end: adminMadridHourToUtcMs(todayStr, 13.5),
      summary: "Cita 30 min",
      label: "",
      processId: 98,
      clientId: "",
      email: "",
      treatments: [],
      blockedWith: "",
      sendConfirmationEmail: false,
      skipCheckAvailability: true,
    });
    await desktopClient.bookings.create.mutate({
      workerId: "w-1",
      start: adminMadridHourToUtcMs(todayStr, 14),
      end: adminMadridHourToUtcMs(todayStr, 14.5),
      summary: "Pausa comida",
      label: "",
      processId: 102,
      clientId: "",
      email: "",
      treatments: [],
      blockedWith: "",
      sendConfirmationEmail: false,
      skipCheckAvailability: true,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/citas" />);
    await expect.element(screen.getByText("Lucía Gómez")).toBeVisible();
    await expect.element(screen.getByText("Cita 15 min")).toBeVisible();
    await expect.element(screen.getByText("Cita 30 min")).toBeVisible();
    await expect.element(screen.getByText("Pausa comida")).toBeVisible();

    // 1-slot (15 min) appointment -> tooltip appears on hover
    await screen.getByText("Cita 15 min").hover();
    await expect.element(screen.getByRole("tooltip")).toBeVisible();
    await expect.element(screen.getByRole("tooltip")).toHaveTextContent("Cita 15 min");

    // 2-slot (30 min) appointment -> tooltip appears on hover
    await screen.getByText("Cita 30 min").hover();
    await expect.element(screen.getByRole("tooltip")).toBeVisible();
    await expect.element(screen.getByRole("tooltip")).toHaveTextContent("Cita 30 min");

    // 2-slot (30 min) pausa comida (processId 102) -> tooltip must NOT appear
    await screen.getByText("Pausa comida").hover();
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(screen.getByRole("tooltip").query()).toBeNull();

    // 4-slot (1h) appointment (Lucía Gómez) -> tooltip must NOT appear
    await screen.getByText("Lucía Gómez").hover();
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(screen.getByRole("tooltip").query()).toBeNull();
  });

  it("creates a booking via AppointmentDetailPage with client, treatment, duration, and confirmation email", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });
    const todayStr = getAdminMadridParts(Date.now()).dateStr;
    const startMs = adminMadridHourToUtcMs(todayStr, 12);
    const endMs = adminMadridHourToUtcMs(todayStr, 12.5);

    const screen = render(() => (
      <DesktopApp
        desktopClient={desktopClient}
        initialUrl={`/citas/w-1/new-event?date=${todayStr}&start=${startMs}&end=${endMs}&duration=0.5`}
      />
    ));

    // Verify occupied booking in preview has opaque occupied styling and legend is visible
    await expect.element(screen.getByText("Ocupado")).toBeVisible();
    const occupiedCard = document.querySelector('[data-booking-id="book-1"]') as HTMLElement | null;
    expect(occupiedCard?.classList.contains("process-color-disabled")).toBe(true);
    expect(getComputedStyle(occupiedCard!).backgroundImage).toContain("linear-gradient");

    // Select client from left search rail
    await screen.getByRole("button", { name: /Lucía Gómez 600 111 222 online/i }).click();
    await expect.element(screen.getByText(/lucia@example\.com/i)).toBeVisible();

    // Add treatment from TreatmentsFinder
    await screen.getByRole("button", { name: /\+ Corporales: Lpg Corporal/i }).click();
    await expect.element(screen.getByText("TOTAL: 50,00 €")).toBeVisible();

    // Apply estimated duration (1h)
    await screen.getByRole("button", { name: "APLICA" }).click();
    await expect.element(screen.getByText("12:00 - 13:00")).toBeVisible();

    // Toggle blockedWith and immediate confirmation email
    await screen.getByRole("checkbox", { name: /Cita libre/i }).click();
    await expect.element(screen.getByText("Cita bloqueada con Elena")).toBeVisible();
    await screen.getByRole("checkbox", { name: /Enviar correo de confirmación/i }).click();

    await screen.getByRole("button", { name: "GUARDAR CITA" }).click();
    expect(desktopClient.bookings.create.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        workerId: "w-1",
        clientId: "cli-2",
        treatments: ["TRT-101"],
        blockedWith: "w-1",
        sendConfirmationEmail: true,
      }),
    );
  });

  it("restricts worker accounts to their own Citas column without editing controls", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[2]!, // Elena worker
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/citas/w-1/new-event" />
    ));

    // Redirected from /citas/:workerId/:eventId back to /citas
    await expect.element(screen.getByRole("button", { name: "Elena" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Sofia" })).not.toBeInTheDocument();
    await expect.element(screen.getByLabelText("Procesos")).not.toBeInTheDocument();
    await expect.element(screen.getByText("GUARDAR CITA")).not.toBeInTheDocument();
  });

  it("renders pending online product orders, filters by search, and marks products as sent", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/pedidos" />);

    await expect.element(screen.getByRole("link", { name: /Pedidos/ })).toBeVisible();
    await expect.element(screen.getByTestId("pending-orders-badge")).toHaveTextContent("1");
    await expect.element(screen.getByRole("heading", { name: "Envíos pendientes" })).toBeVisible();
    await expect.element(screen.getByRole("link", { name: "Lucia Garcia" })).toBeVisible();
    await expect.element(screen.getByText("Sérum Vitamina C")).toBeVisible();
    await expect.element(screen.getByText("Es un regalo")).toBeVisible();
    await expect.element(screen.getByText("Marta Ruiz")).toBeVisible();

    // Filter with a non-matching query, then clear
    const search = screen.getByLabelText("Buscar envíos pendientes");
    await search.fill("madrid");
    await expect
      .element(screen.getByText("No hay pedidos que coincidan con la búsqueda"))
      .toBeVisible();
    await search.fill("");

    // Confirm shipment dialog marks products as sent and updates list
    await screen.getByRole("button", { name: "Enviar los productos" }).click();
    await expect.element(screen.getByText("¿Has enviado los productos del pedido?")).toBeVisible();
    await screen.getByRole("button", { name: "Sí, enviados" }).click();

    expect(desktopClient.orders.markProductsSent.mutate).toHaveBeenCalledWith({
      orderId: "ord-1",
    });
    await expect.element(screen.getByText("Ningún envío pendiente")).toBeVisible();
    await expect.element(screen.getByTestId("pending-orders-badge")).not.toBeInTheDocument();
  });

  it("hides Pedidos navigation and redirects worker accounts away from /pedidos", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[2]!,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/pedidos" />);

    await expect.element(screen.getByRole("region", { name: "Inicio" })).toBeVisible();
    await expect.element(screen.getByRole("link", { name: "Pedidos" })).not.toBeInTheDocument();
    await expect.element(screen.getByRole("link", { name: "Regalos" })).not.toBeInTheDocument();
  });

  it("renders pending online gifts, previews PDF, marks gift used, and converts gift to client bonus", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/regalos" />);

    await expect.element(screen.getByRole("link", { name: "Regalos" })).toBeVisible();
    await expect.element(screen.getByText("Paula Sánchez")).toBeVisible();

    // Selecting the gift opens detail panel with PDF preview and action buttons
    await screen.getByText("Paula Sánchez").click();
    await expect
      .element(screen.getByRole("heading", { name: "Regalo para Paula Sánchez" }))
      .toBeVisible();
    await expect
      .element(screen.getByTitle("Vista previa del regalo para Paula Sánchez"))
      .toBeVisible();
    await expect.element(screen.getByRole("link", { name: "Descargar PDF" })).toBeVisible();

    // Open Convert to bonus modal, pick an existing client, and convert
    await screen.getByRole("button", { name: "Convertir en bono" }).click();
    await expect
      .element(screen.getByRole("heading", { name: "Convertir en bono para cliente" }))
      .toBeVisible();
    await screen.getByRole("button", { name: /Lucía Gómez/ }).click();
    await screen.getByRole("button", { name: "Confirmar" }).click();

    expect(desktopClient.orders.convertGiftToBonus.mutate).toHaveBeenCalledWith({
      orderId: "ord-gift-1",
      giftId: "ord-gift-1-0",
      targetClientId: "cli-2",
    });
  });

  it("marks a selected online gift as used via confirmation dialog", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/regalos/ord-gift-1-0" />
    ));

    await expect
      .element(screen.getByRole("heading", { name: "Regalo para Paula Sánchez" }))
      .toBeVisible();
    await screen.getByRole("button", { name: "Usar" }).click();
    await expect
      .element(screen.getByText("¿Has usado todos los tratamientos de este regalo?"))
      .toBeVisible();
    await screen.getByRole("button", { name: "Sí, marcar como usado" }).click();

    expect(desktopClient.orders.markGiftUsed.mutate).toHaveBeenCalledWith({
      orderId: "ord-gift-1",
      giftId: "ord-gift-1-0",
    });
    await expect.element(screen.getByText("Ningún regalo online pendiente.")).toBeVisible();
  });

  it("navigates from ClientDetailPanel to /clientes/:id/facturas, saves fiscal details, previews PDF, and sends invoice email", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/clientes/cli-2" />
    ));

    await expect
      .element(screen.getByRole("region", { name: "Información básica del cliente" }))
      .toBeVisible();

    await screen.getByRole("button", { name: "Facturas" }).click();

    await expect
      .element(screen.getByRole("region", { name: "Facturas del cliente" }))
      .toBeVisible();
    await expect.element(screen.getByText("2 movimientos")).toBeVisible();

    await screen.getByLabelText("Nombre / Razón social *").fill("Lucía Gómez");
    await screen.getByLabelText("NIF / CIF *").fill("12345678A");
    await screen.getByLabelText("Dirección *").fill("Calle Larios 10");
    await screen.getByLabelText("Ciudad *").fill("Málaga");
    await screen.getByLabelText("Código postal *").fill("29005");

    await screen.getByRole("button", { name: "Guardar / Vista previa" }).click();

    expect(desktopClient.clients.saveBillInfo.mutate).toHaveBeenCalledWith({
      clientId: "cli-2",
      dateStr: "2026-12-10",
      billInfo: {
        name: "Lucía Gómez",
        nif: "12345678A",
        address: "Calle Larios 10",
        city: "Málaga",
        cap: "29005",
      },
    });

    await expect.element(screen.getByText("Factura Nº 14000025 guardada.")).toBeVisible();
    await expect.element(screen.getByTitle("Vista previa factura 14000025")).toBeVisible();
    await expect.element(screen.getByRole("link", { name: "Descargar PDF" })).toBeVisible();

    await screen.getByRole("button", { name: "Enviar por correo" }).click();
    await expect
      .element(screen.getByText("¿Enviar la factura Nº 14000025 a lucia@example.com?"))
      .toBeVisible();
    await screen.getByRole("button", { name: "Sí, enviar factura" }).click();

    expect(desktopClient.clients.sendBillEmail.mutate).toHaveBeenCalledWith({
      clientId: "cli-2",
      dateStr: "2026-12-10",
    });
    await expect
      .element(screen.getByText("Factura 14000025 enviada a lucia@example.com."))
      .toBeVisible();
  });

  it("hides Facturas action and redirects worker accounts away from /clientes/:id/facturas", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[2]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/clientes/cli-2/facturas" />
    ));

    await expect.element(screen.getByRole("region", { name: "Inicio" })).toBeVisible();
  });

  it("navigates from ClientDetailPanel to /clientes/:id/comunicaciones, previews template, sends email, and refreshes history", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/clientes/cli-2" />
    ));

    await expect
      .element(screen.getByRole("region", { name: "Información básica del cliente" }))
      .toBeVisible();

    await screen.getByRole("button", { name: "Comunicaciones" }).click();

    await expect
      .element(screen.getByRole("region", { name: "Comunicaciones del cliente" }))
      .toBeVisible();
    await expect.element(screen.getByText("Tu factura 14000010 · In&Out Belleza")).toBeVisible();

    // Select privacy template and check sandboxed preview iframe
    await screen.getByLabelText("Plantilla de correo").selectOptions("privacyEmail");
    const previewIframe = screen.getByTitle("Vista previa del correo");
    await expect.element(previewIframe).toBeVisible();
    await expect.element(previewIframe).toHaveAttribute("sandbox", "");

    // Trigger send and confirm
    await screen.getByRole("button", { name: "Enviar" }).click();
    await expect
      .element(screen.getByText('¿Enviar "Informativa privacidad" a lucia@example.com?'))
      .toBeVisible();
    await screen.getByRole("button", { name: "Sí, enviar correo" }).click();

    expect(desktopClient.clients.sendCommunication.mutate).toHaveBeenCalledWith({
      clientId: "cli-2",
      draft: { action: "privacyEmail" },
    });
    await expect
      .element(
        screen.getByText(
          'Correo "Información sobre protección de datos y privacidad · In&Out Belleza" enviado a lucia@example.com.',
        ),
      )
      .toBeVisible();
  });

  it("redirects worker accounts away from /clientes/:id/comunicaciones", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[2]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/clientes/cli-2/comunicaciones" />
    ));

    await expect.element(screen.getByRole("region", { name: "Inicio" })).toBeVisible();
  });

  it("soft-deletes a client from ClientDetailPanel after confirmation, shows inactive state, and removes them from search rail", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/clientes/cli-2" />
    ));

    await expect
      .element(screen.getByRole("region", { name: "Información básica del cliente" }))
      .toBeVisible();

    const searchRail = screen.getByRole("region", { name: "Lista de clientes" });
    await expect.element(searchRail.getByText("gómez")).toBeVisible();

    // Open delete confirmation dialog
    await screen.getByRole("button", { name: "Eliminar" }).click();
    await expect.element(screen.getByText("¿Eliminar el cliente?")).toBeVisible();
    await expect
      .element(screen.getByText('¿Estás seguro que quieres eliminar el cliente "Lucía Gómez"?'))
      .toBeVisible();

    // Confirm deletion inside dialog
    const dialog = screen.getByRole("dialog");
    await dialog.getByRole("button", { name: "Eliminar" }).click();

    expect(desktopClient.clients.delete.mutate).toHaveBeenCalledWith({ id: "cli-2" });

    // Card transitions to inactive state and delete button is hidden
    await expect.element(screen.getByText("Cliente eliminado")).toBeVisible();
    await expect.element(screen.getByText("Sin email")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Eliminar" })).not.toBeInTheDocument();

    // Deleted client disappears from the active client search rail
    await expect.element(searchRail.getByText("gómez")).not.toBeInTheDocument();
  });

  it("hides Eliminar button on ClientDetailPanel for worker accounts", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[2]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/clientes/cli-2" />
    ));

    await expect
      .element(screen.getByRole("region", { name: "Información básica del cliente" }))
      .toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Editar" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Eliminar" })).not.toBeInTheDocument();
  });

  it("renders quick anonymous sale finder in CashPage for single-center accounts, pre-fills CashEntryModal, and refreshes list", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/caja?date=2026-12-03" />
    ));

    const quickFinder = screen.getByRole("region", { name: "Venta rápida" });
    await expect.element(quickFinder).toBeVisible();

    // Only treatments appear (bonuses, products, and promos are filtered out)
    await expect.element(quickFinder.getByText("Lpg Corporal Corporales")).toBeVisible();
    await expect.element(quickFinder.getByText("Tarjeta Regalo")).not.toBeInTheDocument();
    await expect.element(quickFinder.getByText("Crema Hidratante")).not.toBeInTheDocument();
    await expect.element(quickFinder.getByText("Promo Verano Lpg")).not.toBeInTheDocument();

    // Filter by treatment name and click item
    await quickFinder.getByLabelText("Busca tratamientos").fill("lpg");
    await quickFinder.getByRole("button", { name: /Lpg Corporal Corporales/i }).click();

    // CashEntryModal opens pre-filled for anonymous walk-in sale
    const dialog = screen.getByRole("dialog");
    await expect.element(dialog).toBeVisible();
    await expect.element(dialog.getByLabelText("Cliente")).toHaveValue("SIN CONTACTO");
    await expect.element(dialog.getByLabelText("Valor (€) *")).toHaveValue(50);
    await expect
      .element(dialog.getByLabelText("Descripción *"))
      .toHaveValue("Lpg Corporal Corporales");

    await dialog.getByLabelText("Efectivo").click();
    await dialog.getByRole("button", { name: "Guardar" }).click();

    expect(desktopClient.cash.create.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 50,
        clientId: "",
        description: "Lpg Corporal Corporales",
        type: "efectivo",
        user: "salitre",
        cart: ["TRT-101"],
      }),
    );

    const movements = screen.getByRole("region", { name: "Movimientos de caja" });
    await expect.element(movements.getByText("Lpg Corporal Corporales")).toBeVisible();
  });

  it("opens QrScannerModal from header, shows error on unknown code, and navigates on gift and client codes", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/" />);

    const qrButton = screen.getByRole("button", { name: "Escanear QR" });
    await expect.element(qrButton).toBeVisible();
    await qrButton.click();

    const dialog = screen.getByRole("dialog");
    await expect.element(dialog).toBeVisible();
    await expect.element(dialog.getByText("Escanear código QR")).toBeVisible();

    const input = dialog.getByLabelText("O pega / escanea el código aquí");

    // 1. Unknown code displays inline error without closing the modal
    await input.fill("codigo-invalido-999");
    await dialog.getByRole("button", { name: "Buscar" }).click();
    await expect.element(dialog.getByRole("alert")).toHaveTextContent("Código QR no reconocido");
    expect(desktopClient.orders.resolveQr.query).toHaveBeenCalledWith({
      code: "codigo-invalido-999",
    });

    // 2. Gift URL resolves and navigates to /regalos/:giftId
    await input.fill("https://inandoutbelleza.es/es/mi-tarjeta-regalo/ord-gift-1-0");
    await dialog.getByRole("button", { name: "Buscar" }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("heading", { name: "Regalo para Paula Sánchez" }))
      .toBeVisible();

    // 3. Order ID resolves and navigates to /clientes/:clientId
    await qrButton.click();
    const secondDialog = screen.getByRole("dialog");
    await expect.element(secondDialog).toBeVisible();
    await secondDialog.getByLabelText("O pega / escanea el código aquí").fill("ord-1");
    await secondDialog.getByRole("button", { name: "Buscar" }).click();

    await expect.element(secondDialog).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("region", { name: "Información básica del cliente" }))
      .toBeVisible();
    await expect.element(screen.getByText("lucia@example.com")).toBeVisible();
  });

  it("hides header QR button for worker accounts", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[2]!,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/" />);

    await expect.element(screen.getByRole("link", { name: "Citas", exact: true })).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Escanear QR" }))
      .not.toBeInTheDocument();
  });

  it("renders Center HomePage with centers directory above at-risk clients and without shipments or cash cards", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/" />);

    // Greeting banner is omitted
    await expect
      .element(screen.getByRole("heading", { name: "Hola, Salitre" }))
      .not.toBeInTheDocument();

    // Centers directory section (positioned above at-risk clients)
    const directory = screen.getByRole("region", { name: "Directorio de centros" });
    await expect.element(directory).toBeVisible();
    await expect.element(directory.getByText("Calle Salitre 11, 29002 Málaga")).toBeVisible();
    await expect.element(directory.getByRole("link", { name: "952 00 11 22" })).toBeVisible();
    await expect.element(directory.getByRole("link", { name: "600 11 22 33" })).toBeVisible();
    await expect.element(directory.getByRole("heading", { name: "Buenaventura" })).toBeVisible();

    // At-risk clients section below centers directory, with clickable link and month-range tabs
    const atRiskSection = screen.getByRole("region", {
      name: "Clientas Habituales en Riesgo de Fuga",
    });
    await expect.element(atRiskSection).toBeVisible();
    expect(
      directory.element().compareDocumentPosition(atRiskSection.element()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    const atRiskClientLink = atRiskSection.getByRole("link", { name: "Lucia Garcia" });
    await expect.element(atRiskClientLink).toBeVisible();
    await expect.element(atRiskClientLink).toHaveAttribute("href", "/clientes/cli-1");
    await expect.element(atRiskSection.getByText("Hace 85 d")).toBeVisible();
    const contactLink = atRiskSection.getByRole("link", { name: "Redactar correo" });
    await expect.element(contactLink).toBeVisible();
    await expect
      .element(contactLink)
      .toHaveAttribute("href", "/clientes/cli-1/comunicaciones?template=atRiskEmail");
    await expect
      .element(atRiskSection.getByRole("tab", { name: /Todos/i }))
      .not.toBeInTheDocument();

    await atRiskSection.getByRole("tab", { name: /Hace 90–120 d/i }).click();
    await expect.element(atRiskSection.getByRole("link", { name: "Elena Lopez" })).toBeVisible();
    await expect.element(atRiskSection.getByText("Hace 105 d")).toBeVisible();
    await expect.element(atRiskSection.getByText("Hace 85 d")).not.toBeInTheDocument();
    // Elena has no email, so the contact button must not appear
    await expect
      .element(atRiskSection.getByRole("link", { name: "Redactar correo" }))
      .not.toBeInTheDocument();

    // Marta opted out of newsletter, so Redactar correo is disabled with a tooltip
    await atRiskSection.getByRole("tab", { name: /Hace 120–150 d/i }).click();
    await expect.element(atRiskSection.getByRole("link", { name: "Marta Diaz" })).toBeVisible();
    const disabledContactBtn = atRiskSection.getByRole("button", { name: "Redactar correo" });
    await expect.element(disabledContactBtn).toBeDisabled();
    await expect
      .element(disabledContactBtn)
      .toHaveAttribute(
        "title",
        "Newsletter: No — esta clienta no desea recibir correos promocionales",
      );

    // Clicking back to 60–90 d and clicking Redactar correo prefills atRiskEmail in communications page
    await atRiskSection.getByRole("tab", { name: /Hace 60–90 d/i }).click();
    await atRiskSection.getByRole("link", { name: "Redactar correo" }).click();
    await expect
      .element(screen.getByRole("heading", { name: "Comunicaciones del cliente" }))
      .toBeVisible();
    await expect.element(screen.getByLabelText("Plantilla de correo")).toHaveValue("atRiskEmail");
    await expect.element(screen.getByText("¡Te echamos de menos en In&Out Belleza!")).toBeVisible();

    // Shipments and center cash cards are not rendered on HomePage
    await expect
      .element(screen.getByRole("region", { name: "Envíos pendientes" }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("region", { name: "Resumen de caja del centro" }))
      .not.toBeInTheDocument();
    expect(desktopClient.cash.day.query).not.toHaveBeenCalled();
  });

  it("renders simplified HomePage for worker accounts without orders or cash queries", async () => {
    await page.viewport(1280, 800);
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[2]!,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/" />);

    await expect
      .element(screen.getByRole("heading", { name: "Hola, Elena Ruiz" }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("region", { name: "Directorio de centros" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("region", { name: "Envíos pendientes" }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("region", { name: "Clientas Habituales en Riesgo de Fuga" }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("region", { name: "Resumen de caja del centro" }))
      .not.toBeInTheDocument();
    expect(desktopClient.orders.pendingProducts.query).not.toHaveBeenCalled();
    expect(desktopClient.cash.day.query).not.toHaveBeenCalled();
    expect(desktopClient.clients.atRisk.query).not.toHaveBeenCalled();
  });
});
