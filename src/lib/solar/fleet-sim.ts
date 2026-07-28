import type { Station, StationStatus } from "@/types";
import { expectedDailyShape, getSunPhase } from "@/lib/solar/daytime";
import { clearSkyGhi, solarElevationDeg } from "@/lib/solar/model";
import { deriveOperationalStatus } from "@/lib/solar/live-metrics";
import { moroccoLocalHour } from "@/lib/solar/morocco-time";
import type { SunPhase } from "@/lib/solar/daytime";

const DEFAULT_PR = 0.82;
const ONLINE_PR = 0.94;
const DEGRADED_HEALTH = 0.78;

export interface SimulatedStation extends Station {
  irradiance: number;
}

export interface StationSolarMetrics {
  current_output_kw: number;
  efficiency: number;
  status: StationStatus;
  irradiance: number;
  ghi: number;
  dni: number;
  dhi: number;
  elevationDeg: number;
  phase: SunPhase;
  isDaytime: boolean;
  cloudCoverPct: number;
}

export function irradianceFromPoa(poa: number): { ghi: number; dni: number; dhi: number } {
  const ghi = Math.round(poa / 1.05);
  const dni = Math.round(ghi * 0.72);
  const dhi = Math.max(0, ghi - dni);
  return { ghi, dni, dhi };
}

function clampCloud(value: number): number {
  return Math.max(0.5, Math.min(1, value));
}

/** Drifting cloud factor per station — slow changes with occasional dips */
export function nextCloudFactor(
  stationId: number,
  previous: number | undefined,
  hour: number,
): number {
  const seed = stationId * 9973 + Math.floor(hour * 4);
  const jitter = (((seed * 9301 + 49297) % 233280) / 233280 - 0.5) * 0.06;
  const base = previous ?? clampCloud(0.78 + (stationId % 7) * 0.025);
  const dip =
    Math.sin(hour * 2.1 + stationId) > 0.92
      ? -0.12 - (stationId % 3) * 0.04
      : 0;
  return clampCloud(base + jitter + dip * 0.15);
}

export function simulateStationOutput(
  station: Station,
  baseStatus: StationStatus,
  now: Date,
  cloudFactor: number,
  options?: { performanceRatio?: number; healthFactor?: number },
): StationSolarMetrics {
  const degradedHealth = options?.healthFactor ?? DEGRADED_HEALTH;
  const pr =
    options?.performanceRatio ??
    (baseStatus === "online"
      ? ONLINE_PR
      : baseStatus === "degraded"
        ? DEFAULT_PR
        : DEFAULT_PR);

  const lat = station.latitude ?? 30.4278;
  const lng = station.longitude ?? -9.5981;
  const elevationDeg = Math.round(solarElevationDeg(lat, lng, now) * 10) / 10;
  const localHour = moroccoLocalHour(now);
  const phase = getSunPhase(elevationDeg, localHour);
  const cloudCoverPct = Math.round((1 - cloudFactor) * 100);

  if (baseStatus === "offline" || baseStatus === "maintenance") {
    return {
      current_output_kw: 0,
      efficiency: 0,
      status: baseStatus,
      irradiance: 0,
      ghi: 0,
      dni: 0,
      dhi: 0,
      elevationDeg,
      phase,
      isDaytime: false,
      cloudCoverPct,
    };
  }

  const hour = localHour;
  const shape = expectedDailyShape(hour);

  if (shape <= 0) {
    return {
      current_output_kw: 0,
      efficiency: 0,
      status: baseStatus === "degraded" ? "degraded" : "online",
      irradiance: 0,
      ghi: 0,
      dni: 0,
      dhi: 0,
      elevationDeg,
      phase,
      isDaytime: false,
      cloudCoverPct,
    };
  }

  const clearGhi = clearSkyGhi(lat, lng, now);
  const ghi = Math.round(clearGhi * shape * cloudFactor);
  const dni = Math.round(ghi * 0.72);
  const dhi = Math.max(0, ghi - dni);
  const poa = Math.round(ghi * 1.05);

  let power = (poa / 1000) * station.capacity_kw * pr;
  if (baseStatus === "degraded") {
    power *= degradedHealth;
  }

  // High-frequency irradiance-linked flicker (±3 %)
  const flicker = 1 + (Math.sin(now.getTime() / 4000 + station.id) * 0.03);
  power = Math.max(0, Math.round(power * flicker * 10) / 10);

  const efficiency =
    station.capacity_kw > 0
      ? Math.min(100, Math.round((power / station.capacity_kw) * 1000) / 10)
      : 0;

  const status = deriveOperationalStatus(
    power,
    station.capacity_kw,
    baseStatus,
    poa,
  );

  return {
    current_output_kw: power,
    efficiency,
    status,
    irradiance: poa,
    ghi,
    dni,
    dhi,
    elevationDeg,
    phase,
    isDaytime: ghi > 20,
    cloudCoverPct,
  };
}

export function simulateFleet(
  stations: Station[],
  baseStatuses: Map<number, StationStatus>,
  cloudFactors: Map<number, number>,
  now = new Date(),
): { stations: SimulatedStation[]; cloudFactors: Map<number, number> } {
  const hour = moroccoLocalHour(now);
  const nextCloud = new Map(cloudFactors);

  const simulated = stations.map((station) => {
    const base = baseStatuses.get(station.id) ?? station.status;
    const cloud = nextCloudFactor(
      station.id,
      cloudFactors.get(station.id),
      hour,
    );
    nextCloud.set(station.id, cloud);

    const metrics = simulateStationOutput(station, base, now, cloud);
    return { ...station, ...metrics };
  });

  return { stations: simulated, cloudFactors: nextCloud };
}
