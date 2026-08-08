import type { StationStatus } from "@/types";

/** Irradiance below this (W/m²) is treated as night / no production */
export const NIGHT_IRRADIANCE_THRESHOLD = 20;

export function isNighttime(ghi?: number, poa?: number): boolean {
  if (ghi != null && ghi < NIGHT_IRRADIANCE_THRESHOLD) return true;
  if (poa != null && poa < NIGHT_IRRADIANCE_THRESHOLD) return true;
  return false;
}

/** Clamp live metrics so output is 0 when there is no meaningful irradiance */
export function normalizeLiveMetrics(params: {
  powerKw: number;
  irradiance: number;
  ghi?: number;
  capacityKw: number;
  status: StationStatus;
}): {
  powerKw: number;
  irradiance: number;
  efficiency: number;
  status: StationStatus;
} {
  if (isNighttime(params.ghi, params.irradiance)) {
    return {
      powerKw: 0,
      irradiance: 0,
      efficiency: 0,
      status: nighttimeStatus(params.status),
    };
  }

  const powerKw = Math.min(params.powerKw, params.capacityKw);
  const efficiency =
    params.capacityKw > 0
      ? Math.min(100, (powerKw / params.capacityKw) * 100)
      : 0;

  return {
    powerKw,
    irradiance: params.irradiance,
    efficiency,
    status: params.status,
  };
}

/** Keep operational status at night — zero output is expected, not degraded */
export function nighttimeStatus(previous: StationStatus): StationStatus {
  if (previous === "maintenance" || previous === "offline") return previous;
  return previous;
}

/** Station is actively generating (excludes offline/maintenance and zero output) */
export function isActiveStation(station: {
  status: StationStatus;
  current_output_kw: number;
}): boolean {
  if (station.status === "offline" || station.status === "maintenance") {
    return false;
  }
  return station.current_output_kw > 0;
}

export function countActiveStations(
  stations: Array<{ status: StationStatus; current_output_kw: number }>,
): number {
  return stations.filter(isActiveStation).length;
}

export function sumFleetOutput(
  stations: Array<{ current_output_kw: number }>,
): number {
  return stations.reduce((sum, s) => sum + s.current_output_kw, 0);
}

/**
 * Derive status from live power when the ops engine did not supply one.
 * Does not permanently lock maintenance/offline — those come from the
 * dynamic station-ops schedule instead.
 */
export function deriveOperationalStatus(
  output: number,
  capacity: number,
  previous: StationStatus,
  irradiance: number,
): StationStatus {
  if (previous === "maintenance" || previous === "offline") {
    return previous;
  }

  if (output <= 0) {
    if (isNighttime(irradiance)) {
      return previous === "degraded" ? "degraded" : "online";
    }
    return "degraded";
  }

  if (capacity > 0 && output / capacity < 0.55) {
    return "degraded";
  }

  return "online";
}
