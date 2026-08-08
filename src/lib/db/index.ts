import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { seedDatabase } from "./seed";
import { seedUsers } from "@/lib/auth/users";
import { seedSolarConfigs, generateSolarDataSync } from "@/lib/solar/generate";

// Vercel serverless FS is read-only except /tmp — keep the demo DB there.
const DATA_DIR = process.env.VERCEL
  ? path.join("/tmp", "solarops-data")
  : path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "solarops.db");

let db: DatabaseSync | null = null;
let initialized = false;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS stations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  location TEXT NOT NULL,
  capacity_kw REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'online',
  current_output_kw REAL DEFAULT 0,
  efficiency REAL DEFAULT 0,
  panel_count INTEGER DEFAULT 0,
  commissioned_at TEXT,
  last_maintenance_at TEXT,
  latitude REAL,
  longitude REAL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  station_id INTEGER NOT NULL,
  timestamp TEXT NOT NULL,
  power_output_kw REAL,
  irradiance REAL,
  temperature REAL,
  FOREIGN KEY (station_id) REFERENCES stations(id)
);

CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  station_id INTEGER NOT NULL,
  severity TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT,
  status TEXT DEFAULT 'open',
  created_at TEXT DEFAULT (datetime('now')),
  resolved_at TEXT,
  FOREIGN KEY (station_id) REFERENCES stations(id)
);

CREATE TABLE IF NOT EXISTS maintenance_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  station_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  priority TEXT DEFAULT 'medium',
  status TEXT DEFAULT 'open',
  type TEXT DEFAULT 'corrective',
  assigned_to TEXT,
  scheduled_date TEXT,
  completed_at TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (station_id) REFERENCES stations(id)
);

CREATE TABLE IF NOT EXISTS technician_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL,
  technician_name TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT DEFAULT 'pending',
  due_date TEXT,
  completed_at TEXT,
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (ticket_id) REFERENCES maintenance_tickets(id)
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'operator', 'technician')),
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS station_solar_config (
  station_id INTEGER PRIMARY KEY,
  tilt_deg REAL NOT NULL DEFAULT 30,
  azimuth_deg REAL NOT NULL DEFAULT 180,
  module_efficiency REAL NOT NULL DEFAULT 0.21,
  performance_ratio REAL NOT NULL DEFAULT 0.82,
  tracking_type TEXT NOT NULL DEFAULT 'fixed',
  soiling_loss_pct REAL NOT NULL DEFAULT 3,
  inverter_loss_pct REAL NOT NULL DEFAULT 2.5,
  degradation_pct REAL NOT NULL DEFAULT 3,
  health_factor REAL NOT NULL DEFAULT 1,
  FOREIGN KEY (station_id) REFERENCES stations(id)
);

CREATE TABLE IF NOT EXISTS station_equipment (
  station_id INTEGER PRIMARY KEY,
  panel_wp REAL NOT NULL DEFAULT 400,
  panels_per_string INTEGER NOT NULL DEFAULT 20,
  string_count INTEGER NOT NULL DEFAULT 1,
  inverter_count INTEGER NOT NULL DEFAULT 1,
  mppt_per_inverter INTEGER NOT NULL DEFAULT 2,
  inverter_rated_kw REAL NOT NULL DEFAULT 50,
  FOREIGN KEY (station_id) REFERENCES stations(id)
);

CREATE TABLE IF NOT EXISTS weather_observations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  region TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  timestamp TEXT NOT NULL,
  ghi REAL NOT NULL DEFAULT 0,
  dni REAL NOT NULL DEFAULT 0,
  dhi REAL NOT NULL DEFAULT 0,
  ambient_temp_c REAL,
  humidity_pct REAL,
  wind_speed_ms REAL,
  cloud_cover_pct REAL,
  source TEXT NOT NULL DEFAULT 'open-meteo',
  UNIQUE(region, timestamp)
);

CREATE TABLE IF NOT EXISTS preventive_ai_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  report_json TEXT NOT NULL,
  model TEXT NOT NULL,
  generated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

function ensureInitialized(database: DatabaseSync): void {
  if (initialized) return;

  database.exec("PRAGMA busy_timeout = 5000;");
  database.exec(
    process.env.VERCEL
      ? "PRAGMA journal_mode = DELETE;"
      : "PRAGMA journal_mode = WAL;",
  );
  database.exec("PRAGMA foreign_keys = ON;");
  database.exec(SCHEMA);

  try {
    database.exec(
      "ALTER TABLE station_solar_config ADD COLUMN health_factor REAL NOT NULL DEFAULT 1",
    );
  } catch {
    // column already exists
  }

  database.exec(`
    CREATE TABLE IF NOT EXISTS station_equipment (
      station_id INTEGER PRIMARY KEY,
      panel_wp REAL NOT NULL DEFAULT 400,
      panels_per_string INTEGER NOT NULL DEFAULT 20,
      string_count INTEGER NOT NULL DEFAULT 1,
      inverter_count INTEGER NOT NULL DEFAULT 1,
      mppt_per_inverter INTEGER NOT NULL DEFAULT 2,
      inverter_rated_kw REAL NOT NULL DEFAULT 50,
      FOREIGN KEY (station_id) REFERENCES stations(id)
    );
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS preventive_ai_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_json TEXT NOT NULL,
      model TEXT NOT NULL,
      generated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const count = (
    database.prepare("SELECT COUNT(*) as count FROM stations").get() as {
      count: number;
    }
  ).count;

  if (count === 0) {
    seedDatabase(database);
    seedSolarConfigs(database);
    // Full 7-day generation is too slow for Vercel cold starts.
    generateSolarDataSync(database, process.env.VERCEL ? 1 : 7);
  } else {
    seedSolarConfigs(database);
  }

  seedUsers();

  // One-time: demo starts with no technician assignments.
  const cleared = database
    .prepare("SELECT value FROM app_meta WHERE key = ?")
    .get("unassigned_init_v1") as { value: string } | undefined;
  if (!cleared) {
    database.exec("DELETE FROM technician_tasks");
    database.exec(`
      UPDATE maintenance_tickets
      SET assigned_to = NULL,
          status = CASE
            WHEN status IN ('scheduled', 'in_progress') THEN 'open'
            ELSE status
          END,
          scheduled_date = NULL
      WHERE status != 'completed' AND status != 'cancelled'
    `);
    database
      .prepare("INSERT INTO app_meta (key, value) VALUES (?, ?)")
      .run("unassigned_init_v1", "1");
  }

  initialized = true;
}

export function getDb(): DatabaseSync {
  if (db) return db;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  db = new DatabaseSync(DB_PATH);
  ensureInitialized(db);

  return db;
}

export function resetDb(): void {
  initialized = false;
  if (db) {
    db.close();
    db = null;
  }
  if (fs.existsSync(DB_PATH)) {
    fs.unlinkSync(DB_PATH);
  }
}
