/**
 * Build / ensure plant digital twins from station equipment.
 * Hierarchy & fields follow docs/pv_hardware_configuration.md
 */

import {
  distributeCount,
  normalizeEquipment,
} from "@/lib/solar/equipment";
import {
  DEFAULT_MODULE_DATASHEET,
  DEFAULT_PLANT_TIMEZONE,
  DEVICE_COMM_PROTOCOLS,
  PV_HARDWARE_DOC,
  WEATHER_SENSOR_CATALOG,
} from "@/lib/solar/pv-hardware-config";
import type { Station, StationEquipment, StationStatus } from "@/types";
import type {
  AcBoardConfig,
  AssetOperationalState,
  EnergyMeterConfig,
  GridConnectionConfig,
  InverterConfig,
  MpptConfig,
  PlantHardware,
  PvModuleSpec,
  StringConfig,
  TransformerConfig,
  WeatherStationConfig,
} from "@/types/plant-hardware";

function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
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

function buildModuleSpec(panelWp: number): PvModuleSpec {
  const rated = Math.max(250, Math.round(panelWp));
  const scale = rated / DEFAULT_MODULE_DATASHEET.rated_power_w;
  return {
    manufacturer: DEFAULT_MODULE_DATASHEET.manufacturer,
    model: `${DEFAULT_MODULE_DATASHEET.model} ${rated} W`,
    technology: DEFAULT_MODULE_DATASHEET.technology,
    rated_power_w: rated,
    voc_v: Math.round(DEFAULT_MODULE_DATASHEET.voc_v * Math.sqrt(scale) * 10) / 10,
    vmpp_v:
      Math.round(DEFAULT_MODULE_DATASHEET.vmpp_v * Math.sqrt(scale) * 10) / 10,
    isc_a: Math.round(DEFAULT_MODULE_DATASHEET.isc_a * scale * 10) / 10,
    impp_a: Math.round(DEFAULT_MODULE_DATASHEET.impp_a * scale * 10) / 10,
    efficiency_pct: DEFAULT_MODULE_DATASHEET.efficiency_pct,
    temp_coeff_pct_per_c: DEFAULT_MODULE_DATASHEET.temp_coeff_pct_per_c,
  };
}

function buildTransformer(
  plantId: number,
  capacityKwp: number,
): TransformerConfig {
  const kva = Math.max(50, Math.ceil((capacityKwp * 1.1) / 50) * 50);
  return {
    id: `TR-${pad(plantId, 3)}`,
    plant_id: plantId,
    name: "MV Transformer",
    rated_power_kva: kva,
    primary_kv: 22,
    secondary_kv: 0.4,
    status: "online",
  };
}

function buildAcBoard(plantId: number, capacityKwp: number): AcBoardConfig {
  const amps = Math.max(
    63,
    Math.ceil((capacityKwp * 1000) / (400 * 1.732 * 0.95)),
  );
  return {
    id: `ACDB-${pad(plantId, 3)}`,
    plant_id: plantId,
    name: "AC Distribution Board",
    rated_current_a: amps,
    status: "online",
  };
}

function buildWeatherStation(plantId: number): WeatherStationConfig {
  return {
    id: `WS-${pad(plantId, 3)}`,
    plant_id: plantId,
    name: "Weather Station",
    protocol: DEVICE_COMM_PROTOCOLS.weather_station,
    ip_address: `192.168.1.${100 + (plantId % 50)}`,
    sensors: WEATHER_SENSOR_CATALOG.map((s) => ({ ...s })),
    status: "online",
  };
}

function buildEnergyMeter(plantId: number): EnergyMeterConfig {
  return {
    id: `EM-${pad(plantId, 3)}`,
    plant_id: plantId,
    name: "Energy Meter",
    protocol: DEVICE_COMM_PROTOCOLS.smart_meter,
    modbus_address: 1,
    status: "online",
  };
}

function buildGridConnection(
  plantId: number,
  capacityKwp: number,
): GridConnectionConfig {
  return {
    id: `GRID-${pad(plantId, 3)}`,
    plant_id: plantId,
    name: "Grid Connection",
    voltage_kv: 22,
    export_limit_kw: Math.round(capacityKwp * 1.05 * 10) / 10,
    status: "online",
  };
}

