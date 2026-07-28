import { clearSkyGhi, solarElevationDeg, solarZenithDeg } from "./model";
import {
  dateAtMoroccoHour,
  moroccoHourFromIso,
  moroccoLocalHour,
} from "./morocco-time";

export type SunPhase = "night" | "dawn" | "day" | "dusk";

export interface SunInfo {
  elevationDeg: number;
  zenithDeg: number;
  ghi: number;
  dni: number;
  dhi: number;
  phase: SunPhase;
  isDaytime: boolean;
  localHour: number;
}

/** PV produces from ~1° elevation (civil twilight) through dusk */
export function isProductionHour(elevationDeg: number): boolean {
  return elevationDeg > 1;
}

/** Normalized daily envelope (0–1) — Agadir summer profile */
const EXPECTED_SHAPE_ANCHORS: Array<{ hour: number; factor: number }> = [
  { hour: 0, factor: 0 },
  { hour: 5.5, factor: 0 },
  { hour: 6, factor: 0.1 }, // ▁▂ gradual dawn rise
  { hour: 7, factor: 0.24 },
  { hour: 8, factor: 0.4 },
  { hour: 9, factor: 0.58 },
  { hour: 10, factor: 0.76 },
  { hour: 11, factor: 0.92 },
  { hour: 12, factor: 1 }, // ▆▇ peak
  { hour: 14, factor: 0.95 },
  { hour: 16, factor: 0.82 },
  { hour: 18, factor: 0.55 }, // ▄▃ still producing
  { hour: 19, factor: 0.38 },
  { hour: 20, factor: 0.15 }, // ▂▁ dusk taper
  { hour: 21, factor: 0.05 },
  { hour: 21.5, factor: 0.02 }, // ▁ near zero
  { hour: 22, factor: 0 },
  { hour: 24, factor: 0 },
];

/** Expected PV output fraction for a Morocco local hour (0–24, sub-hour ok) */
export function expectedDailyShape(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  const anchors = EXPECTED_SHAPE_ANCHORS;

  if (h <= anchors[0].hour) return anchors[0].factor;
  if (h >= anchors[anchors.length - 1].hour) return 0;

  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (h >= a.hour && h <= b.hour) {
      const t = b.hour === a.hour ? 0 : (h - a.hour) / (b.hour - a.hour);
      return a.factor + (b.factor - a.factor) * t;
    }
  }

  return 0;
}

export function isExpectedProductionHour(hour: number): boolean {
  return expectedDailyShape(hour) > 0.01;
}

/**
 * Smooth symmetric dawn/dusk ramp (0→1→0 following sun elevation).
 * Uses sine ease for natural shoulders at sunrise and sunset.
 */
export function productionRamp(elevationDeg: number): number {
  if (elevationDeg <= 1) return 0;
  if (elevationDeg >= 22) return 1;
  return Math.sin(((elevationDeg - 1) / 21) * (Math.PI / 2));
}

export function getSunPhase(elevationDeg: number, localHour = 12): SunPhase {
  if (elevationDeg <= 1) return "night";
  if (elevationDeg < 14) {
    return localHour < 12 ? "dawn" : "dusk";
  }
  return "day";
}

/** Solar conditions at a Morocco local moment */
export function getSolarConditionsAt(
  lat: number,
  lng: number,
  date: Date = new Date(),
  cloudFactor = 1,
): SunInfo {
  const zenithDeg = solarZenithDeg(lat, lng, date);
  const elevationDeg = Math.max(0, 90 - zenithDeg);
  const rawGhi = clearSkyGhi(lat, lng, date);
  const ramp = productionRamp(elevationDeg);
  const ghi = Math.round(rawGhi * cloudFactor * ramp);
  const dni = Math.round(ghi * 0.72);
  const dhi = Math.max(0, ghi - dni);

  return {
    elevationDeg: Math.round(elevationDeg * 10) / 10,
    zenithDeg: Math.round(zenithDeg * 10) / 10,
    ghi,
    dni,
    dhi,
    phase: getSunPhase(elevationDeg, moroccoLocalHour(date)),
    isDaytime: isProductionHour(elevationDeg),
    localHour: moroccoLocalHour(date),
  };
}

