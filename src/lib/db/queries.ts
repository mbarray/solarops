import { getDb } from "./index";
import { getCachedDirectory } from "@/lib/db/directory-store";
import {
  enrichTaskLinks,
  enrichTicketStation,
  loadOpsState,
  withOpsState,
  type OpsState,
} from "@/lib/db/ops-store";
import {
  buildDemoAlert,
  DEMO_ALERT_ID,
  localizeDemoText,
} from "@/lib/demo/constants";
import {
  listDemoAlerts,
  writeDemoAlertFleet,
} from "@/lib/demo/scenario";
import { alertStatusForTicket } from "@/lib/ops/status-sync";
import { toScheduleIso } from "@/lib/i18n/date";
import { moroccoHourFromIso } from "@/lib/solar/morocco-time";
import {
  countActiveStations,
  sumFleetOutput,
} from "@/lib/solar/live-metrics";
import type { Locale } from "@/lib/i18n/types";
import type {
  Alert,
  DashboardStats,
  MaintenanceTicket,
  Reading,
  Station,
  StationSolarConfig,
  TechnicianTask,
  WeatherObservation,
} from "@/types";
import type { PreventiveMaintenanceReport } from "@/lib/ai/preventive-maintenance";

function localizeAlert(alert: Alert, locale: Locale): Alert {
  return {
    ...alert,
    title: localizeDemoText(alert.title, locale) ?? alert.title,
    message: localizeDemoText(alert.message, locale) ?? alert.message,
  };
}

function localizeTicket(
  ticket: MaintenanceTicket,
  locale: Locale,
): MaintenanceTicket {
  return {
    ...ticket,
    title: localizeDemoText(ticket.title, locale) ?? ticket.title,
    description:
      localizeDemoText(ticket.description, locale) ?? ticket.description,
  };
}

function localizeTask(task: TechnicianTask, locale: Locale): TechnicianTask {
  return {
    ...task,
    title: localizeDemoText(task.title, locale) ?? task.title,
    ticket_title:
      localizeDemoText(task.ticket_title, locale) ?? task.ticket_title,
    notes: localizeDemoText(task.notes, locale) ?? task.notes,
  };
}

/** SQLite rows use non-plain prototypes; RSC requires plain objects for client props. */
function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function getAllStations(): Station[] {
  const cached = getCachedDirectory();
  if (cached) {
    return toPlain(
      [...cached.stations].sort((a, b) => a.name.localeCompare(b.name, "en")),
    );
  }
  const db = getDb();
  return toPlain(
    db.prepare("SELECT * FROM stations ORDER BY name").all() as Station[],
  );
}

export function getStationById(id: number): Station | undefined {
  const cached = getCachedDirectory();
  if (cached) {
    const found = cached.stations.find((s) => Number(s.id) === Number(id));
    return found ? toPlain(found) : undefined;
  }
  const db = getDb();
  const row = db.prepare("SELECT * FROM stations WHERE id = ?").get(id) as
    | Station
    | undefined;
  return row ? toPlain(row) : undefined;
}

export function getStationReadings(
  stationId: number,
  limit = 24,
): Reading[] {
  const db = getDb();
  return toPlain(
    db
      .prepare(
        "SELECT * FROM readings WHERE station_id = ? ORDER BY timestamp DESC LIMIT ?",
      )
      .all(stationId, limit) as Reading[],
  );
}

/** Max power per Morocco-local hour (0–23) aggregated across all stored days */
export function getStationHourlyProfile(
  stationId: number,
): Array<{ hour: number; power_kw: number; irradiance: number }> {
  const db = getDb();
  const rows = toPlain(
    db
      .prepare(
        `SELECT timestamp, power_output_kw, irradiance FROM readings
         WHERE station_id = ?
         ORDER BY timestamp DESC LIMIT 500`,
      )
      .all(stationId) as Array<{
      timestamp: string;
      power_output_kw: number;
      irradiance: number;
    }>,
  );

  const byHour = new Map<number, { power_kw: number; irradiance: number }>();
  for (const row of rows) {
    const hour = moroccoHourFromIso(row.timestamp);
    const prev = byHour.get(hour);
    if (!prev || row.power_output_kw > prev.power_kw) {
      byHour.set(hour, {
        power_kw: row.power_output_kw,
        irradiance: row.irradiance,
      });
    }
  }

  return Array.from(byHour.entries())
    .map(([hour, v]) => ({ hour, ...v }))
    .sort((a, b) => a.hour - b.hour);
}

