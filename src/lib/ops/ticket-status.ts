import type { MaintenanceTicket, TechnicianTask } from "@/types";

const RANK: Record<string, number> = {
  open: 0,
  scheduled: 1,
  pending: 1,
  in_progress: 2,
  completed: 3,
  cancelled: 3,
};

/** Derive maintenance ticket status from its technician tasks. */
export function ticketStatusFromTasks(
  tasks: TechnicianTask[],
  fallback?: MaintenanceTicket["status"] | string,
): string {
  if (tasks.length === 0) return fallback ?? "open";

  let derived = fallback ?? "open";
  if (tasks.every((task) => task.status === "completed")) {
    derived = "completed";
  } else if (tasks.some((task) => task.status === "in_progress")) {
    derived = "in_progress";
  } else if (tasks.some((task) => task.status === "pending")) {
    derived = "scheduled";
  }

  // Never let a stale task list downgrade a newer ticket status from the API.
  if (fallback && (RANK[fallback] ?? 0) > (RANK[derived] ?? 0)) {
    return fallback;
  }
  return derived;
}

export function ticketStatusAfterTaskUpdate(
  next: "in_progress" | "completed" | "pending",
): string {
  if (next === "completed") return "completed";
  if (next === "in_progress") return "in_progress";
  return "scheduled";
}
