/**
 * App configuration derived from docs/pv_hardware_configuration.md
 * Keep this file aligned with that document — it is the runtime source of truth.
 */

import type { CommProtocol } from "@/types/plant-hardware";

/** Reference path for Cursor / humans. */
export const PV_HARDWARE_DOC = "docs/pv_hardware_configuration.md";

export const DEFAULT_PLANT_TIMEZONE = "Africa/Casablanca";

/** Weather station sensors (doc § Weather Station). */
export const WEATHER_SENSOR_CATALOG = [
  { id: "ghi", name: "GHI", unit: "W/m²" },
  { id: "dni", name: "DNI", unit: "W/m²" },
  { id: "dhi", name: "DHI", unit: "W/m²" },
  { id: "poa", name: "POA", unit: "W/m²" },
  { id: "tamb", name: "Ambient Temperature", unit: "°C" },
  { id: "tmod", name: "Module Temperature", unit: "°C" },
  { id: "ws", name: "Wind Speed", unit: "m/s" },
  { id: "wd", name: "Wind Direction", unit: "°" },
  { id: "rh", name: "Humidity", unit: "%" },
  { id: "pressure", name: "Pressure", unit: "hPa" },
  { id: "rain", name: "Rainfall", unit: "mm" },
] as const;

/** Inverter time-series measurement points (doc § Measurements). */
export const INVERTER_MEASUREMENT_POINTS = [
  "dc_voltage",
  "dc_current",
  "dc_power",
  "ac_voltage",
  "ac_current",
  "ac_power",
  "frequency",
  "power_factor",
  "daily_energy",
  "total_energy",
  "efficiency",
] as const;

export const MPPT_MEASUREMENT_POINTS = [
  "voltage",
  "current",
  "power",
] as const;

export const STRING_MEASUREMENT_POINTS = [
  "current",
  "voltage",
  "power",
  "temperature",
] as const;

export const WEATHER_MEASUREMENT_POINTS = [
  "ghi",
  "dni",
  "dhi",
  "poa",
  "ambient_temperature",
  "module_temperature",
  "wind_speed",
  "wind_direction",
  "humidity",
] as const;

/** Typical alarm codes (doc § Alarm Model). */
export const TYPICAL_ALARM_CODES = [
  "HIGH_TEMPERATURE",
  "COMMUNICATION_FAILURE",
  "ARC_FAULT",
  "GROUND_FAULT",
  "ISOLATION_FAULT",
  "MPPT_FAILURE",
  "STRING_FAILURE",
  "GRID_OVER_VOLTAGE",
  "GRID_UNDER_VOLTAGE",
  "GRID_FREQUENCY_ERROR",
  "INVERTER_OFFLINE",
] as const;

export type TypicalAlarmCode = (typeof TYPICAL_ALARM_CODES)[number];

/** Device → protocol matrix (doc § Communication). */
export const DEVICE_COMM_PROTOCOLS: Record<string, CommProtocol> = {
  inverter: "modbus_tcp",
  smart_meter: "modbus_rtu",
  weather_station: "modbus_tcp",
  plc: "opc_ua",
  gateway: "mqtt",
  cloud: "https_rest",
};

/** Asset types that can raise alarms. */
export const HARDWARE_ASSET_TYPES = [
  "plant",
  "inverter",
  "mppt",
  "string",
  "module",
  "weather_station",
  "transformer",
  "ac_board",
  "energy_meter",
  "grid_connection",
] as const;

export type HardwareAssetType = (typeof HARDWARE_ASSET_TYPES)[number];

/** Default module datasheet used when deriving string electrical values. */
export const DEFAULT_MODULE_DATASHEET = {
  manufacturer: "Jinko Solar",
  model: "Tiger Neo",
  technology: "N-Type TOPCon",
  rated_power_w: 500,
  voc_v: 49,
  vmpp_v: 41,
  isc_a: 13,
  impp_a: 12,
  efficiency_pct: 22.5,
  temp_coeff_pct_per_c: -0.29,
} as const;

/** Hierarchy levels used by the digital twin UI / APIs. */
export const PLANT_HIERARCHY_LEVELS = [
  "company",
  "customer",
  "plant",
  "weather_station",
  "grid_connection",
  "transformer",
  "ac_distribution_board",
  "energy_meter",
  "inverter",
  "mppt",
  "string",
  "pv_module",
  "battery_storage",
  "ev_chargers",
  "reports",
] as const;