function loadAlertsFromSqlite(): Alert[] {
  const db = getDb();
  return toPlain(
    db
      .prepare(
        `SELECT a.*, s.name as station_name FROM alerts a
         JOIN stations s ON s.id = a.station_id
         ORDER BY a.created_at DESC`,
      )
      .all() as Alert[],
  );
}

function getAlertFromSqlite(id: number): Alert | undefined {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT a.*, s.name as station_name FROM alerts a
       JOIN stations s ON s.id = a.station_id WHERE a.id = ?`,
    )
    .get(id) as Alert | undefined;
  return row ? toPlain(row) : undefined;
}

function readDurableAlert(state: OpsState, id: number): Alert | undefined {
  const fromFleet = listDemoAlerts(state).find(
    (alert) => Number(alert.id) === Number(id),
  );
  if (fromFleet) {
    const override = state.alertOverrides?.[String(id)];
    if (!override) return { ...fromFleet };
    return {
      ...fromFleet,
      status: override.status,
      resolved_at: override.resolved_at ?? fromFleet.resolved_at,
      ticket_id: override.ticket_id ?? fromFleet.ticket_id ?? null,
    };
  }
  const fromSqlite = getAlertFromSqlite(id);
  if (!fromSqlite) return undefined;
  const override = state.alertOverrides?.[String(id)];
  if (!override) return { ...fromSqlite, ticket_id: null };
  return {
    ...fromSqlite,
    status: override.status,
    resolved_at: override.resolved_at ?? fromSqlite.resolved_at,
    ticket_id: override.ticket_id ?? null,
  };
}

function writeDurableAlert(state: OpsState, alert: Alert) {
  state.alertOverrides = state.alertOverrides ?? {};
  state.alertOverrides[String(alert.id)] = {
    status: alert.status,
    resolved_at: alert.resolved_at,
    ticket_id: alert.ticket_id ?? null,
  };

  const fleet = listDemoAlerts(state);
  if (fleet.length > 0 || state.demoMode) {
    const next = [...fleet];
    const idx = next.findIndex((a) => Number(a.id) === Number(alert.id));
    if (idx >= 0) next[idx] = { ...alert };
    else next.push({ ...alert });
    writeDemoAlertFleet(state, next);
  }

  try {
    const db = getDb();
    db.prepare(
      "UPDATE alerts SET status = ?, resolved_at = ? WHERE id = ?",
    ).run(alert.status, alert.resolved_at, Number(alert.id));
  } catch {
    // SQLite may be empty on a cold Vercel instance — Blob is authoritative.
  }
}

function syncAlertWithTicket(
  state: OpsState,
  ticket: MaintenanceTicket,
) {
  const nextStatus = alertStatusForTicket(ticket.status);
  if (!nextStatus) return;

  const linkedIds = new Set<number>();
  for (const alert of listDemoAlerts(state)) {
    if (
      alert.ticket_id != null &&
      Number(alert.ticket_id) === Number(ticket.id)
    ) {
      linkedIds.add(Number(alert.id));
    }
  }
  for (const [alertId, override] of Object.entries(state.alertOverrides ?? {})) {
    if (Number(override.ticket_id) === Number(ticket.id)) {
      linkedIds.add(Number(alertId));
    }
  }

  const now = new Date().toISOString();
  for (const alertId of linkedIds) {
    const base =
      readDurableAlert(state, alertId) ??
      (state.demoMode ? buildDemoAlert(undefined, alertId) : undefined);
    if (!base) continue;
    writeDurableAlert(state, {
      ...base,
      status: nextStatus,
      resolved_at: nextStatus === "resolved" ? now : null,
      ticket_id: Number(ticket.id),
    });
  }
}

function cancelLinkedTicket(state: OpsState, ticketId: number) {
  const ticket = state.tickets.find((t) => Number(t.id) === Number(ticketId));
  if (!ticket) return;
  if (["completed", "cancelled"].includes(ticket.status)) return;
  ticket.status = "cancelled";
  ticket.completed_at = null;
  for (const task of linkedTasks(state, ticketId)) {
    if (task.status !== "completed") {
      task.status = "completed";
      task.completed_at = task.completed_at ?? new Date().toISOString();
      task.notes = task.notes
        ? `${task.notes}\n(cancelled with alert close)`
        : "cancelled with alert close";
    }
  }
}

/** Merge durable Blob demo fleet / overrides (survives serverless cold starts). */
export async function getAllAlerts(
  status?: string,
  locale: Locale = "fr",
): Promise<Alert[]> {
  const state = await loadOpsState();

  let alerts: Alert[];
  // After admin clear: stay empty — never auto-generate alerts/tickets.
  if (state.alertsCleared) {
    alerts = [];
  } else {
    const fleet = listDemoAlerts(state);
    if (fleet.length > 0) {
      const overrides = state.alertOverrides ?? {};
      alerts = fleet.map((durable) => {
        const override = overrides[String(durable.id)];
        return {
          ...durable,
          status: override?.status ?? durable.status,
          resolved_at: override?.resolved_at ?? durable.resolved_at,
          ticket_id: override?.ticket_id ?? durable.ticket_id ?? null,
          station_name: durable.station_name,
        };
      });
    } else {
      const overrides = state.alertOverrides ?? {};
      alerts = loadAlertsFromSqlite().map((alert) => {
        const override = overrides[String(alert.id)];
        return override
          ? {
              ...alert,
              status: override.status,
              resolved_at: override.resolved_at ?? alert.resolved_at,
              ticket_id: override.ticket_id ?? null,
            }
          : { ...alert, ticket_id: null };
      });
    }
  }

  // Heal drift in the response: linked ticket status is source of truth.
  alerts = alerts.map((alert) => {
    if (!alert.ticket_id) return alert;
    const ticket = state.tickets.find(
      (t) => Number(t.id) === Number(alert.ticket_id),
    );
    if (!ticket) return alert;
    const next = alertStatusForTicket(ticket.status);
    if (!next || next === alert.status) return alert;
    return {
      ...alert,
      status: next,
      resolved_at:
        next === "resolved"
          ? ticket.completed_at ?? new Date().toISOString()
          : null,
      ticket_id: Number(ticket.id),
    };
  });

  const localized = alerts.map((alert) => localizeAlert(alert, locale));
  return status
    ? localized.filter((alert) => alert.status === status)
    : localized;
}

export async function updateAlertStatus(
  id: number,
  status: string,
  locale: Locale = "fr",
): Promise<Alert | undefined> {
  const updated = await withOpsState((state) => {
    const base = readDurableAlert(state, id);
    if (!base) return undefined;

    // Closing an alert must always resolve it. Incomplete linked work is cancelled.
    if (status === "resolved" && base.ticket_id) {
      cancelLinkedTicket(state, Number(base.ticket_id));
    }

    const resolvedAt =
      status === "resolved" ? new Date().toISOString() : null;
    const next: Alert = {
      ...base,
      status: status as Alert["status"],
      resolved_at: resolvedAt,
      ticket_id: base.ticket_id ?? null,
    };
    writeDurableAlert(state, next);
    return next;
  });

  return updated ? localizeAlert(updated, locale) : undefined;
}

/**
 * Assign work — creates corrective Maintenance ticket + technician task.
 * Alert becomes acknowledged and links to the ticket.
 */
export async function assignAlertToTechnician(input: {
  id: number;
  assigned_to: string;
  scheduled_date: string;
  notes?: string;
  locale?: Locale;
}): Promise<
  | { alert: Alert; ticket: MaintenanceTicket; tasks: TechnicianTask[] }
  | undefined
> {
  const locale = input.locale ?? "fr";
  const assignee = input.assigned_to.trim();
  if (!assignee) return undefined;

  const result = await withOpsState((state) => {
    const base =
      readDurableAlert(state, input.id) ??
      (state.demoMode ? buildDemoAlert(undefined, input.id) : undefined);
    if (!base) return undefined;

    // Idempotent: already assigned → return existing ticket/tasks.
    if (base.ticket_id) {
      const ticket = state.tickets.find(
        (t) => Number(t.id) === Number(base.ticket_id),
      );
      if (ticket) {
        return {
          alert: base,
          ticket: enrichTicketStation({ ...ticket }),
          tasks: linkedTasks(state, Number(base.ticket_id)).map((task) =>
            enrichTaskLinks({ ...task }, state.tickets),
          ),
        };
      }
    }

    const localized = localizeAlert(base, locale);
    const priority =
      localized.severity === "critical"
        ? "critical"
        : localized.severity === "warning"
          ? "high"
          : "medium";

    const ticketId = state.nextTicketId++;
    const assignedAt = new Date().toISOString();
    const scheduled = toScheduleIso(input.scheduled_date);
    const ticket: MaintenanceTicket = enrichTicketStation({
      id: ticketId,
      station_id: Number(localized.station_id),
      title: localized.title,
      description:
        [
          localized.message,
          input.notes?.trim() ? `Notes: ${input.notes.trim()}` : null,
        ]
          .filter(Boolean)
          .join("\n\n") || localized.title,
      priority: priority as MaintenanceTicket["priority"],
      status: "scheduled",
      type: "corrective",
      assigned_to: assignee,
      scheduled_date: scheduled,
      assigned_at: assignedAt,
      completed_at: null,
      created_at: assignedAt,
      station_name: localized.station_name ?? "Inezgane 01",
    });
    state.tickets.push(ticket);

    const task: TechnicianTask = {
      id: state.nextTaskId++,
      ticket_id: ticketId,
      technician_name: assignee,
      title: ticket.title,
      status: "pending",
      due_date: scheduled,
      completed_at: null,
      notes:
        input.notes?.trim() ||
        (locale === "en" ? `Alert #${base.id}` : `Alerte #${base.id}`),
      created_at: assignedAt,
      ticket_title: ticket.title,
      station_name: ticket.station_name,
    };
    state.tasks.push(task);

    const alert: Alert = {
      ...base,
      id: Number(base.id) || DEMO_ALERT_ID,
      status: "acknowledged",
      resolved_at: null,
      ticket_id: ticketId,
      station_name: ticket.station_name,
    };
    writeDurableAlert(state, alert);

    return {
      alert,
      ticket: enrichTicketStation({ ...ticket }),
      tasks: [enrichTaskLinks({ ...task }, state.tickets)],
    };
  });

  if (!result) return undefined;
  return {
    alert: localizeAlert(result.alert, locale),
    ticket: localizeTicket(result.ticket, locale),
    tasks: result.tasks.map((task) => localizeTask(task, locale)),
  };
}

