/**
 * Live digital-twin derivation: measurements, health, asset alarms.
 * Static topology comes from plant-hardware; this layer adds runtime state.
 */

import { isNighttime } from "@/lib/solar/live-metrics";
import type {
  Alert,
  MaintenanceTicket,
  Station,
  StationStatus,
} from "@/types";
import type {
  AssetOperationalState,
  HardwareAlarm,
  HardwareAssetType,
  InverterConfig,
  PlantHardware,
} from "@/types/plant-hardware";

export interface TwinLiveInputs {
  powerKw: number;
  irradiance: number;
  ghi: number;
  dni: number;
  dhi: number;
  efficiency: number;
  status: StationStatus;
  ambientTempC?: number;
  moduleTempC?: number;
}

export interface AssetHealth {
  asset_id: string;
  asset_type: HardwareAssetType;
  health_score: number;
  availability_pct: number;
  performance_ratio: number | null;
}

export interface InverterLive {
  inverter_id: string;
  status: AssetOperationalState;
  measurements: {
    dc_voltage: number;
    dc_current: number;
    dc_power: number;
    ac_voltage: number;
    ac_current: number;
    ac_power: number;
    frequency: number;
    power_factor: number;
    daily_energy: number;
    total_energy: number;
    efficiency: number;
  };
  health: AssetHealth;
  mppts: MpptLive[];
}

export interface MpptLive {
  mppt_id: string;
  status: AssetOperationalState;
  measurements: {
    voltage: number;
    current: number;
    power: number;
  };
  health: AssetHealth;
  strings: StringLive[];
}

export interface StringLive {
  string_id: string;
  status: AssetOperationalState;
  measurements: {
    current: number;
    voltage: number;
    power: number;
    temperature: number;
  };
  health: AssetHealth;
}

export interface WeatherLive {
  measurements: {
    ghi: number;
    dni: number;
    dhi: number;
    poa: number;
    ambient_temperature: number;
    module_temperature: number;
    wind_speed: number;
    wind_direction: number;
    humidity: number;
  };
  status: AssetOperationalState;
}

export interface PlantTwinLive {
  plant_id: number;
  timestamp: string;
  plant_status: AssetOperationalState;
  plant_health: AssetHealth;
  kpis: {
    ac_power_kw: number;
    dc_power_kw: number;
    capacity_kw: number;
    dc_capacity_kwp: number;
    capacity_factor_pct: number;
    performance_ratio: number;
    availability_pct: number;
    open_alarms: number;
    open_tickets: number;
  };
  weather: WeatherLive;
  energy_meter: {
    active_power_kw: number;
    export_kw: number;
    frequency: number;
  };
  inverters: InverterLive[];
  alarms: HardwareAlarm[];
  maintenance: Array<{
    ticket_id: number;
    title: string;
    status: string;
    type: string;
    priority: string;
    scheduled_date: string | null;
    completed_at: string | null;
  }>;
}

function mapStationStatus(status: StationStatus): AssetOperationalState {
  switch (status) {
    case "offline":
      return "offline";
    case "maintenance":
      return "maintenance";
    case "degraded":
      return "fault";
    default:
      return "online";
  }
}

function round(n: number, digits = 1): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function share(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) {
    const even = total / Math.max(1, weights.length);
    return weights.map(() => even);
  }
  return weights.map((w) => (total * w) / sum);
}

function healthFrom(
  assetId: string,
  assetType: HardwareAssetType,
  status: AssetOperationalState,
  efficiencyPct: number,
  alarmCount: number,
  pr: number | null,
): AssetHealth {
  let score = 100;
  if (status === "offline") score -= 45;
  if (status === "fault") score -= 30;
  if (status === "maintenance") score -= 15;
  if (status === "standby") score -= 5;
  if (efficiencyPct > 0 && efficiencyPct < 70) score -= 20;
  else if (efficiencyPct > 0 && efficiencyPct < 85) score -= 8;
  score -= Math.min(25, alarmCount * 12);
  if (pr != null && pr < 0.75) score -= 10;
  score = Math.max(0, Math.min(100, Math.round(score)));

  const availability =
    status === "offline" ? 0 : status === "maintenance" ? 70 : 100;

  return {
    asset_id: assetId,
    asset_type: assetType,
    health_score: score,
    availability_pct: availability,
    performance_ratio: pr,
  };
}

