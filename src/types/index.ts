import type { PlantHardware } from "@/types/plant-hardware";

export type StationStatus = "online" | "degraded" | "offline" | "maintenance";
export type AlertSeverity = "critical" | "warning" | "info";
export type AlertStatus = "open" | "acknowledged" | "resolved";
export type TicketPriority = "low" | "medium" | "high" | "critical";
export type TicketStatus =
  | "open"
  | "scheduled"
  | "in_progress"
  | "completed"
  | "cancelled";
export type TicketType = "preventive" | "corrective" | "inspection";
export type TaskStatus = "pending" | "in_progress" | "completed";
export type Role = "admin" | "operator" | "technician";

export interface User {
  id: number;
  email: string;
  password_hash: string;
  name: string;
  role: Role;
  created_at: string;
}

export interface UserPublic {
  id: number;
  email: string;
  name: string;
  role: Role;
  created_at: string;
}

/** Electrical topology for a PV plant (durable with the station directory). */
export interface StationEquipment {
  /** Module peak power (W). */
  panel_wp: number;
  /** Modules in series per string. */
  panels_per_string: number;
  /** DC strings in the plant. */
  string_count: number;
  /** Number of inverters. */
  inverter_count: number;
  /** MPPT trackers per inverter. */
  mppt_per_inverter: number;
  /** Rated AC power per inverter (kW). */
  inverter_rated_kw: number;
}

export interface Station {
  id: number;
  name: string;
  location: string;
  capacity_kw: number;
  status: StationStatus;
  current_output_kw: number;
  efficiency: number;
  panel_count: number;
  commissioned_at: string | null;
  last_maintenance_at: string | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
  /** Panels / strings / inverters / MPPT layout counts. */
  equipment?: StationEquipment | null;
  /** Full Plant→Inverter→MPPT→String digital twin. */
  hardware?: PlantHardware | null;
}

export interface Reading {
  id: number;
  station_id: number;
  timestamp: string;
  power_output_kw: number;
  irradiance: number;
  temperature: number;
}

export interface Alert {
  id: number;
  station_id: number;
  station_name?: string;
  severity: AlertSeverity;
  type: string;
  title: string;
  message: string | null;
  status: AlertStatus;
  created_at: string;
  resolved_at: string | null;
  /** Linked corrective maintenance ticket (set when work is assigned). */
  ticket_id?: number | null;
}

export interface MaintenanceTicket {
  id: number;
  station_id: number;
  station_name?: string;
  title: string;
  description: string | null;
  priority: TicketPriority;
  status: TicketStatus;
  type: TicketType;
  assigned_to: string | null;
  scheduled_date: string | null;
  /** When the ticket was assigned to a technician (ISO). */
  assigned_at?: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface TechnicianTask {
  id: number;
  ticket_id: number;
  ticket_title?: string;
  station_name?: string;
  technician_name: string;
  title: string;
  status: TaskStatus;
  due_date: string | null;
  completed_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface DashboardStats {
  totalStations: number;
  onlineStations: number;
  totalCapacityKw: number;
  currentOutputKw: number;
  openAlerts: number;
  criticalAlerts: number;
  openTickets: number;
  pendingTasks: number;
  avgEfficiency: number;
}

export interface TelemetryPayload {
  station_id: number;
  power_output_kw: number;
  irradiance?: number;
  temperature?: number;
  inverter_id?: string;
  timestamp?: string;
  /** When set by the live ops engine, used instead of sticky SQLite status. */
  status?: StationStatus;
}

export interface TelemetryEvent {
  type: "telemetry";
  station_id: number;
  station_name: string;
  power_output_kw: number;
  irradiance: number;
  temperature: number;
  efficiency: number;
  capacity_kw: number;
  status: StationStatus;
  inverter_id: string | null;
  timestamp: string;
  fleet_output_kw: number;
}

export interface FleetTelemetrySnapshot {
  fleet_output_kw: number;
  stations: Array<{
    id: number;
    name: string;
    current_output_kw: number;
    efficiency: number;
    status: StationStatus;
  }>;
  updated_at: string;
}

export interface StationSolarConfig {
  station_id: number;
  tilt_deg: number;
  azimuth_deg: number;
  module_efficiency: number;
  performance_ratio: number;
  tracking_type: "fixed" | "single_axis";
  soiling_loss_pct: number;
  inverter_loss_pct: number;
  degradation_pct: number;
  health_factor: number;
}

export interface WeatherObservation {
  id: number;
  region: string;
  latitude: number;
  longitude: number;
  timestamp: string;
  ghi: number;
  dni: number;
  dhi: number;
  ambient_temp_c: number;
  humidity_pct: number;
  wind_speed_ms: number;
  cloud_cover_pct: number;
  source: string;
}