/** Close alert (false alarm or after work). Cancels incomplete linked tickets. */
export async function closeAlertWithoutTicket(
  id: number,
  locale: Locale = "fr",
): Promise<Alert | undefined> {
  return updateAlertStatus(id, "resolved", locale);
}

/** Tickets/tasks are durable (Vercel Blob) so assignments survive serverless instances. */
export async function getAllTickets(
  status?: string,
  locale: Locale = "fr",
): Promise<MaintenanceTicket[]> {
  const state = await loadOpsState();
  if (state.alertsCleared) return [];
  const tickets = state.tickets
    .map(enrichTicketStation)
    .map((ticket) => localizeTicket(ticket, locale))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return status ? tickets.filter((t) => t.status === status) : tickets;
}

export async function getTicketById(
  id: number,
): Promise<MaintenanceTicket | undefined> {
  const state = await loadOpsState();
  const ticket = state.tickets.find((t) => Number(t.id) === Number(id));
  return ticket ? enrichTicketStation(ticket) : undefined;
}

function linkedTasks(state: OpsState, ticketId: number) {
  const id = Number(ticketId);
  return state.tasks.filter((task) => Number(task.ticket_id) === id);
}

function syncTasksToTicketStatus(
  state: OpsState,
  ticketId: number,
  ticketStatus: MaintenanceTicket["status"],
) {
  const now = new Date().toISOString();

  for (const task of linkedTasks(state, ticketId)) {
    if (ticketStatus === "scheduled" || ticketStatus === "open") {
      if (task.status !== "completed") {
        task.status = "pending";
        task.completed_at = null;
      }
    } else if (ticketStatus === "in_progress") {
      if (task.status !== "completed") {
        task.status = "in_progress";
        task.completed_at = null;
      }
    } else if (ticketStatus === "completed" || ticketStatus === "cancelled") {
      task.status = "completed";
      task.completed_at = task.completed_at ?? now;
    }
  }
}

