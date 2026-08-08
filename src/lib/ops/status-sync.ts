import type { Alert, MaintenanceTicket, TechnicianTask } from "@/types";

/**
 * Canonical lifecycle (what each button must produce):
 *
 * Alerts
 *  - Assign work  → alert:acknowledged + ticket:scheduled + task:pending
 *  - Close without ticket / Close alert → alert:resolved
 *    (if a linked ticket is still open, it is cancelled)
 *
 * Maintenance / Tasks
 *  - Schedule → ticket:scheduled + task:pending
 *  - Start    → ticket:in_progress + task:in_progress
 *  - Complete → ticket:completed + task:completed (+ linked alert:resolved)
 */

export function taskStatusForTicket(
  ticketStatus: MaintenanceTicket["status"],
): TechnicianTask["status"] | null {
  if (ticketStatus === "scheduled" || ticketStatus === "open") return "pending";
  if (ticketStatus === "in_progress") return "in_progress";
  if (ticketStatus === "completed" || ticketStatus === "cancelled") {
    return "completed";
  }
  return null;
}

export function alertStatusForTicket(
  ticketStatus: MaintenanceTicket["status"],
): Alert["status"] | null {
  if (ticketStatus === "completed") return "resolved";
  if (
    ticketStatus === "scheduled" ||
    ticketStatus === "in_progress" ||
    ticketStatus === "open"
  ) {
    return "acknowledged";
  }
  return null;
}