function alertToAsset(
  alert: Alert,
  hardware: PlantHardware,
): { asset_id: string; asset_type: HardwareAssetType } {
  const text = `${alert.type} ${alert.title} ${alert.message ?? ""}`.toLowerCase();
  const firstInv = hardware.inverters[0];
  const firstMppt = firstInv?.mppts[0];
  const firstString = firstMppt?.strings[0];

  if (/string|combiner|dc string/.test(text) && firstString) {
    return { asset_id: firstString.id, asset_type: "string" };
  }
  if (/mppt/.test(text) && firstMppt) {
    return { asset_id: firstMppt.id, asset_type: "mppt" };
  }
  if (/inverter|ondul|inv-/.test(text) && firstInv) {
    return { asset_id: firstInv.id, asset_type: "inverter" };
  }
  if (/grid|frequency|voltage|undervolt|overvolt/.test(text)) {
    return {
      asset_id: hardware.grid_connection.id,
      asset_type: "grid_connection",
    };
  }
  if (/weather|irradiance|pyranometer|ghi/.test(text)) {
    return {
      asset_id: hardware.weather_station.id,
      asset_type: "weather_station",
    };
  }
  if (/meter|export|import/.test(text)) {
    return { asset_id: hardware.energy_meter.id, asset_type: "energy_meter" };
  }
  if (/transformer|mv /.test(text)) {
    return { asset_id: hardware.transformer.id, asset_type: "transformer" };
  }
  return { asset_id: `PLANT-${hardware.plant_id}`, asset_type: "plant" };
}

function mapAlertCode(alert: Alert): string {
  const t = `${alert.type} ${alert.title}`.toLowerCase();
  if (/offline|comm/.test(t)) return "INVERTER_OFFLINE";
  if (/arc/.test(t)) return "ARC_FAULT";
  if (/ground|earth/.test(t)) return "GROUND_FAULT";
  if (/isolat|insulation/.test(t)) return "ISOLATION_FAULT";
  if (/mppt/.test(t)) return "MPPT_FAILURE";
  if (/string/.test(t)) return "STRING_FAILURE";
  if (/over.?volt|grid over/.test(t)) return "GRID_OVER_VOLTAGE";
  if (/under.?volt|grid under/.test(t)) return "GRID_UNDER_VOLTAGE";
  if (/frequency/.test(t)) return "GRID_FREQUENCY_ERROR";
  if (/temp|thermal|hot/.test(t)) return "HIGH_TEMPERATURE";
  if (/comm|modbus|timeout/.test(t)) return "COMMUNICATION_FAILURE";
  return alert.type.toUpperCase().replace(/\s+/g, "_") || "PLANT_ALARM";
}

/** Build asset-scoped alarms from station alerts. */
export function mapStationAlertsToHardware(
  alerts: Alert[],
  hardware: PlantHardware,
): HardwareAlarm[] {
  return alerts
    .filter((a) => Number(a.station_id) === Number(hardware.plant_id))
    .map((alert) => {
      const target = alertToAsset(alert, hardware);
      return {
        alarm_id: `ALM-${alert.id}`,
        asset_id: target.asset_id,
        asset_type: target.asset_type,
        severity: alert.severity,
        code: mapAlertCode(alert),
        message: alert.message ?? alert.title,
        timestamp: alert.created_at,
        acknowledged: alert.status === "acknowledged",
        resolved: alert.status === "resolved",
      };
    });
}