/** When a ticket is closed, open a fresh unassigned follow-up on the same plant. */
function openFollowUpTicket(state: OpsState, closed: MaintenanceTicket) {
  if (state.alertsCleared) return;
  const alreadyOpen = state.tickets.some(
    (t) =>
      Number(t.station_id) === Number(closed.station_id) &&
      !["completed", "cancelled"].includes(t.status) &&
      Number(t.id) !== Number(closed.id),
  );
  if (alreadyOpen) return;

  const id = state.nextTicketId++;
  const station = closed.station_name ?? `station #${closed.station_id}`;
  state.tickets.push(
    enrichTicketStation({
      id,
      station_id: Number(closed.station_id),
      title: `Suivi — ${closed.title}`,
      description: `Nouveau ticket ouvert après clôture du ticket #${closed.id} sur ${station}.`,
      priority: closed.priority === "critical" ? "high" : "medium",
      status: "open",
      type: closed.type === "corrective" ? "inspection" : closed.type,
      assigned_to: null,
      scheduled_date: null,
      assigned_at: null,
      completed_at: null,
      created_at: new Date().toISOString(),
      station_name: closed.station_name,
    }),
  );
}

function completeTicket(state: OpsState, ticket: MaintenanceTicket) {
  if (ticket.status === "completed") return;
  ticket.status = "completed";
  ticket.completed_at = new Date().toISOString();
  syncTasksToTicketStatus(state, ticket.id, "completed");
  // Completing work closes the linked alert.
  syncAlertWithTicket(state, ticket);
  // Demo stays single-case; skip follow-up spam that confuses status sync.
  if (!state.demoMode && ticket.type === "corrective") {
    openFollowUpTicket(state, ticket);
  }
}

