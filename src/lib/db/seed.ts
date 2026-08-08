import type { DatabaseSync } from "node:sqlite";
import { AGADIR_STATIONS } from "@/lib/geo/agadir";
import { buildDemoAlerts } from "@/lib/demo/constants";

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

  // Demo seed: 5–8 open alerts across the fleet (deterministic for the day).
  const insertAlert = db.prepare(
    `INSERT INTO alerts (id, station_id, severity, type, title, message, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const alert of buildDemoAlerts()) {
    insertAlert.run(
      alert.id,
      alert.station_id,
      alert.severity,
      alert.type,
      alert.title,
      alert.message,
      alert.status,
      alert.created_at,
    );
  }
}