function countAlarmsFor(
  alarms: HardwareAlarm[],
  assetId: string,
): number {
  return alarms.filter(
    (a) => a.asset_id === assetId && !a.resolved,
  ).length;
}

function buildInverterLive(
  inv: InverterConfig,
  acPowerKw: number,
  plantEff: number,
  plantStatus: AssetOperationalState,
  night: boolean,
  moduleTemp: number,
  alarms: HardwareAlarm[],
  pr: number,
): InverterLive {
  const status: AssetOperationalState = night
    ? plantStatus === "offline" || plantStatus === "maintenance"
      ? plantStatus
      : "standby"
    : plantStatus === "online" && acPowerKw <= 0.05
      ? "standby"
      : plantStatus;

  const acPower = night ? 0 : Math.max(0, acPowerKw);
  const efficiency = night ? 0 : Math.min(98, Math.max(0, plantEff));
  const dcPower =
    efficiency > 1 ? acPower / (efficiency / 100) : acPower * 1.05;
  const dcVoltage = acPower > 0 ? 620 : 0;
  const dcCurrent = dcVoltage > 0 ? (dcPower * 1000) / dcVoltage : 0;
  const acVoltage = acPower > 0 ? 400 : 0;
  const acCurrent =
    acVoltage > 0 ? (acPower * 1000) / (acVoltage * 1.732) : 0;

  const mpptWeights = inv.mppts.map((m) => Math.max(0.1, m.rated_power_kw));
  const mpptPowers = share(dcPower, mpptWeights);

  const mppts: MpptLive[] = inv.mppts.map((mppt, mi) => {
    const mpptPower = mpptPowers[mi] ?? 0;
    const voltage = mpptPower > 0 ? 650 : 0;
    const current = voltage > 0 ? (mpptPower * 1000) / voltage : 0;
    const stringWeights = mppt.strings.map((s) =>
      Math.max(0.1, s.string_power_kwp),
    );
    const stringPowers = share(mpptPower, stringWeights);

    const strings: StringLive[] = mppt.strings.map((str, si) => {
      const p = stringPowers[si] ?? 0;
      const v = p > 0 ? str.vmpp_v : 0;
      const i = v > 0 ? (p * 1000) / v : 0;
      const strStatus: AssetOperationalState =
        status === "offline" || status === "fault" ? status : status;
      return {
        string_id: str.id,
        status: strStatus,
        measurements: {
          current: round(i, 2),
          voltage: round(v, 1),
          power: round(p, 2),
          temperature: round(moduleTemp, 1),
        },
        health: healthFrom(
          str.id,
          "string",
          strStatus,
          efficiency,
          countAlarmsFor(alarms, str.id),
          pr,
        ),
      };
    });

    return {
      mppt_id: mppt.id,
      status,
      measurements: {
        voltage: round(voltage, 1),
        current: round(current, 2),
        power: round(mpptPower, 2),
      },
      health: healthFrom(
        mppt.id,
        "mppt",
        status,
        efficiency,
        countAlarmsFor(alarms, mppt.id),
        pr,
      ),
      strings,
    };
  });

  return {
    inverter_id: inv.id,
    status,
    measurements: {
      dc_voltage: round(dcVoltage, 1),
      dc_current: round(dcCurrent, 2),
      dc_power: round(dcPower, 2),
      ac_voltage: round(acVoltage, 1),
      ac_current: round(acCurrent, 2),
      ac_power: round(acPower, 2),
      frequency: acPower > 0 ? 50 : 0,
      power_factor: acPower > 0 ? 0.99 : 0,
      daily_energy: round(acPower * 0.1, 2),
      total_energy: round(inv.rated_ac_power_kw * 1200, 0),
      efficiency: round(efficiency, 1),
    },
    health: healthFrom(
      inv.id,
      "inverter",
      status,
      efficiency,
      countAlarmsFor(alarms, inv.id),
      pr,
    ),
    mppts,
  };
}