function isCleaningLikeTicket(ticket: MaintenanceTicket): boolean {
  const text = `${ticket.title} ${ticket.description ?? ""}`.toLowerCase();
  return /clean|nettoyage|panel|panneau|soiling|encrass|inspect/.test(text);
}

/** Persist completion into SQLite station health so AI risk scores update. */
export function applyTicketCompletionSideEffects(
  ticket: MaintenanceTicket,
): void {
  const completedAt = ticket.completed_at ?? new Date().toISOString();
  const db = getDb();
  db.prepare(
    "UPDATE stations SET last_maintenance_at = ? WHERE id = ?",
  ).run(completedAt, Number(ticket.station_id));

  if (isCleaningLikeTicket(ticket)) {
    db.prepare(
      `UPDATE station_solar_config
       SET soiling_loss_pct = max(2.0, soiling_loss_pct - 2.5),
           health_factor = min(1.0, health_factor + 0.06)
       WHERE station_id = ?`,
    ).run(Number(ticket.station_id));

    db.prepare(
      `UPDATE stations
       SET status = CASE WHEN status = 'degraded' THEN 'online' ELSE status END,
           efficiency = min(100, efficiency + 3)
       WHERE id = ?`,
    ).run(Number(ticket.station_id));
  }

  invalidatePreventiveReports();
}

