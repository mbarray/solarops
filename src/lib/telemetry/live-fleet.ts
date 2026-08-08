import { AGADIR_CENTER } from "@/lib/geo/agadir";
import { ensureDirectoryLoaded } from "@/lib/db/directory-store";
import { getAllStations, getStationSolarConfig } from "@/lib/db/queries";
import { clearSkyGhi } from "@/lib/solar/model";
import { resolveDynamicStationOps } from "@/lib/solar/station-ops";
import { ingestTelemetryBatch } from "@/lib/telemetry/ingest";
import type {
  Station,
  StationSolarConfig,
  StationStatus,
  TelemetryEvent,
  TelemetryPayload,
} from "@/types";

export interface LiveWeather {
  ghi: number;
  dni: number;
  dhi: number;
  ambient: number;
  cloudCoverPct: number;
  source: "open-meteo" | "clear-sky";
}

const DEFAULT_CONFIG: Omit<StationSolarConfig, "station_id"> = {
  tilt_deg: 30,
  azimuth_deg: 180,
  module_efficiency: 0.21,
  performance_ratio: 0.82,
  tracking_type: "fixed",
  soiling_loss_pct: 3,
  inverter_loss_pct: 2.5,
  degradation_pct: 3,
  health_factor: 0.78,
};

/** Current irradiance/weather for Agadir basin — Open-Meteo forecast API. */
export async function fetchLiveWeather(
  lat = AGADIR_CENTER.lat,
  lng = AGADIR_CENTER.lng,
): Promise<LiveWeather> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lng));
  url.searchParams.set(
    "current",
    [
      "shortwave_radiation",
      "direct_radiation",
      "diffuse_radiation",
      "temperature_2m",
      "cloud_cover",
    ].join(","),
  );
  url.searchParams.set("timezone", "Africa/Casablanca");

  try {
    const res = await fetch(url.toString(), {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const data = (await res.json()) as {
      current?: {
        shortwave_radiation?: number;
        direct_radiation?: number;
        diffuse_radiation?: number;
        temperature_2m?: number;
        cloud_cover?: number;
      };
    };
    const c = data.current ?? {};
    const ghi = Math.max(0, c.shortwave_radiation ?? 0);
    return {
      ghi,
      dni: Math.max(0, c.direct_radiation ?? ghi * 0.72),
      dhi: Math.max(0, c.diffuse_radiation ?? ghi * 0.28),
      ambient: c.temperature_2m ?? 22,
      cloudCoverPct: c.cloud_cover ?? 0,
      source: "open-meteo",
    };
  } catch {
    const now = new Date();
    const ghi = clearSkyGhi(lat, lng, now);
    return {
      ghi,
      dni: ghi * 0.72,
      dhi: ghi * 0.28,
      ambient: 22,
      cloudCoverPct: 15,
      source: "clear-sky",
    };
  }
}

function calcOutput(
  station: Station,
  status: StationStatus,
  powerMultiplier: number,
  config: Omit<StationSolarConfig, "station_id"> | StationSolarConfig,
  weather: LiveWeather,
): { power: number; poa: number; temp: number } {
  if (status === "offline" || status === "maintenance") {
    return { power: 0, poa: Math.round(weather.ghi), temp: weather.ambient };
  }

  const tracking = config.tracking_type === "single_axis" ? 1.12 : 1;
  const cloudFactor = Math.max(0.15, 1 - weather.cloudCoverPct / 130);
  const poa = weather.ghi * tracking * 1.05 * cloudFactor;
  const moduleTemp = weather.ambient + (poa / 800) * 25;
  const tempF = 1 - 0.004 * Math.max(0, moduleTemp - 25);
  let power =
    (poa / 1000) *
    station.capacity_kw *
    config.performance_ratio *
    tempF *
    (1 - config.soiling_loss_pct / 100) *
    (1 - config.inverter_loss_pct / 100) *
    (1 - config.degradation_pct / 100) *
    powerMultiplier;

  if (status === "degraded") {
    power *= config.health_factor || 0.78;
  }

  // Tiny sensor noise so the stream looks alive (±1 %).
  power *= 1 + (Math.random() - 0.5) * 0.02;

  return {
    power: Math.max(0, Math.round(power * 10) / 10),
    poa: Math.round(poa),
    temp: Math.round(moduleTemp * 10) / 10,
  };
}

function buildPayloads(
  stations: Station[],
  weather: LiveWeather,
  now: Date,
): TelemetryPayload[] {
  const iso = now.toISOString();
  const payloads: TelemetryPayload[] = [];

  for (const station of stations) {
    const ops = resolveDynamicStationOps(station, now, weather.cloudCoverPct);
    const config = getStationSolarConfig(station.id) ?? {
      station_id: station.id,
      ...DEFAULT_CONFIG,
    };
    const { power, poa, temp } = calcOutput(
      station,
      ops.status,
      ops.powerMultiplier,
      config,
      weather,
    );
    payloads.push({
      station_id: station.id,
      power_output_kw: power,
      irradiance: poa,
      temperature: temp,
      inverter_id: `INV-${String(station.id).padStart(2, "0")}A`,
      timestamp: iso,
      status: ops.status,
    });
  }

  return payloads;
}

let cache:
  | { at: number; events: TelemetryEvent[]; weather: LiveWeather }
  | null = null;

const CACHE_MS = 2000;

/** Produce + persist a live fleet telemetry tick (deduped ~2s per isolate). */
export async function runLiveTelemetryTick(): Promise<{
  events: TelemetryEvent[];
  weather: LiveWeather;
}> {
  if (cache && Date.now() - cache.at < CACHE_MS) {
    return { events: cache.events, weather: cache.weather };
  }

  await ensureDirectoryLoaded();
  const now = new Date();
  const weather = await fetchLiveWeather();
  const stations = getAllStations();
  const payloads = buildPayloads(stations, weather, now);
  const events = ingestTelemetryBatch(payloads);

  cache = { at: Date.now(), events, weather };
  return { events, weather };
}
