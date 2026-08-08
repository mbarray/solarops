import { getDb } from "@/lib/db/index";
import { normalizeEquipment } from "@/lib/solar/equipment";
import { ensurePlantHardware } from "@/lib/solar/plant-hardware";
import type { Station, StationEquipment, User } from "@/types";
import type { DirectoryState } from "./types";

function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Bootstrap / local-dev seed snapshot from ephemeral SQLite (not production truth). */
export function buildDirectoryFromSqlite(): DirectoryState {
  const db = getDb();
  const stations = toPlain(
    db.prepare("SELECT * FROM stations ORDER BY id ASC").all() as Station[],
  ).map((s) => {
    const id = Number(s.id);
    const equipmentRow = db
      .prepare("SELECT * FROM station_equipment WHERE station_id = ?")
      .get(id) as
      | (StationEquipment & { station_id: number })
      | undefined;
    const { station_id: _sid, ...equipmentFields } = equipmentRow ?? {
      station_id: id,
    };
    const station: Station = {
      ...s,
      id,
      equipment: normalizeEquipment(
        equipmentRow ? equipmentFields : null,
        Number(s.capacity_kw),
        Number(s.panel_count),
      ),
    };
    station.hardware = ensurePlantHardware(station);
    return station;
  });
  const users = toPlain(
    db.prepare("SELECT * FROM users ORDER BY id ASC").all() as User[],
  ).map((u) => ({ ...u, id: Number(u.id) }));

  const maxStation = stations.reduce((m, s) => Math.max(m, s.id), 0);
  const maxUser = users.reduce((m, u) => Math.max(m, u.id), 0);

  return {
    version: 1,
    stations,
    users,
    nextStationId: maxStation + 1,
    nextUserId: maxUser + 1,
  };
}

/**
 * Mirror directory into local SQLite so readings / FK tables stay consistent.
 * Never treat SQLite as the durable source of truth for stations/users on Vercel.
 */
export function syncDirectoryToSqlite(state: DirectoryState): void {
  const db = getDb();
  const stationIds = new Set(state.stations.map((s) => Number(s.id)));
  const userIds = new Set(state.users.map((u) => Number(u.id)));

  const existingStations = db
    .prepare("SELECT id FROM stations")
    .all() as Array<{ id: number }>;
  for (const row of existingStations) {
    if (stationIds.has(Number(row.id))) continue;
    db.prepare("DELETE FROM readings WHERE station_id = ?").run(row.id);
    db.prepare("DELETE FROM alerts WHERE station_id = ?").run(row.id);
    db.prepare(
      "DELETE FROM technician_tasks WHERE ticket_id IN (SELECT id FROM maintenance_tickets WHERE station_id = ?)",
    ).run(row.id);
    db.prepare("DELETE FROM maintenance_tickets WHERE station_id = ?").run(
      row.id,
    );
    db.prepare("DELETE FROM station_solar_config WHERE station_id = ?").run(
      row.id,
    );
    db.prepare("DELETE FROM station_equipment WHERE station_id = ?").run(
      row.id,
    );
    db.prepare("DELETE FROM stations WHERE id = ?").run(row.id);
  }

  const upsertStation = db.prepare(`
    INSERT INTO stations (
      id, name, location, capacity_kw, status, current_output_kw, efficiency,
      panel_count, commissioned_at, last_maintenance_at, latitude, longitude, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      location = excluded.location,
      capacity_kw = excluded.capacity_kw,
      status = excluded.status,
      current_output_kw = excluded.current_output_kw,
      efficiency = excluded.efficiency,
      panel_count = excluded.panel_count,
      commissioned_at = excluded.commissioned_at,
      last_maintenance_at = excluded.last_maintenance_at,
      latitude = excluded.latitude,
      longitude = excluded.longitude
  `);

  for (const s of state.stations) {
    upsertStation.run(
      s.id,
      s.name,
      s.location,
      s.capacity_kw,
      s.status,
      s.current_output_kw,
      s.efficiency,
      s.panel_count,
      s.commissioned_at,
      s.last_maintenance_at,
      s.latitude,
      s.longitude,
      s.created_at,
    );
    db.prepare(
      `INSERT OR IGNORE INTO station_solar_config (
        station_id, tilt_deg, azimuth_deg, module_efficiency, performance_ratio,
        tracking_type, soiling_loss_pct, inverter_loss_pct, degradation_pct, health_factor
      ) VALUES (?, 30, 180, 0.21, 0.82, 'fixed', 3, 2.5, 3, 0.85)`,
    ).run(s.id);

    const equipment = normalizeEquipment(
      s.equipment,
      s.capacity_kw,
      s.panel_count,
    );
    db.prepare(
      `INSERT INTO station_equipment (
        station_id, panel_wp, panels_per_string, string_count,
        inverter_count, mppt_per_inverter, inverter_rated_kw
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(station_id) DO UPDATE SET
        panel_wp = excluded.panel_wp,
        panels_per_string = excluded.panels_per_string,
        string_count = excluded.string_count,
        inverter_count = excluded.inverter_count,
        mppt_per_inverter = excluded.mppt_per_inverter,
        inverter_rated_kw = excluded.inverter_rated_kw`,
    ).run(
      s.id,
      equipment.panel_wp,
      equipment.panels_per_string,
      equipment.string_count,
      equipment.inverter_count,
      equipment.mppt_per_inverter,
      equipment.inverter_rated_kw,
    );
  }

  const existingUsers = db
    .prepare("SELECT id FROM users")
    .all() as Array<{ id: number }>;
  for (const row of existingUsers) {
    if (!userIds.has(Number(row.id))) {
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(row.id);
      db.prepare("DELETE FROM users WHERE id = ?").run(row.id);
    }
  }

  const upsertUser = db.prepare(`
    INSERT INTO users (id, email, password_hash, name, role, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      email = excluded.email,
      password_hash = excluded.password_hash,
      name = excluded.name,
      role = excluded.role
  `);
  for (const u of state.users) {
    upsertUser.run(
      u.id,
      u.email,
      u.password_hash,
      u.name,
      u.role,
      u.created_at,
    );
  }
}