export function invalidatePreventiveReports(): void {
  const db = getDb();
  db.prepare("DELETE FROM preventive_ai_reports").run();
}

function syncTicketFromTasks(state: OpsState, ticketId: number) {
  const ticket = state.tickets.find((t) => Number(t.id) === Number(ticketId));
  if (!ticket) return;
  if (ticket.status === "cancelled") return;

  const linked = linkedTasks(state, ticketId);
  if (linked.length === 0) return;

  const allCompleted = linked.every((task) => task.status === "completed");
  const anyInProgress = linked.some((task) => task.status === "in_progress");
  const anyPending = linked.some((task) => task.status === "pending");

  if (allCompleted) {
    completeTicket(state, ticket);
  } else if (anyInProgress) {
    ticket.status = "in_progress";
    ticket.completed_at = null;
    syncAlertWithTicket(state, ticket);
  } else if (anyPending) {
    ticket.status = "scheduled";
    ticket.completed_at = null;
    syncAlertWithTicket(state, ticket);
  }
}

export async function updateTicketStatus(
  id: number,
  status: string,
): Promise<
  | { ticket: MaintenanceTicket; tasks: TechnicianTask[] }
  | undefined
> {
  const updated = await withOpsState((state) => {
    const ticket = state.tickets.find((t) => Number(t.id) === Number(id));
    if (!ticket) return undefined;
    const wasCompleted = ticket.status === "completed";

    if (status === "completed") {
      completeTicket(state, ticket);
    } else {
      ticket.status = status as MaintenanceTicket["status"];
      if (status !== "cancelled") ticket.completed_at = null;
      syncTasksToTicketStatus(state, Number(id), ticket.status);
      syncAlertWithTicket(state, ticket);
    }

    const tasks = linkedTasks(state, Number(id)).map((task) =>
      enrichTaskLinks({ ...task }, state.tickets),
    );
    return {
      ticket: enrichTicketStation({ ...ticket }),
      tasks,
      newlyCompleted: !wasCompleted && ticket.status === "completed",
    };
  });

  if (updated?.newlyCompleted) {
    applyTicketCompletionSideEffects(updated.ticket);
  }

  return updated
    ? { ticket: updated.ticket, tasks: updated.tasks }
    : undefined;
}

/** Schedule an open ticket: date, assignee, status → scheduled + technician task. */
export async function scheduleTicket(input: {
  id: number;
  scheduled_date: string;
  assigned_to: string;
  notes?: string;
}): Promise<
  | { ticket: MaintenanceTicket; tasks: TechnicianTask[] }
  | undefined
> {
  return withOpsState((state) => {
    const ticket = state.tickets.find((t) => Number(t.id) === Number(input.id));
    if (!ticket) return undefined;

    const assignedAt = new Date().toISOString();
    const scheduled = toScheduleIso(input.scheduled_date);
    ticket.status = "scheduled";
    ticket.scheduled_date = scheduled;
    ticket.assigned_to = input.assigned_to;
    ticket.assigned_at = assignedAt;

    const openTasks = state.tasks.filter(
      (task) =>
        Number(task.ticket_id) === Number(input.id) &&
        task.status !== "completed",
    );

    if (openTasks.length === 0) {
      state.tasks.push({
        id: state.nextTaskId++,
        ticket_id: input.id,
        technician_name: input.assigned_to,
        title: ticket.title,
        status: "pending",
        due_date: scheduled,
        completed_at: null,
        notes: input.notes?.trim() || null,
        created_at: assignedAt,
        ticket_title: ticket.title,
        station_name: ticket.station_name,
      });
    } else {
      for (const task of openTasks) {
        task.technician_name = input.assigned_to;
        task.due_date = scheduled;
        if (input.notes?.trim()) task.notes = input.notes.trim();
      }
    }

    const tasks = linkedTasks(state, Number(input.id)).map((task) =>
      enrichTaskLinks({ ...task }, state.tickets),
    );
    return {
      ticket: enrichTicketStation({ ...ticket }),
      tasks,
    };
  });
}

