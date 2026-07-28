/**
 * Fetches real Open-Meteo weather for Agadir and regenerates all station readings.
 * Run: npm run db:generate-solar
 */
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const DB_PATH = path.join(process.cwd(), "data", "solarops.db");
const LAT = 30.4278;
const LNG = -9.5981;
const DAYS = Number(process.env.SOLAR_DAYS ?? 7);

const CONFIGS = [
  { tilt: 30, azimuth: 180, pr: 0.82, tracking: 1, soiling: 0.03, inverter: 0.025, age: 0.04, health: 1 },
  { tilt: 28, azimuth: 178, pr: 0.81, tracking: 1, soiling: 0.04, inverter: 0.025, age: 0.06, health: 1 },
  { tilt: 25, azimuth: 182, pr: 0.78, tracking: 1.12, soiling: 0.05, inverter: 0.03, age: 0.02, health: 0.76 },
  { tilt: 32, azimuth: 180, pr: 0.8, tracking: 1, soiling: 0.035, inverter: 0.025, age: 0.08, health: 0 },
  { tilt: 27, azimuth: 185, pr: 0.83, tracking: 1, soiling: 0.025, inverter: 0.02, age: 0.03, health: 1 },
  { tilt: 30, azimuth: 180, pr: 0.84, tracking: 1.12, soiling: 0.02, inverter: 0.02, age: 0.01, health: 0 },
  { tilt: 29, azimuth: 177, pr: 0.82, tracking: 1, soiling: 0.03, inverter: 0.025, age: 0.03, health: 1 },
  { tilt: 31, azimuth: 183, pr: 0.79, tracking: 1, soiling: 0.06, inverter: 0.03, age: 0.05, health: 0.8 },
];

function fmt(d) {
  return d.toISOString().slice(0, 10);
}

async function fetchWeather() {
  const end = new Date();
  const start = new Date(end.getTime() - (DAYS - 1) * 86400000);
  const url = new URL("https://archive-api.open-meteo.com/v1/archive");
  url.searchParams.set("latitude", String(LAT));
  url.searchParams.set("longitude", String(LNG));
  url.searchParams.set("start_date", fmt(start));
  url.searchParams.set("end_date", fmt(end));
  url.searchParams.set(
    "hourly",
    "shortwave_radiation,direct_radiation,diffuse_radiation,temperature_2m,relative_humidity_2m,wind_speed_10m,cloud_cover",
  );
  url.searchParams.set("timezone", "Africa/Casablanca");

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  const data = await res.json();
  const h = data.hourly;
  return h.time.map((time, i) => ({
    timestamp: new Date(time).toISOString(),
    ghi: h.shortwave_radiation[i] ?? 0,
    dni: h.direct_radiation[i] ?? 0,
    dhi: h.diffuse_radiation[i] ?? 0,
    ambient: h.temperature_2m[i] ?? 20,
    humidity: h.relative_humidity_2m[i] ?? 50,
    wind: h.wind_speed_10m[i] ?? 0,
    cloud: h.cloud_cover[i] ?? 0,
  }));
}

function calcPower(station, cfg, obs) {
  if (station.status === "offline" || station.status === "maintenance") {
    return { power: 0, poa: 0, moduleTemp: obs.ambient };
  }

  const poa = obs.ghi * cfg.tracking * 1.05;
  const moduleTemp = obs.ambient + (poa / 800) * 25;
  const tempFactor = 1 - 0.004 * Math.max(0, moduleTemp - 25);
  let power =
    (poa / 1000) *
    station.capacity_kw *
    cfg.pr *
    tempFactor *
    (1 - cfg.soiling) *
    (1 - cfg.inverter) *
    (1 - cfg.age);

  if (station.status === "degraded") power *= cfg.health || 0.78;
  power *= 1 + (Math.random() - 0.5) * 0.03;

  return {
    power: Math.max(0, Math.round(power * 10) / 10),
    poa: Math.round(poa * 10) / 10,
    moduleTemp: Math.round(moduleTemp * 10) / 10,
  };
}

if (!fs.existsSync(DB_PATH)) {
  console.error("No database. Run npm run dev first.");
  process.exit(1);
}

console.log(`Fetching ${DAYS} days of Open-Meteo data for Agadir…`);
const observations = await fetchWeather();
console.log(`Got ${observations.length} hourly observations.`);

const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS station_solar_config (
    station_id INTEGER PRIMARY KEY,
    tilt_deg REAL, azimuth_deg REAL, module_efficiency REAL,
    performance_ratio REAL, tracking_type TEXT, soiling_loss_pct REAL,
    inverter_loss_pct REAL, degradation_pct REAL, health_factor REAL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS weather_observations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    region TEXT, latitude REAL, longitude REAL, timestamp TEXT,
    ghi REAL, dni REAL, dhi REAL, ambient_temp_c REAL, humidity_pct REAL,
    wind_speed_ms REAL, cloud_cover_pct REAL, source TEXT,
    UNIQUE(region, timestamp)
  );
`);

db.prepare("DELETE FROM weather_observations WHERE region = ?").run("souss-massa");
const insW = db.prepare(`
  INSERT OR REPLACE INTO weather_observations (
    region, latitude, longitude, timestamp, ghi, dni, dhi,
    ambient_temp_c, humidity_pct, wind_speed_ms, cloud_cover_pct, source
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
for (const o of observations) {
  insW.run("souss-massa", LAT, LNG, o.timestamp, o.ghi, o.dni, o.dhi, o.ambient, o.humidity, o.wind, o.cloud, "open-meteo");
}

const stations = db.prepare("SELECT * FROM stations ORDER BY id").all();
const insR = db.prepare(`
  INSERT INTO readings (station_id, timestamp, power_output_kw, irradiance, temperature)
  VALUES (?, ?, ?, ?, ?)
`);

let totalReadings = 0;
for (const station of stations) {
  const cfg = CONFIGS[station.id - 1];
  db.prepare("DELETE FROM readings WHERE station_id = ?").run(station.id);

  let latest = { power: 0, eff: 0 };
  for (const obs of observations) {
    const { power, poa, moduleTemp } = calcPower(station, cfg, obs);
    insR.run(station.id, obs.timestamp, power, poa, moduleTemp);
    latest = {
      power,
      eff: station.capacity_kw > 0 && poa > 50 ? (power / station.capacity_kw) * 100 : 0,
    };
    totalReadings++;
  }

  db.prepare("UPDATE stations SET current_output_kw = ?, efficiency = ? WHERE id = ?").run(
    latest.power,
    Math.round(latest.eff * 10) / 10,
    station.id,
  );
}

db.close();
console.log(`Generated ${totalReadings} readings for ${stations.length} stations (source: open-meteo).`);
