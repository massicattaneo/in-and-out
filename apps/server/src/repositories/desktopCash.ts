/**
 * Desktop cash register (`/caja`) repository: daily movement summaries and cash entry mutations.
 */
export { fetchDesktopCashDay } from "./desktopCash/cashDaySummary.js";
export {
  createDesktopCashDeposit,
  createDesktopCashEntry,
  deleteDesktopCashEntry,
  updateDesktopCashEntry,
} from "./desktopCash/cashEntryMutations.js";