export async function createMaintenanceTicket(input: {
  station_id: number;
  title: string;
  description: string;
  priority: string;
  type?: string;
  scheduled_date?: string;
  assigned_to?: string;
  notes?: string;
}): Promise<MaintenanceTicket> {
  return withOpsState((state) => {
    const scheduled = toScheduleIso(
      input.scheduled_date ??
        new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    );
    const assignee = input.assigned_to?.trim() || null;
    const id = state.nextTicketId++;
    const now = new Date().toISOString();

    const ticket: MaintenanceTicket = enrichTicketStation({
      id,
      station_id: input.station_id,
      title: input.title,
      description: input.description,
      priority: input.priority as MaintenanceTicket["priority"],
      // Without an assignee there is no technician task — keep it open.
      status: assignee ? "scheduled" : "open",
      type: (input.type ?? "preventive") as MaintenanceTicket["type"],
      assigned_to: assignee,
      scheduled_date: assignee ? scheduled : null,
      assigned_at: assignee ? now : null,
      completed_at: null,
      created_at: now,
    });

    state.tickets.push(ticket);

    if (assignee) {
      state.tasks.push({
        id: state.nextTaskId++,
        ticket_id: id,
        technician_name: assignee,
        title: input.title,
        status: "pending",
        due_date: scheduled,
        completed_at: null,
        notes: input.notes?.trim() || null,
        created_at: now,
        ticket_title: input.title,
        station_name: ticket.station_name,
      });
    }

    return { ...ticket };
  });
}

export async function getAllTasks(
  status?: string,
  locale: Locale = "fr",
): Promise<TechnicianTask[]> {
  const state = await loadOpsState();
  if (state.alertsCleared) return [];
  let tasks = state.tasks
    .map((task) => enrichTaskLinks(task, state.tickets))
    .map((task) => localizeTask(task, locale));
  if (status) tasks = tasks.filter((t) => t.status === status);
  return tasks.sort((a, b) =>
    (a.due_date ?? "").localeCompare(b.due_date ?? ""),
  );
}

export async function getTasksForTicket(
  ticketId: number,
): Promise<TechnicianTask[]> {
  const tasks = await getAllTasks();
  const order = { in_progress: 0, pending: 1, completed: 2 } as const;
  return tasks
    .filter((t) => Number(t.ticket_id) === Number(ticketId))
    .sort(
      (a, b) =>
        (order[a.status] ?? 9) - (order[b.status] ?? 9) ||
        (a.due_date ?? "").localeCompare(b.due_date ?? ""),
    );
}

export async function getTaskById(
  id: number,
): Promise<TechnicianTask | undefined> {
  const state = await loadOpsState();
  const task = state.tasks.find((t) => Number(t.id) === Number(id));
  return task ? enrichTaskLinks(task, state.tickets) : undefined;
}

export async function updateTaskStatus(
  id: number,
  status: string,
): Promise<
  | { task: TechnicianTask; ticket: MaintenanceTicket | undefined }
  | undefined
> {
  const updated = await withOpsState((state) => {
    const task = state.tasks.find((t) => Number(t.id) === Number(id));
    if (!task) return undefined;
    const ticketBefore = state.tickets.find(
      (t) => Number(t.id) === Number(task.ticket_id),
    );
    const wasCompleted = ticketBefore?.status === "completed";

    task.status = status as TechnicianTask["status"];
    if (status === "completed") {
      task.completed_at = new Date().toISOString();
    } else {
      task.completed_at = null;
    }
    syncTicketFromTasks(state, Number(task.ticket_id));
    const ticket = state.tickets.find(
      (t) => Number(t.id) === Number(task.ticket_id),
    );
    return {
      task: enrichTaskLinks({ ...task }, state.tickets),
      ticket: ticket ? enrichTicketStation({ ...ticket }) : undefined,
      newlyCompleted:
        !wasCompleted && ticket?.status === "completed",
    };
  });

  if (updated?.newlyCompleted && updated.ticket) {
    applyTicketCompletionSideEffects(updated.ticket);
  }

  return updated
    ? { task: updated.task, ticket: updated.ticket }
    : undefined;
}

