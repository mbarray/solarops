/**
 * Migrates existing station data to Agadir, Morocco coordinates.
 * Run: npm run db:migrate-agadir
 */
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const DB_PATH = path.join(process.cwd(), "data", "solarops.db");

const STATIONS = [
  ["Agadir Bay Solar", "Agadir, Morocco", 3200, "online", 2950, 92.2, 8000, "2021-06-15", "2026-05-10", 30.4278, -9.5981],
  ["Inezgane Array", "Inezgane, Agadir", 2400, "degraded", 1720, 71.7, 6000, "2020-09-22", "2026-02-18", 30.3558, -9.5369],
  ["Souss-Massa Park", "Biougra, Souss-Massa", 4500, "degraded", 3420, 76.0, 11200, "2022-03-10", "2026-01-25", 30.2144, -9.3708],
  ["Taroudant Valley", "Taroudant, Morocco", 2800, "maintenance", 0, 0, 7000, "2019-11-05", "2026-07-20", 30.4703, -8.877],
  ["Tiznit Coast Farm", "Tiznit, Morocco", 1900, "online", 1740, 91.6, 4800, "2021-11-30", "2026-04-12", 29.6974, -9.7316],
  ["Aourir Greenfield", "Aourir, Agadir", 3600, "offline", 0, 0, 9000, "2023-04-18", "2026-01-25", 30.4925, -9.6363],
  ["Dcheira Industrial", "Dcheira, Agadir", 2200, "online", 2010, 91.4, 5500, "2022-07-14", "2026-03-08", 30.385, -9.512],
  ["Temsia Grid Station", "Temsia, Agadir", 1600, "degraded", 1280, 80.0, 4000, "2020-12-01", "2025-11-20", 30.365, -9.415],
];

if (!fs.existsSync(DB_PATH)) {
  console.error("No database found. Start the app first to create data/solarops.db");
  process.exit(1);
}

const db = new DatabaseSync(DB_PATH);
const count = (db.prepare("SELECT COUNT(*) as c FROM stations").get()).c;

if (count !== STATIONS.length) {
  console.log(`Found ${count} stations (expected ${STATIONS.length}). Run npm run db:reset for a clean Agadir fleet.`);
  process.exit(1);
}

const update = db.prepare(`
  UPDATE stations SET
    name = ?, location = ?, capacity_kw = ?, status = ?,
    current_output_kw = ?, efficiency = ?, panel_count = ?,
    commissioned_at = ?, last_maintenance_at = ?,
    latitude = ?, longitude = ?
  WHERE id = ?
`);

STATIONS.forEach((s, i) => update.run(...s, i + 1));
db.close();
console.log("Migrated 8 stations to Agadir, Morocco coordinates.");
