/**
 * Physics-based inverter simulator using weather + solar config from SQLite.
 */
import { DatabaseSync } from "node:sqlite";
import mqtt from "mqtt";
import fs from "node:fs";
import path from "node:path";

const MQTT_URL = process.env.MQTT_URL ?? "mqtt://test.mosquitto.org:1883";
const INTERVAL_MS = Number(process.env.SIM_INTERVAL_MS ?? 5000);
const DB_PATH = path.join(process.cwd(), "data", "solarops.db");

const DEG = Math.PI / 180;

function dayOfYear(date) {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date.getTime() - start.getTime()) / 86400000);
}

function solarDeclination(doy) {
  return 23.45 * Math.sin(DEG * ((360 / 365) * (doy - 81)));
}

function hourAngle(date, lng) {
  const utc =
    date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  return (utc + lng / 15 - 12) * 15;
}

function solarZenith(lat, lng, date) {
  const dec = solarDeclination(dayOfYear(date)) * DEG;
  const ha = hourAngle(date, lng) * DEG;
  const latR = lat * DEG;
  const cosZ =
    Math.sin(latR) * Math.sin(dec) + Math.cos(latR) * Math.cos(dec) * Math.cos(ha);
  return Math.acos(Math.max(-1, Math.min(1, cosZ))) / DEG;
}

function clearSkyGhi(lat, lng, date) {
  const zenith = solarZenith(lat, lng, date);
  if (zenith >= 90) return 0;
  const el = 90 - zenith;
  return Math.max(
    0,
    1090 * Math.sin(el * DEG) * Math.exp(-0.057 / Math.sin(Math.max(0.05, el * DEG))),
  );
}

function liveWeather(lat, lng, db) {
  const now = new Date();
  const ghi = clearSkyGhi(lat, lng, now);

  let ambient = 22;
  if (db) {
    const row = db
      .prepare(
        `SELECT ambient_temp_c, humidity_pct FROM weather_observations
         ORDER BY timestamp DESC LIMIT 1`,
      )
      .get();
    if (row?.ambient_temp_c != null) ambient = row.ambient_temp_c;
  }

  return {
    ghi,
    dni: ghi * 0.72,
    dhi: ghi * 0.28,
    ambient,
  };
}

function calcOutput(station, cfg, weather) {
  if (station.status === "offline" || station.status === "maintenance") {
    return { power: 0, poa: 0, temp: weather.ambient };
  }

  const tracking = cfg.tracking_type === "single_axis" ? 1.12 : 1;
  const poa = weather.ghi * tracking * 1.05;
  const moduleTemp = weather.ambient + (poa / 800) * 25;
  const tempF = 1 - 0.004 * Math.max(0, moduleTemp - 25);
  let power =
    (poa / 1000) *
    station.capacity_kw *
    cfg.performance_ratio *
    tempF *
    (1 - cfg.soiling_loss_pct / 100) *
    (1 - cfg.inverter_loss_pct / 100) *
    (1 - cfg.degradation_pct / 100);

  if (station.status === "degraded") {
    power *= cfg.health_factor || 0.78;
  }
  power *= 1 + (Math.random() - 0.5) * 0.02;

  return {
    power: Math.max(0, Math.round(power * 10) / 10),
    poa: Math.round(poa),
    temp: Math.round(moduleTemp * 10) / 10,
  };
}

function loadFleet() {
  if (!fs.existsSync(DB_PATH)) return [];
  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  const stations = db.prepare("SELECT * FROM stations").all();
  const configs = db
    .prepare("SELECT * FROM station_solar_config")
    .all()
    .reduce((m, c) => {
      m[c.station_id] = c;
      return m;
    }, {});
  db.close();

  return stations
    .filter((s) => s.status === "online" || s.status === "degraded")
    .map((s) => ({
      station: s,
      config: configs[s.id] ?? {
        performance_ratio: 0.82,
        soiling_loss_pct: 3,
        inverter_loss_pct: 2.5,
        degradation_pct: 3,
        health_factor: 0.78,
        tracking_type: "fixed",
      },
    }));
}

const client = mqtt.connect(MQTT_URL, {
  clientId: `solarops-sim-${Math.random().toString(16).slice(2, 8)}`,
  reconnectPeriod: 5000,
});

client.on("connect", () => {
  console.log(`[simulator] Connected to ${MQTT_URL}`);
  console.log(`[simulator] Weather-driven output every ${INTERVAL_MS}ms`);

  setInterval(() => {
    const fleet = loadFleet();
    const db = fs.existsSync(DB_PATH)
      ? new DatabaseSync(DB_PATH, { readOnly: true })
      : null;

    for (const { station, config } of fleet) {
      const lat = station.latitude ?? 30.4278;
      const lng = station.longitude ?? -9.5981;
      const weather = liveWeather(lat, lng, db);
      const { power, poa, temp } = calcOutput(station, config, weather);

      const payload = {
        station_id: station.id,
        power_output_kw: power,
        irradiance: poa,
        temperature: temp,
        inverter_id: `INV-${String(station.id).padStart(2, "0")}A`,
        timestamp: new Date().toISOString(),
      };

      const topic = `solarops/stations/${station.id}/telemetry`;
      client.publish(topic, JSON.stringify(payload));
      console.log(`[simulator] ${topic} → ${payload.power_output_kw} kW (${poa} W/m²)`);
    }

    db?.close();
  }, INTERVAL_MS);
});

client.on("error", (err) => console.error("[simulator] MQTT error:", err.message));
