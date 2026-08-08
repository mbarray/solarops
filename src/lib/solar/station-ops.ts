import type { Station, StationStatus } from "@/types";
import { moroccoHourFromIso } from "@/lib/solar/morocco-time";

export type StationOps = {
  status: StationStatus;
  /** Multiplier applied to theoretical power (0 when offline/maintenance). */
  powerMultiplier: number;
  reason: string;
};

/** Deterministic 0..1 from integer seed (stable across isolates). */
function seededUnit(seed: number): number {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function dayOfYear(date: Date): number {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const now = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  );
  return Math.floor((now - start) / 86_400_000);
}

/**
 * Realistic, time-varying station status for the Souss-Massa fleet.
 * Uses station id + Morocco local time so each plant has its own schedule
 * and no site stays stuck in maintenance/offline forever.
 */
export function resolveDynamicStationOps(
  station: Station,
  now: Date = new Date(),
  cloudCoverPct = 20,
): StationOps {
  const hour = moroccoHourFromIso(now.toISOString());
  const day = dayOfYear(now);
  const id = Number(station.id);

  // Planned maintenance: ~1 day in 8 per station, 2–3 hour morning/midday window.
  const maintRoll = seededUnit(id * 31 + day * 17);
  if (maintRoll < 0.125) {
    const startHour = 8 + Math.floor(seededUnit(id * 19 + day) * 5); // 08–12
    const duration = 2 + Math.floor(seededUnit(id * 23 + day * 5) * 2); // 2–3h
    if (hour >= startHour && hour < startHour + duration) {
      return {
        status: "maintenance",
        powerMultiplier: 0,
        reason: "planned_maintenance",
      };
    }
  }

  // Transient outage: ~3–5% of 90-minute slots (inverter / grid / trip).
  const slot = Math.floor((day * 24 + hour) / 1.5);
  const faultRoll = seededUnit(id * 53 + slot * 97);
  if (faultRoll < 0.04) {
    return {
      status: "offline",
      powerMultiplier: 0,
      reason: "transient_fault",
    };
  }

  // Degraded performance: soiling / inverter derate / heavy cloud.
  const degradeRoll = seededUnit(id * 71 + day * 3 + Math.floor(hour / 3));
  const cloudPush = cloudCoverPct > 55 ? 0.12 : 0;
  const heatPush = hour >= 13 && hour <= 16 ? 0.06 : 0;
  if (degradeRoll < 0.16 + cloudPush + heatPush || cloudCoverPct > 78) {
    const mult = 0.62 + seededUnit(id * 41 + slot) * 0.22;
    return {
      status: "degraded",
      powerMultiplier: mult,
      reason: cloudCoverPct > 70 ? "cloud_derate" : "performance_loss",
    };
  }

  const onlineMult = 0.92 + seededUnit(id * 13 + slot) * 0.08;
  return {
    status: "online",
    powerMultiplier: onlineMult,
    reason: "nominal",
  };
}
