/**
 * Desktop authentication repository: static/worker accounts, OTP challenges, and revocable desktop sessions.
 */
export {
  DEFAULT_DESKTOP_WEBMASTER_EMAIL,
  buildStaticDesktopAdminUsers,
  findDesktopAdminUserById,
  listDesktopAdminUsers,
  resolveDesktopAllowedCenters,
} from "./desktopAuth/desktopAccounts.js";
export {
  DESKTOP_OTP_CHALLENGES_COLLECTION,
  requestDesktopOtp,
  verifyDesktopOtp,
} from "./desktopAuth/desktopOtpChallenges.js";
export {
  DESKTOP_SESSIONS_COLLECTION,
  listDesktopSessions,
  resolveActiveDesktopSessionUser,
  revokeDesktopSession,
  revokeDesktopSessionsBulk,
  type DesktopSessionDoc,
} from "./desktopAuth/desktopSessions.js";