/** Solar conditions for a Morocco local hour (0–23) */
export function getSolarAtLocalHour(
  lat: number,
  lng: number,
  hour: number,
  cloudFactor = 1,
  ref = new Date(),
): SunInfo {
  return getSolarConditionsAt(lat, lng, dateAtMoroccoHour(hour, ref), cloudFactor);
}

export interface HourlyPowerPoint {
  hour: number;
  label: string;
  powerKw: number;
  expectedKw: number;
  irradiance: number;
  elevationDeg: number;
  isNow: boolean;
  isDaytime: boolean;
  isPast: boolean;
  isFuture: boolean;
}

/** Build 24-hour power profile from stored hourly peaks + solar model fill */
export function buildTodayPowerProfile(params: {
  hourlyPeaks: Array<{ hour: number; power_kw: number; irradiance: number }>;
  lat: number;
  lng: number;
  capacityKw: number;
  performanceRatio?: number;
  healthFactor?: number;
  cloudFactor?: number;
}): HourlyPowerPoint[] {
  const {
    hourlyPeaks,
    lat,
    lng,
    capacityKw,
    performanceRatio = 0.82,
    healthFactor = 1,
    cloudFactor = 1,
  } = params;

  const now = new Date();
  const currentHour = Math.floor(moroccoLocalHour(now));

  const byHour = new Map<number, { powerKw: number; irradiance: number }>();
  for (const row of hourlyPeaks) {
    byHour.set(row.hour, {
      powerKw: row.power_kw,
      irradiance: row.irradiance,
    });
  }

  return Array.from({ length: 24 }, (_, hour) => {
    const sun = getSolarAtLocalHour(lat, lng, hour, cloudFactor, now);
    const stored = byHour.get(hour);

    const shape = expectedDailyShape(hour);
    const peakKw = capacityKw * performanceRatio * healthFactor * cloudFactor;
    const expectedKw = Math.round(shape * peakKw * 10) / 10;

    const isPast = hour < currentHour;
    const isFuture = hour > currentHour;
    const isNow = hour === currentHour;
    const producing = isExpectedProductionHour(hour);

    // Expected envelope at dawn/dusk; stored peaks blended near midday
    let powerKw = 0;
    if (producing) {
      powerKw = expectedKw;
      if (stored && stored.powerKw > 0 && shape >= 0.45) {
        powerKw = Math.min(
          stored.powerKw,
          Math.max(expectedKw, stored.powerKw * shape),
        );
      }
    }

    return {
      hour,
      label: `${String(hour).padStart(2, "0")}:00`,
      powerKw,
      expectedKw,
      irradiance: stored?.irradiance ?? sun.ghi,
      elevationDeg: sun.elevationDeg,
      isNow,
      isDaytime: producing,
      isPast,
      isFuture,
    };
  });
}

/** Align chart profile with the live simulated reading at the current hour */
export function patchProfileWithLiveReading(
  profile: HourlyPowerPoint[],
  live: { powerKw: number; irradiance: number },
): HourlyPowerPoint[] {
  return profile.map((p) =>
    p.isNow
      ? {
          ...p,
          powerKw: live.powerKw,
          expectedKw: live.powerKw,
          irradiance: live.irradiance,
        }
      : p,
  );
}

export function phaseLabel(phase: SunPhase): string {
  switch (phase) {
    case "night":
      return "Night";
    case "dawn":
      return "Sunrise";
    case "dusk":
      return "Sunset";
    case "day":
      return "Daytime";
  }
}

/** Re-export for curve builder */
export { solarElevationDeg };
