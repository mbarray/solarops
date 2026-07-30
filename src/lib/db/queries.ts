import { getDb } from "./index";
import { moroccoHourFromIso } from "@/lib/solar/morocco-time";
import {
  countActiveStations,
  sumFleetOutput,
} from "@/lib/solar/live-metrics";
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

/** SQLite rows use non-plain prototypes; RSC requires plain objects for client props. */
function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function getAllStations(): Station[] {
  const db = getDb();
  return toPlain(
    db.prepare("SELECT * FROM stations ORDER BY name").all() as Station[],
  );
}

export function getStationById(id: number): Station | undefined {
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

export function getAllAlerts(status?: string): Alert[] {
  const db = getDb();
  const sql = status
    ? `SELECT a.*, s.name as station_name FROM alerts a
       JOIN stations s ON s.id = a.station_id
       WHERE a.status = ? ORDER BY a.created_at DESC`
    : `SELECT a.*, s.name as station_name FROM alerts a
       JOIN stations s ON s.id = a.station_id
       ORDER BY a.created_at DESC`;
  return toPlain(
    (status
      ? db.prepare(sql).all(status)
      : db.prepare(sql).all()) as Alert[],
  );
}

export function updateAlertStatus(
  id: number,
  status: string,
): Alert | undefined {
  const db = getDb();
  const resolvedAt = status === "resolved" ? new Date().toISOString() : null;
  db.prepare(
    "UPDATE alerts SET status = ?, resolved_at = COALESCE(?, resolved_at) WHERE id = ?",
  ).run(status, resolvedAt, id);
  const row = db
    .prepare(
      `SELECT a.*, s.name as station_name FROM alerts a
       JOIN stations s ON s.id = a.station_id WHERE a.id = ?`,
    )
    .get(id) as Alert | undefined;
  return row ? toPlain(row) : undefined;
}

export function getAllTickets(status?: string): MaintenanceTicket[] {
  const db = getDb();
  const sql = status
    ? `SELECT t.*, s.name as station_name FROM maintenance_tickets t
       JOIN stations s ON s.id = t.station_id
       WHERE t.status = ? ORDER BY t.created_at DESC`
    : `SELECT t.*, s.name as station_name FROM maintenance_tickets t
       JOIN stations s ON s.id = t.station_id
       ORDER BY t.created_at DESC`;
  return toPlain(
    (status
      ? db.prepare(sql).all(status)
      : db.prepare(sql).all()) as MaintenanceTicket[],
  );
}

export function getTicketById(id: number): MaintenanceTicket | undefined {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT t.*, s.name as station_name FROM maintenance_tickets t
       JOIN stations s ON s.id = t.station_id WHERE t.id = ?`,
    )
    .get(id) as MaintenanceTicket | undefined;
  return row ? toPlain(row) : undefined;
}

export function updateTicketStatus(
  id: number,
  status: string,
): MaintenanceTicket | undefined {
  const db = getDb();
  const completedAt = status === "completed" ? new Date().toISOString() : null;
  db.prepare(
    "UPDATE maintenance_tickets SET status = ?, completed_at = COALESCE(?, completed_at) WHERE id = ?",
  ).run(status, completedAt, id);
  return getTicketById(id);
}

export function createMaintenanceTicket(input: {
  station_id: number;
  title: string;
  description: string;
  priority: string;
  type?: string;
  scheduled_date?: string;
}): MaintenanceTicket {
  const db = getDb();
  const scheduled =
    input.scheduled_date ??
    new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

  const result = db
    .prepare(
      `INSERT INTO maintenance_tickets (station_id, title, description, priority, status, type, scheduled_date)
       VALUES (?, ?, ?, ?, 'scheduled', ?, ?)`,
    )
    .run(
      input.station_id,
      input.title,
      input.description,
      input.priority,
      input.type ?? "preventive",
      scheduled,
    );

  const ticket = getTicketById(Number(result.lastInsertRowid));
  if (!ticket) throw new Error("Failed to create ticket");
  return ticket;
}

export function getAllTasks(status?: string): TechnicianTask[] {
  const db = getDb();
  const sql = status
    ? `SELECT tk.*, t.title as ticket_title, s.name as station_name
       FROM technician_tasks tk
       JOIN maintenance_tickets t ON t.id = tk.ticket_id
       JOIN stations s ON s.id = t.station_id
       WHERE tk.status = ? ORDER BY tk.due_date ASC`
    : `SELECT tk.*, t.title as ticket_title, s.name as station_name
       FROM technician_tasks tk
       JOIN maintenance_tickets t ON t.id = tk.ticket_id
       JOIN stations s ON s.id = t.station_id
       ORDER BY tk.due_date ASC`;
  return toPlain(
    (status
      ? db.prepare(sql).all(status)
      : db.prepare(sql).all()) as TechnicianTask[],
  );
}

export function getTaskById(id: number): TechnicianTask | undefined {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT tk.*, t.title as ticket_title, s.name as station_name
       FROM technician_tasks tk
       JOIN maintenance_tickets t ON t.id = tk.ticket_id
       JOIN stations s ON s.id = t.station_id
       WHERE tk.id = ?`,
    )
    .get(id) as TechnicianTask | undefined;
  return row ? toPlain(row) : undefined;
}

export function updateTaskStatus(
  id: number,
  status: string,
): TechnicianTask | undefined {
  const db = getDb();
  const completedAt = status === "completed" ? new Date().toISOString() : null;
  db.prepare(
    "UPDATE technician_tasks SET status = ?, completed_at = COALESCE(?, completed_at) WHERE id = ?",
  ).run(status, completedAt, id);
  const row = db
    .prepare(
      `SELECT tk.*, t.title as ticket_title, s.name as station_name
       FROM technician_tasks tk
       JOIN maintenance_tickets t ON t.id = tk.ticket_id
       JOIN stations s ON s.id = t.station_id
       WHERE tk.id = ?`,
    )
    .get(id) as TechnicianTask | undefined;
  return row ? toPlain(row) : undefined;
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

export function getDashboardStats(): DashboardStats {
  const db = getDb();
  const stations = toPlain(
    db.prepare("SELECT * FROM stations").all() as Station[],
  );

  const openAlerts = (
    db
      .prepare("SELECT COUNT(*) as count FROM alerts WHERE status = 'open'")
      .get() as { count: number }
  ).count;

  const criticalAlerts = (
    db
      .prepare(
        "SELECT COUNT(*) as count FROM alerts WHERE status = 'open' AND severity = 'critical'",
      )
      .get() as { count: number }
  ).count;

  const openTickets = (
    db
      .prepare(
        "SELECT COUNT(*) as count FROM maintenance_tickets WHERE status NOT IN ('completed', 'cancelled')",
      )
      .get() as { count: number }
  ).count;

  const pendingTasks = (
    db
      .prepare(
        "SELECT COUNT(*) as count FROM technician_tasks WHERE status = 'pending'",
      )
      .get() as { count: number }
  ).count;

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

export function savePreventiveReport(report: PreventiveMaintenanceReport): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO preventive_ai_reports (report_json, model, generated_at) VALUES (?, ?, ?)`,
  ).run(JSON.stringify(report), report.model, report.generated_at);
}

export function getLatestPreventiveReport():
  | PreventiveMaintenanceReport
  | undefined {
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
