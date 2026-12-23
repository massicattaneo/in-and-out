import {
  desktopUserSchema,
  formatDesktopSubject,
  resolveDesktopActorKind,
  type DesktopAdminLevel,
  type DesktopUser,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { fetchActiveWorkers } from "../workers.js";

export const DEFAULT_DESKTOP_WEBMASTER_EMAIL = "massi.cattaneo.it@gmail.com";

function buildDesktopUserRecord(params: {
  id: string;
  name: string;
  adminLevel: DesktopAdminLevel;
  otp: string[];
}): DesktopUser {
  const kind = resolveDesktopActorKind(params.adminLevel);
  return {
    id: params.id,
    name: params.name,
    kind,
    subject: formatDesktopSubject(kind, params.id),
    permissions: { pages: [], centers: [] },
    adminLevel: params.adminLevel,
    otp: params.otp,
  };
}

/** Static center/admin accounts mirroring legacy `apps/server/src/app/serverInfo.ts`. */
export function buildStaticDesktopAdminUsers(
  webmasterEmail = DEFAULT_DESKTOP_WEBMASTER_EMAIL,
): DesktopUser[] {
  const cleanWebmaster = webmasterEmail.trim().toLowerCase() || DEFAULT_DESKTOP_WEBMASTER_EMAIL;
  const sharedAdmins = Array.from(new Set(["carmencitamr26@hotmail.com", cleanWebmaster]));

  return [
    buildDesktopUserRecord({
      id: "salitre",
      name: "Salitre",
      adminLevel: 0,
      otp: sharedAdmins,
    }),
    buildDesktopUserRecord({
      id: "buenaventura",
      name: "Buenaventura",
      adminLevel: 0,
      otp: sharedAdmins,
    }),
    buildDesktopUserRecord({
      id: "portanueva",
      name: "Puertanueva",
      adminLevel: 0,
      otp: sharedAdmins,
    }),
    buildDesktopUserRecord({
      id: "maxi",
      name: "Maxi",
      adminLevel: 2,
      otp: [cleanWebmaster],
    }),
    buildDesktopUserRecord({
      id: "carmen",
      name: "Carmen Mellado",
      adminLevel: 2,
      otp: sharedAdmins,
    }),
  ];
}

/**
 * Lists all selectable desktop accounts: static center/admin entries from legacy `serverInfo.ts`
 * concatenated with active non-deleted workers that have an email address.
 */
export async function listDesktopAdminUsers(
  db: Db,
  webmasterEmail = DEFAULT_DESKTOP_WEBMASTER_EMAIL,
): Promise<DesktopUser[]> {
  const staticUsers = buildStaticDesktopAdminUsers(webmasterEmail);
  const workers = await fetchActiveWorkers(db);

  const workerUsers: DesktopUser[] = [];
  for (const worker of workers) {
    if (worker.accessBlocked) continue;
    const email = worker.email?.trim().toLowerCase() ?? "";
    if (!email) continue;
    const candidate = desktopUserSchema.safeParse(
      buildDesktopUserRecord({
        id: worker._id,
        name: worker.fullName.trim() || worker.label.trim(),
        adminLevel: 1,
        otp: [email],
      }),
    );
    if (candidate.success) {
      workerUsers.push(candidate.data);
    }
  }

  return [...staticUsers, ...workerUsers];
}

/** Resolves a single desktop account by its `id` (static slug or worker `_id`). */
export async function findDesktopAdminUserById(
  db: Db,
  userId: string,
  webmasterEmail = DEFAULT_DESKTOP_WEBMASTER_EMAIL,
): Promise<DesktopUser | null> {
  const trimmed = userId.trim();
  if (!trimmed) return null;
  const accounts = await listDesktopAdminUsers(db, webmasterEmail);
  return accounts.find((account) => account.id === trimmed) ?? null;
}

/** Resolves effective center IDs accessible to a desktop user (scoping `center` accounts to their own center). */
export function resolveDesktopAllowedCenters(user: DesktopUser): string[] {
  if (user.permissions.centers.length > 0) {
    return [...user.permissions.centers];
  }
  if (user.kind === "center") {
    return [user.id];
  }
  return [];
}