function buildStringsForMppt(opts: {
  plantId: number;
  mpptId: string;
  inverterIndex: number;
  mpptIndex: number;
  /** Absolute string numbers with per-string module counts. */
  stringPlan: Array<{ stringNo: number; moduleCount: number }>;
  module: PvModuleSpec;
  tilt: number;
  azimuth: number;
}): StringConfig[] {
  return opts.stringPlan.map((plan, idx) => {
    const moduleCount = plan.moduleCount;
    const stringPowerKwp =
      Math.round(((moduleCount * opts.module.rated_power_w) / 1000) * 100) /
      100;
    return {
      id: `STR-${pad(opts.plantId, 2)}${pad(plan.stringNo, 3)}`,
      mppt_id: opts.mpptId,
      name: `String ${plan.stringNo}`,
      module_count: moduleCount,
      string_power_kwp: stringPowerKwp,
      voc_v: Math.round(opts.module.voc_v * moduleCount * 10) / 10,
      vmpp_v: Math.round(opts.module.vmpp_v * moduleCount * 10) / 10,
      isc_a: opts.module.isc_a,
      impp_a: opts.module.impp_a,
      cable_length_m: 40 + ((opts.inverterIndex + opts.mpptIndex + idx) % 8) * 5,
      tilt_deg: opts.tilt,
      azimuth_deg: opts.azimuth,
      status: "online",
    };
  });
}

function buildInverters(opts: {
  plantId: number;
  equipment: StationEquipment;
  module: PvModuleSpec;
  panelCount: number;
  tilt: number;
  azimuth: number;
}): InverterConfig[] {
  const invCount = Math.max(1, opts.equipment.inverter_count);
  const mpptPerInv = Math.max(1, opts.equipment.mppt_per_inverter);
  const stringCount = Math.max(1, opts.equipment.string_count);
  const ratedAc = Math.max(1, opts.equipment.inverter_rated_kw);

  // Exact module placement — never invent extra panels.
  const modulesPerString = distributeCount(opts.panelCount, stringCount);
  const stringPlans = modulesPerString.map((moduleCount, i) => ({
    stringNo: i + 1,
    moduleCount,
  }));

  const stringsPerInverter = distributeCount(stringCount, invCount);
  let cursor = 0;

  return Array.from({ length: invCount }, (_, invIdx) => {
    const inverterId = `INV-${pad(opts.plantId, 2)}${pad(invIdx + 1)}`;
    const invStrings = stringsPerInverter[invIdx] ?? 0;
    const stringsPerMppt = distributeCount(invStrings, mpptPerInv);
    const mppts: MpptConfig[] = [];

    for (let m = 0; m < mpptPerInv; m++) {
      const nStrings = stringsPerMppt[m] ?? 0;
      const mpptId = `${inverterId}-MPPT-${pad(m + 1)}`;
      const slice = stringPlans.slice(cursor, cursor + nStrings);
      cursor += nStrings;
      const strings = buildStringsForMppt({
        plantId: opts.plantId,
        mpptId,
        inverterIndex: invIdx,
        mpptIndex: m,
        stringPlan: slice,
        module: opts.module,
        tilt: opts.tilt,
        azimuth: opts.azimuth,
      });
      const ratedDc =
        Math.round(
          strings.reduce((sum, st) => sum + st.string_power_kwp, 0) * 100,
        ) / 100;

      mppts.push({
        id: mpptId,
        inverter_id: inverterId,
        name: `MPPT ${m + 1}`,
        voltage_min: 620,
        voltage_max: 1000,
        current_max: 26 * Math.max(1, nStrings),
        rated_power_kw: Math.max(ratedDc, 1),
        strings,
        status: "online",
      });
    }

    const model =
      ratedAc >= 90
        ? "SUN2000-100KTL"
        : ratedAc >= 40
          ? "SUN2000-50KTL"
          : "SUN2000-30KTL";

    return {
      id: inverterId,
      plant_id: opts.plantId,
      name: `INV-${pad(invIdx + 1, 3)}`,
      manufacturer: "Huawei",
      model,
      serial_number: `HW-${pad(opts.plantId, 3)}${pad(invIdx + 1, 3)}`,
      rated_ac_power_kw: ratedAc,
      max_dc_power_kw: Math.round(ratedAc * 1.2 * 10) / 10,
      mppt_count: mpptPerInv,
      dc_inputs: mpptPerInv * 2,
      firmware: "V200R001",
      protocol: DEVICE_COMM_PROTOCOLS.inverter,
      ip_address: `192.168.1.${10 + invIdx}`,
      modbus_address: invIdx + 1,
      mppts,
      status: "online",
    };
  });
}

