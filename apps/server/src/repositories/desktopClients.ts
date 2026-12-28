/**
 * Desktop Clients repository: paginated client directory, client detail with loyalty stats,
 * client CRUD mutations, and today's active bookings feed across authorized physical centers.
 */
export { fetchDesktopAtRiskClients } from "./desktopClients/atRiskClientsQuery.js";
export { fetchDesktopClientById } from "./desktopClients/clientDetailQuery.js";
export { fetchDesktopClientsPage } from "./desktopClients/clientDirectoryQuery.js";
export {
  createDesktopClient,
  deleteDesktopClient,
  updateDesktopClient,
} from "./desktopClients/clientMutations.js";
export { fetchDesktopTodayBookings } from "./desktopClients/todayBookingsQuery.js";