/** Assemble a full live twin snapshot for a plant. */
export function buildPlantTwinLive(opts: {
  station: Station;
  hardware: PlantHardware;
  live: TwinLiveInputs;
  alerts?: Alert[];
  tickets?: MaintenanceTicket[];
}): PlantTwinLive {
  const { station, hardware, live } = opts;
  const alarms = mapStationAlertsToHardware(opts.alerts ?? [], hardware);
  const night = isNighttime(live.ghi, live.irradiance);
  const plantStatus = mapStationStatus(live.status);
  const acPower = Math.max(0, Math.min(live.powerKw, station.capacity_kw));
  const pr =
    live.irradiance > 50 && hardware.installed_power_kwp > 0
      ? Math.min(
          1.2,
          acPower /
            ((live.irradiance / 1000) * hardware.installed_power_kwp),
        )
      : live.efficiency > 0
        ? live.efficiency / 100
        : 0.82;

  const invWeights = hardware.inverters.map((i) =>
    Math.max(0.1, i.rated_ac_power_kw),
  );
  const invPowers = share(acPower, invWeights);
  const moduleTemp =
    live.moduleTempC ??
    (live.irradiance > 50
      ? 25 + live.irradiance / 40
      : (live.ambientTempC ?? 18));
  const ambient = live.ambientTempC ?? (night ? 16 : 28);

  const inverters = hardware.inverters.map((inv, idx) =>
    buildInverterLive(
      inv,
      invPowers[idx] ?? 0,
      live.efficiency,
      plantStatus,
      night,
      moduleTemp,
      alarms,
      pr,
    ),
  );

  const dcPower = inverters.reduce(
    (s, inv) => s + inv.measurements.dc_power,
    0,
  );
  const openAlarms = alarms.filter((a) => !a.resolved).length;
  const openTickets = (opts.tickets ?? []).filter(
    (t) =>
      Number(t.station_id) === Number(station.id) &&
      !["completed", "cancelled"].includes(t.status),
  ).length;

  const plantHealth = healthFrom(
    `PLANT-${hardware.plant_id}`,
    "plant",
    plantStatus,
    live.efficiency,
    openAlarms,
    pr,
  );

  return {
    plant_id: hardware.plant_id,
    timestamp: new Date().toISOString(),
    plant_status: plantStatus,
    plant_health: plantHealth,
    kpis: {
      ac_power_kw: round(acPower, 2),
      dc_power_kw: round(dcPower, 2),
      capacity_kw: station.capacity_kw,
      dc_capacity_kwp: hardware.installed_power_kwp,
      capacity_factor_pct: round(
        station.capacity_kw > 0 ? (acPower / station.capacity_kw) * 100 : 0,
        1,
      ),
      performance_ratio: round(pr, 3),
      availability_pct: plantHealth.availability_pct,
      open_alarms: openAlarms,
      open_tickets: openTickets,
    },
    weather: {
      status: "online",
      measurements: {
        ghi: round(live.ghi, 0),
        dni: round(live.dni, 0),
        dhi: round(live.dhi, 0),
        poa: round(live.irradiance, 0),
        ambient_temperature: round(ambient, 1),
        module_temperature: round(moduleTemp, 1),
        wind_speed: night ? 1.2 : 2.8,
        wind_direction: 220,
        humidity: night ? 65 : 42,
      },
    },
    energy_meter: {
      active_power_kw: round(acPower, 2),
      export_kw: round(acPower, 2),
      frequency: acPower > 0 ? 50 : 0,
    },
    inverters,
    alarms,
    maintenance: (opts.tickets ?? [])
      .filter((t) => Number(t.station_id) === Number(station.id))
      .slice(0, 12)
      .map((t) => ({
        ticket_id: t.id,
        title: t.title,
        status: t.status,
        type: t.type,
        priority: t.priority,
        scheduled_date: t.scheduled_date,
        completed_at: t.completed_at,
      })),
  };
}