/** Rough site altitude (m) for Souss-Massa seeds — refined later per site. */
function estimateAltitude(latitude: number | null): number {
  if (latitude == null) return 50;
  if (latitude > 30.55) return 850;
  if (latitude > 30.45) return 70;
  if (latitude < 29.8) return 230;
  return 90;
}

/** Build a full Plant digital twin per docs/pv_hardware_configuration.md */
export function buildPlantHardware(
  station: Station,
  opts?: { tiltDeg?: number; azimuthDeg?: number },
): PlantHardware {
  const equipment = normalizeEquipment(
    station.equipment,
    station.capacity_kw,
    station.panel_count,
  );
  const module = buildModuleSpec(equipment.panel_wp);
  const tilt = opts?.tiltDeg ?? 30;
  const azimuth = opts?.azimuthDeg ?? 180;
  const inverters = buildInverters({
    plantId: station.id,
    equipment,
    module,
    panelCount: station.panel_count,
    tilt,
    azimuth,
  });

  const stringCount = inverters.reduce(
    (sum, inv) =>
      sum + inv.mppts.reduce((s, m) => s + m.strings.length, 0),
    0,
  );
  const moduleCount = inverters.reduce(
    (sum, inv) =>
      sum +
      inv.mppts.reduce(
        (s, m) =>
          s + m.strings.reduce((ss, st) => ss + st.module_count, 0),
        0,
      ),
    0,
  );
  const mpptCount = inverters.reduce((sum, inv) => sum + inv.mppts.length, 0);
  // DC nameplate from modules — AC capacity stays on station.capacity_kw.
  const dcKwp =
    Math.round(((moduleCount * module.rated_power_w) / 1000) * 100) / 100;

  return {
    version: 2,
    schema_ref: PV_HARDWARE_DOC,
    plant_id: station.id,
    name: station.name,
    location: station.location,
    latitude: station.latitude,
    longitude: station.longitude,
    altitude_m: estimateAltitude(station.latitude),
    installed_power_kwp: dcKwp || station.capacity_kw,
    commissioning_date: station.commissioned_at,
    timezone: DEFAULT_PLANT_TIMEZONE,
    status: mapStationStatus(station.status),
    module_spec: module,
    weather_station: buildWeatherStation(station.id),
    grid_connection: buildGridConnection(station.id, station.capacity_kw),
    transformer: buildTransformer(station.id, station.capacity_kw),
    ac_board: buildAcBoard(station.id, station.capacity_kw),
    energy_meter: buildEnergyMeter(station.id),
    inverters,
    battery_storage: null,
    ev_chargers: null,
    totals: {
      module_count: moduleCount,
      string_count: stringCount || equipment.string_count,
      mppt_count: mpptCount,
      inverter_count: inverters.length,
    },
    generated_at: new Date().toISOString(),
  };
}

function isV2Hardware(value: Station["hardware"]): value is PlantHardware {
  return Boolean(value && value.version === 2 && value.schema_ref);
}

/** Ensure station.hardware exists and matches current equipment + schema v2. */
export function ensurePlantHardware(station: Station): PlantHardware {
  const equipment = normalizeEquipment(
    station.equipment,
    station.capacity_kw,
    station.panel_count,
  );
  const existing = station.hardware;
  if (!isV2Hardware(existing)) {
    return buildPlantHardware(station);
  }

  const sampleModulesPerString =
    existing.inverters[0]?.mppts[0]?.strings[0]?.module_count;
  const sampleInverterRated = existing.inverters[0]?.rated_ac_power_kw;

  if (
    existing.totals.inverter_count === equipment.inverter_count &&
    existing.totals.string_count === equipment.string_count &&
    existing.totals.mppt_count ===
      equipment.inverter_count * equipment.mppt_per_inverter &&
    existing.totals.module_count === station.panel_count &&
    existing.module_spec.rated_power_w === equipment.panel_wp &&
    sampleModulesPerString != null &&
    sampleModulesPerString <= equipment.panels_per_string &&
    sampleInverterRated === equipment.inverter_rated_kw &&
    existing.name === station.name
  ) {
    return existing;
  }
  return buildPlantHardware(station);
}
