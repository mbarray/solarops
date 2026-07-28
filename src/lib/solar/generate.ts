import type { DatabaseSync } from "node:sqlite";
import type { Station, StationSolarConfig, StationStatus } from "@/types";
import { DEFAULT_SOLAR_CONFIGS } from "./config";
import {
  calculateStationOutput,
} from "./model";
import { AGADIR_CENTER } from "@/lib/geo/agadir";
import {
  fetchRegionalWeather,
  generateClearSkyWeather,
  type HourlyWeather,
} from "./weather-fetch";

export function seedSolarConfigs(db: DatabaseSync): void {
  const count = (
    db.prepare("SELECT COUNT(*) as c FROM station_solar_config").get() as {
      c: number;
    }
  ).c;
  if (count > 0) return;

  const insert = db.prepare(`
    INSERT INTO station_solar_config (
      station_id, tilt_deg, azimuth_deg, module_efficiency, performance_ratio,
      tracking_type, soiling_loss_pct, inverter_loss_pct, degradation_pct, health_factor
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  DEFAULT_SOLAR_CONFIGS.forEach((cfg, i) => {
    insert.run(
      i + 1,
      cfg.tilt_deg,
      cfg.azimuth_deg,
      cfg.module_efficiency,
      cfg.performance_ratio,
      cfg.tracking_type,
      cfg.soiling_loss_pct,
      cfg.inverter_loss_pct,
      cfg.degradation_pct,
      cfg.health_factor,
    );
  });
}

export function getSolarConfig(
  db: DatabaseSync,
  stationId: number,
): StationSolarConfig | undefined {
  return db
    .prepare("SELECT * FROM station_solar_config WHERE station_id = ?")
    .get(stationId) as StationSolarConfig | undefined;
}

function insertWeatherBatch(
  db: DatabaseSync,
  weather: Awaited<ReturnType<typeof fetchRegionalWeather>>,
): void {
  db.prepare("DELETE FROM weather_observations WHERE region = ?").run(
    weather.region,
  );

  const insert = db.prepare(`
    INSERT INTO weather_observations (
      region, latitude, longitude, timestamp,
      ghi, dni, dhi, ambient_temp_c, humidity_pct, wind_speed_ms, cloud_cover_pct, source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const o of weather.observations) {
    insert.run(
      weather.region,
      weather.latitude,
      weather.longitude,
      o.timestamp,
      o.ghi,
      o.dni,
      o.dhi,
      o.ambientTempC,
      o.humidityPct,
      o.windSpeedMs,
      o.cloudCoverPct,
      weather.source,
    );
  }
}

function generateReadingsForStation(
  db: DatabaseSync,
  station: Station,
  config: StationSolarConfig,
  observations: HourlyWeather[],
): void {
  db.prepare("DELETE FROM readings WHERE station_id = ?").run(station.id);

  const insert = db.prepare(`
    INSERT INTO readings (station_id, timestamp, power_output_kw, irradiance, temperature)
    VALUES (?, ?, ?, ?, ?)
  `);

  const health =
    station.status === "degraded"
      ? config.health_factor || 0.78
      : 1;

  let latestOutput = { powerKw: 0, efficiency: 0 };

  for (const obs of observations) {
    const result = calculateStationOutput({
      capacityKw: station.capacity_kw,
      ghi: obs.ghi,
      dni: obs.dni,
      dhi: obs.dhi,
      ambientTempC: obs.ambientTempC,
      config,
      lat: station.latitude ?? 30.4278,
      lng: station.longitude ?? -9.5981,
      timestamp: new Date(obs.timestamp),
      operationalStatus: station.status as StationStatus,
      healthFactor: health,
    });

    insert.run(
      station.id,
      obs.timestamp,
      result.powerKw,
      result.poaIrradiance,
      result.moduleTempC,
    );

    latestOutput = {
      powerKw: result.powerKw,
      efficiency: result.performanceRatio,
    };
  }

  db.prepare(
    `UPDATE stations SET current_output_kw = ?, efficiency = ? WHERE id = ?`,
  ).run(latestOutput.powerKw, latestOutput.efficiency, station.id);
}

/** Sync generation using clear-sky model (first-run seed, no network) */
export function generateSolarDataSync(
  db: DatabaseSync,
  days = 7,
): { stations: number; readings: number; weatherSource: string } {
  seedSolarConfigs(db);

  const weather = generateClearSkyWeather(
    days,
    AGADIR_CENTER.lat,
    AGADIR_CENTER.lng,
  );
  insertWeatherBatch(db, weather);

  const stations = db
    .prepare("SELECT * FROM stations ORDER BY id")
    .all() as Station[];

  for (const station of stations) {
    const config = getSolarConfig(db, station.id);
    if (!config) continue;
    generateReadingsForStation(db, station, config, weather.observations);
  }

  const readings = (
    db.prepare("SELECT COUNT(*) as c FROM readings").get() as { c: number }
  ).c;

  return {
    stations: stations.length,
    readings,
    weatherSource: weather.source,
  };
}

/** Fetch real weather and generate station readings from solar model */
export async function generateSolarData(
  db: DatabaseSync,
  days = 7,
): Promise<{ stations: number; readings: number; weatherSource: string }> {
  seedSolarConfigs(db);

  const weather = await fetchRegionalWeather(days);
  insertWeatherBatch(db, weather);

  const stations = db
    .prepare("SELECT * FROM stations ORDER BY id")
    .all() as Station[];

  for (const station of stations) {
    const config = getSolarConfig(db, station.id);
    if (!config) continue;
    generateReadingsForStation(db, station, config, weather.observations);
  }

  const readings = (
    db.prepare("SELECT COUNT(*) as c FROM readings").get() as { c: number }
  ).c;

  return {
    stations: stations.length,
    readings,
    weatherSource: weather.source,
  };
}

/** Generate output for a single timestamp (live simulator) */
export function calculateLiveOutput(
  station: Station,
  config: StationSolarConfig,
  obs: HourlyWeather,
): { powerKw: number; irradiance: number; temperature: number } {
  const result = calculateStationOutput({
    capacityKw: station.capacity_kw,
    ghi: obs.ghi,
    dni: obs.dni,
    dhi: obs.dhi,
    ambientTempC: obs.ambientTempC,
    config,
    lat: station.latitude ?? 30.4278,
    lng: station.longitude ?? -9.5981,
    timestamp: new Date(obs.timestamp),
    operationalStatus: station.status as StationStatus,
    healthFactor:
      station.status === "degraded" ? config.health_factor || 0.78 : 1,
  });

  return {
    powerKw: result.powerKw,
    irradiance: result.poaIrradiance,
    temperature: result.moduleTempC,
  };
}
