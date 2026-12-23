/**
 * Desktop Citas (bookings) repository: day snapshot, revision polling,
 * single-booking lookup, booking CRUD mutations, and calendar schedule exceptions.
 */
export {
  ensureDesktopBookingsIndexes,
  fetchDesktopBookingById,
  fetchDesktopBookingsDay,
  fetchDesktopBookingsDayRevision,
} from "./desktopBookings/dayQuery.js";
export {
  createDesktopBooking,
  deleteDesktopBooking,
  updateDesktopBooking,
} from "./desktopBookings/bookingMutations.js";
export { upsertDesktopCalendarException } from "./desktopBookings/daySchedule.js";
