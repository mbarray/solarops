import type { StationStatus, TelemetryEvent, TelemetryPayload } from "@/types";
import { getDb } from "@/lib/db/index";
import { getDashboardStats, getStationById } from "@/lib/db/queries";
import {
  deriveOperationalStatus,
  isNighttime,
  normalizeLiveMetrics,
} from "@/lib/solar/live-metrics";

function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function ingestTelemetry(payload: TelemetryPayload): TelemetryEvent | null {
  const db = getDb();
  const station = getStationById(payload.station_id);
  if (!station) return null;

  const timestamp = payload.timestamp ?? new Date().toISOString();
  const rawIrradiance = payload.irradiance ?? 0;
  const temperature = payload.temperature ?? 0;

  let power = payload.power_output_kw;
  if (isNighttime(undefined, rawIrradiance)) {
    power = 0;
  }

  const normalized = normalizeLiveMetrics({
    powerKw: power,
    irradiance: rawIrradiance,
    capacityKw: station.capacity_kw,
    status: station.status,
  });

  const status = deriveOperationalStatus(
    normalized.powerKw,
    station.capacity_kw,
    station.status,
    normalized.irradiance,
  );

  db.prepare(
    `UPDATE stations
     SET current_output_kw = ?, efficiency = ?, status = ?
     WHERE id = ?`,
  ).run(
    normalized.powerKw,
    normalized.efficiency,
    status,
    payload.station_id,
  );

  db.prepare(
    `INSERT INTO readings (station_id, timestamp, power_output_kw, irradiance, temperature)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(
    payload.station_id,
    timestamp,
    normalized.powerKw,
    normalized.irradiance,
    temperature,
  );

  const stats = getDashboardStats();

  return toPlain({
    type: "telemetry",
    station_id: station.id,
    station_name: station.name,
    power_output_kw: normalized.powerKw,
    irradiance: normalized.irradiance,
    temperature,
    efficiency: normalized.efficiency,
    capacity_kw: station.capacity_kw,
    status,
    inverter_id: payload.inverter_id ?? null,
    timestamp,
    fleet_output_kw: stats.currentOutputKw,
  });
}

export function ingestTelemetryBatch(
  payloads: TelemetryPayload[],
): TelemetryEvent[] {
  const events: TelemetryEvent[] = [];
  for (const payload of payloads) {
    const event = ingestTelemetry(payload);
    if (event) events.push(event);
  }
  return events;
}
