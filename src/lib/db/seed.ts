import type { DatabaseSync } from "node:sqlite";
import { AGADIR_STATIONS } from "@/lib/geo/agadir";

export function seedDatabase(db: DatabaseSync): void {
  const insertStation = db.prepare(`
    INSERT INTO stations (name, location, capacity_kw, status, current_output_kw, efficiency, panel_count, commissioned_at, last_maintenance_at, latitude, longitude)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const s of AGADIR_STATIONS) {
    insertStation.run(
      s.name,
      s.location,
      s.capacity_kw,
      s.status,
      0,
      0,
      s.panel_count,
      s.commissioned_at,
      s.last_maintenance_at,
      s.latitude,
      s.longitude,
    );
  }

  const insertAlert = db.prepare(`
    INSERT INTO alerts (station_id, severity, type, title, message, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const alerts = [
    [2, "warning", "low_output", "Output below expected threshold", "Output 24% below forecast during peak irradiance hours.", "open", new Date(Date.now() - 3600000).toISOString()],
    [6, "critical", "communication", "Station communication lost", "No telemetry from Aourir site for 45 minutes. Last state: inverter shutdown.", "open", new Date(Date.now() - 2700000).toISOString()],
    [8, "warning", "inverter_fault", "Inverter #3 efficiency drop", "String inverter reporting 12% efficiency loss on sector B.", "acknowledged", new Date(Date.now() - 7200000).toISOString()],
    [1, "info", "maintenance_due", "Preventive maintenance due", "Quarterly panel cleaning scheduled within 7 days.", "open", new Date(Date.now() - 86400000).toISOString()],
    [4, "info", "maintenance_active", "Scheduled maintenance in progress", "Transformer replacement at Taroudant — estimated completion 18:00.", "acknowledged", new Date(Date.now() - 14400000).toISOString()],
    [3, "warning", "panel_damage", "Possible hot spot detected", "Thermal imaging flagged anomaly on row 14, panel 7.", "open", new Date(Date.now() - 1800000).toISOString()],
    [7, "info", "weather", "Chergui wind advisory", "Reduced irradiance expected for next 6 hours across Agadir basin.", "resolved", new Date(Date.now() - 172800000).toISOString()],
  ] as const;

  for (const a of alerts) {
    insertAlert.run(...a);
  }

  const insertTicket = db.prepare(`
    INSERT INTO maintenance_tickets (station_id, title, description, priority, status, type, assigned_to, scheduled_date, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tickets = [
    [6, "Restore communication & reboot inverters", "Investigate network gateway failure and restart all string inverters.", "critical", "in_progress", "corrective", "Mehdi Alaoui", new Date(Date.now() + 86400000).toISOString(), new Date(Date.now() - 3600000).toISOString()],
    [4, "Transformer replacement", "Replace aging step-up transformer unit T-2.", "high", "in_progress", "corrective", "Salma Idrissi", new Date().toISOString(), new Date(Date.now() - 86400000).toISOString()],
    [2, "Inverter efficiency diagnostic", "Run full diagnostic on underperforming inverters in sector A.", "high", "scheduled", "corrective", "Karim Tazi", new Date(Date.now() + 172800000).toISOString(), new Date(Date.now() - 43200000).toISOString()],
    [1, "Quarterly panel cleaning", "Remove dust accumulation and inspect mounting hardware.", "medium", "scheduled", "preventive", "Hanane El Ouazzani", new Date(Date.now() + 604800000).toISOString(), new Date(Date.now() - 259200000).toISOString()],
    [3, "Thermal scan — row 14", "Follow up on hot spot alert with handheld thermal camera.", "high", "open", "inspection", null, new Date(Date.now() + 86400000).toISOString(), new Date(Date.now() - 1800000).toISOString()],
    [8, "Replace inverter #3 fan module", "Cooling fan failure causing efficiency degradation.", "medium", "scheduled", "corrective", "Karim Tazi", new Date(Date.now() + 259200000).toISOString(), new Date(Date.now() - 7200000).toISOString()],
    [7, "Annual safety inspection", "OSHA compliance inspection for all electrical enclosures.", "low", "open", "inspection", null, new Date(Date.now() + 1209600000).toISOString(), new Date(Date.now() - 604800000).toISOString()],
  ] as const;

  for (const t of tickets) {
    insertTicket.run(...t);
  }

  const insertTask = db.prepare(`
    INSERT INTO technician_tasks (ticket_id, technician_name, title, status, due_date, notes)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const tasks = [
    [1, "Mehdi Alaoui", "Inspect network gateway at combiner box CB-1", "in_progress", new Date(Date.now() + 3600000).toISOString(), "Bring spare Ethernet switch"],
    [1, "Mehdi Alaoui", "Reboot string inverters INV-01 through INV-12", "pending", new Date(Date.now() + 7200000).toISOString(), null],
    [2, "Salma Idrissi", "Complete transformer T-2 installation", "in_progress", new Date(Date.now() + 14400000).toISOString(), "Crane scheduled until 17:00"],
    [2, "Salma Idrissi", "Run post-installation load test", "pending", new Date(Date.now() + 18000000).toISOString(), null],
    [3, "Karim Tazi", "Download inverter logs from sector A", "pending", new Date(Date.now() + 86400000).toISOString(), null],
    [4, "Hanane El Ouazzani", "Procure cleaning equipment and PPE", "pending", new Date(Date.now() + 432000000).toISOString(), null],
    [6, "Karim Tazi", "Order replacement fan module for INV-3", "completed", new Date(Date.now() - 3600000).toISOString(), "Part #FM-2200 ordered, ETA 2 days"],
    [6, "Karim Tazi", "Install fan module on inverter #3", "pending", new Date(Date.now() + 345600000).toISOString(), "Wait for part delivery"],
  ] as const;

  for (const t of tasks) {
    insertTask.run(...t);
  }
}