/**
 * Maintenance board tickets. Completed stay visible so status sync is obvious;
 * cancelled are hidden.
 */
export async function getActiveTickets(
  locale: Locale = "fr",
): Promise<MaintenanceTicket[]> {
  const tickets = await getAllTickets(undefined, locale);
  return tickets
    .filter((t) => t.status !== "cancelled")
    .sort((a, b) => {
      const rank = (status: string) =>
        status === "completed" ? 1 : status === "open" ? 2 : 0;
      return (
        rank(a.status) - rank(b.status) ||
        b.created_at.localeCompare(a.created_at)
      );
    });
}

export function getStationSolarConfig(
  stationId: number,
): StationSolarConfig | undefined {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM station_solar_config WHERE station_id = ?")
    .get(stationId) as StationSolarConfig | undefined;
  return row ? toPlain(row) : undefined;
}

export function getLatestWeather(
  region = "souss-massa",
  limit = 24,
): WeatherObservation[] {
  const db = getDb();
  return toPlain(
    db
      .prepare(
        `SELECT * FROM weather_observations
         WHERE region = ? ORDER BY timestamp DESC LIMIT ?`,
      )
      .all(region, limit) as WeatherObservation[],
  );
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const db = getDb();
  const stations = toPlain(
    db.prepare("SELECT * FROM stations").all() as Station[],
  );

  const [tickets, tasks, alerts] = await Promise.all([
    getAllTickets(),
    getAllTasks(),
    getAllAlerts(undefined, "fr"),
  ]);
  const openAlerts = alerts.filter((a) => a.status === "open").length;
  const criticalAlerts = alerts.filter(
    (a) => a.status === "open" && a.severity === "critical",
  ).length;
  const openTickets = tickets.filter(
    (t) => !["completed", "cancelled"].includes(t.status),
  ).length;
  const pendingTasks = tasks.filter((t) => t.status === "pending").length;

  return {
    totalStations: stations.length,
    onlineStations: countActiveStations(stations),
    totalCapacityKw: stations.reduce((sum, s) => sum + s.capacity_kw, 0),
    currentOutputKw: sumFleetOutput(stations),
    openAlerts,
    criticalAlerts,
    openTickets,
    pendingTasks,
    avgEfficiency:
      stations.length > 0
        ? stations.reduce((sum, s) => sum + s.efficiency, 0) / stations.length
        : 0,
  };
}

export async function savePreventiveReport(
  report: PreventiveMaintenanceReport,
): Promise<void> {
  const db = getDb();
  db.prepare(
    `INSERT INTO preventive_ai_reports (report_json, model, generated_at) VALUES (?, ?, ?)`,
  ).run(JSON.stringify(report), report.model, report.generated_at);

  await withOpsState((state) => {
    state.preventiveReport = report;
  });
}

export async function getLatestPreventiveReport(): Promise<
  PreventiveMaintenanceReport | undefined
> {
  const state = await loadOpsState();
  if (state.preventiveReport) {
    return toPlain(state.preventiveReport);
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT report_json, model, generated_at FROM preventive_ai_reports
       ORDER BY id DESC LIMIT 1`,
    )
    .get() as
    | { report_json: string; model: string; generated_at: string }
    | undefined;

  if (!row) return undefined;
  const parsed = JSON.parse(row.report_json) as PreventiveMaintenanceReport;
  return toPlain({ ...parsed, generated_at: row.generated_at, model: row.model });
}

export async function isDemoMode(): Promise<boolean> {
  const state = await loadOpsState();
  return Boolean(state.demoMode);
}
