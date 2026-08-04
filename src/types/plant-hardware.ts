/**
 * PV plant digital-twin types.
 * Source of truth: docs/pv_hardware_configuration.md
 * Runtime catalogs: src/lib/solar/pv-hardware-config.ts
 */

/** Operational state for plant assets in the digital twin. */
export type AssetOperationalState =
  | "online"
  | "standby"
  | "offline"
  | "fault"
  | "maintenance";

export type CommProtocol =
  | "modbus_tcp"
  | "modbus_rtu"
  | "mqtt"
  | "opc_ua"
  | "https_rest";

export type HardwareAssetType =
  | "plant"
  | "inverter"
  | "mppt"
  | "string"
  | "module"
  | "weather_station"
  | "transformer"
  | "ac_board"
  | "energy_meter"
  | "grid_connection";

export type AlarmSeverity = "critical" | "warning" | "info";

/** Shared PV module datasheet (template; strings hold module_count). */
export interface PvModuleSpec {
  manufacturer: string;
  model: string;
  technology: string;
  rated_power_w: number;
  voc_v: number;
  vmpp_v: number;
  isc_a: number;
  impp_a: number;
  efficiency_pct: number;
  temp_coeff_pct_per_c: number;
}

export interface StringConfig {
  /** string_id */
  id: string;
  mppt_id: string;
  name: string;
  module_count: number;
  /** power_kwp */
  string_power_kwp: number;
  voc_v: number;
  vmpp_v: number;
  isc_a: number;
  impp_a: number;
  cable_length_m: number;
  tilt_deg: number;
  azimuth_deg: number;
  status: AssetOperationalState;
}

export interface MpptConfig {
  /** mppt_id */
  id: string;
  inverter_id: string;
  name: string;
  voltage_min: number;
  voltage_max: number;
  current_max: number;
  rated_power_kw: number;
  strings: StringConfig[];
  status: AssetOperationalState;
}

export interface InverterConfig {
  /** inverter_id */
  id: string;
  plant_id: number;
  name: string;
  manufacturer: string;
  model: string;
  serial_number: string;
  rated_ac_power_kw: number;
  max_dc_power_kw: number;
  mppt_count: number;
  dc_inputs: number;
  firmware: string;
  protocol: CommProtocol;
  ip_address: string | null;
  modbus_address: number;
  mppts: MpptConfig[];
  status: AssetOperationalState;
}

export interface WeatherStationConfig {
  id: string;
  plant_id: number;
  name: string;
  protocol: CommProtocol;
  ip_address: string | null;
  sensors: Array<{
    id: string;
    name: string;
    unit: string;
  }>;
  status: AssetOperationalState;
}

export interface TransformerConfig {
  id: string;
  plant_id: number;
  name: string;
  rated_power_kva: number;
  primary_kv: number;
  secondary_kv: number;
  status: AssetOperationalState;
}

export interface AcBoardConfig {
  id: string;
  plant_id: number;
  name: string;
  rated_current_a: number;
  status: AssetOperationalState;
}

export interface EnergyMeterConfig {
  id: string;
  plant_id: number;
  name: string;
  protocol: CommProtocol;
  modbus_address: number;
  status: AssetOperationalState;
}

export interface GridConnectionConfig {
  id: string;
  plant_id: number;
  name: string;
  voltage_kv: number;
  export_limit_kw: number;
  status: AssetOperationalState;
}

/** Alarm record shape (doc § Alarm Model) — used when binding live alarms to assets. */
export interface HardwareAlarm {
  alarm_id: string;
  asset_id: string;
  asset_type: HardwareAssetType;
  severity: AlarmSeverity;
  code: string;
  message: string;
  timestamp: string;
  acknowledged: boolean;
  resolved: boolean;
}

/**
 * Full plant hardware digital twin.
 * Plant → Weather / Grid / Transformer / AC / Meter + Inverters → MPPT → String (+ module datasheet).
 */
export interface PlantHardware {
  /** Schema version aligned with docs/pv_hardware_configuration.md */
  version: 2;
  schema_ref: "docs/pv_hardware_configuration.md";
  plant_id: number;
  name: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  altitude_m: number;
  installed_power_kwp: number;
  commissioning_date: string | null;
  timezone: string;
  status: AssetOperationalState;
  module_spec: PvModuleSpec;
  weather_station: WeatherStationConfig;
  grid_connection: GridConnectionConfig;
  transformer: TransformerConfig;
  ac_board: AcBoardConfig;
  energy_meter: EnergyMeterConfig;
  inverters: InverterConfig[];
  /** Optional BESS — null when not installed. */
  battery_storage: BatteryStorageConfig | null;
  /** Optional EV chargers — null/empty when not installed. */
  ev_chargers: EvChargerConfig[] | null;
  totals: {
    module_count: number;
    string_count: number;
    mppt_count: number;
    inverter_count: number;
  };
  generated_at: string;
}

export interface BatteryStorageConfig {
  id: string;
  plant_id: number;
  name: string;
  capacity_kwh: number;
  power_kw: number;
  status: AssetOperationalState;
}

export interface EvChargerConfig {
  id: string;
  plant_id: number;
  name: string;
  rated_power_kw: number;
  connector_type: string;
  status: AssetOperationalState;
}
