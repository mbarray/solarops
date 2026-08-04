import type { StationEquipment } from "@/types";

/** Evenly split `total` items into `buckets` (sum === total). */
export function distributeCount(total: number, buckets: number): number[] {
  const n = Math.max(1, buckets);
  const t = Math.max(0, Math.round(total));
  const base = Math.floor(t / n);
  const rem = t % n;
  return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0));
}

/**
 * Build a PV topology where:
 * - sum of modules across strings === panelCount
 * - panel_wp aligns with capacity (AC nameplate ≈ DC kWp)
 * - inverter ratings sum to capacity
 */
export function deriveEquipmentDefaults(
  capacityKw: number,
  panelCount: number,
): StationEquipment {
  const panels = Math.max(1, Math.round(panelCount) || 1);
  const capacity = Math.max(1, Number(capacityKw) || 1);

  const rawWp = (capacity * 1000) / panels;
  const panelWp = Math.max(250, Math.round(rawWp / 5) * 5);

  let panelsPerString =
    panels <= 20 ? panels : panels <= 80 ? 16 : panels <= 400 ? 20 : 24;

  // Prefer an exact divisor when available (keeps UI counts tidy).
  for (const candidate of [panelsPerString, 20, 18, 16, 22, 24, 12, 25]) {
    if (candidate > 0 && candidate <= panels && panels % candidate === 0) {
      panelsPerString = candidate;
      break;
    }
  }

  const stringCount = Math.max(1, Math.ceil(panels / panelsPerString));
  // Store typical (max) modules/string after even distribution.
  const perString = distributeCount(panels, stringCount);
  panelsPerString = Math.max(...perString, 1);

  const mpptPerInverter =
    capacity <= 60 ? 2 : capacity <= 150 ? 3 : capacity <= 300 ? 4 : 6;
  const stringsPerMppt = capacity <= 100 ? 2 : 3;
  const stringsPerInverter = mpptPerInverter * stringsPerMppt;
  const inverterCount = Math.max(
    1,
    Math.ceil(stringCount / stringsPerInverter),
  );
  const inverterRatedKw =
    Math.round((capacity / inverterCount) * 10) / 10;

  return {
    panel_wp: panelWp,
    panels_per_string: panelsPerString,
    string_count: stringCount,
    inverter_count: inverterCount,
    mppt_per_inverter: mpptPerInverter,
    inverter_rated_kw: inverterRatedKw,
  };
}

/** DC nameplate (kWp) from module count × module Wp. */
export function dcCapacityKwp(
  panelCount: number,
  panelWp: number,
): number {
  return Math.round(((panelCount * panelWp) / 1000) * 100) / 100;
}

/** True when topology can place exactly `panelCount` modules. */
export function equipmentMatchesPanelCount(
  equipment: StationEquipment,
  panelCount: number,
): boolean {
  const dist = distributeCount(panelCount, equipment.string_count);
  const sum = dist.reduce((a, b) => a + b, 0);
  return sum === panelCount && Math.max(...dist) === equipment.panels_per_string;
}

export function normalizeEquipment(
  value: Partial<StationEquipment> | null | undefined,
  capacityKw: number,
  panelCount: number,
): StationEquipment {
  const fallback = deriveEquipmentDefaults(capacityKw, panelCount);
  if (!value) return fallback;

  const panelWp = Number(value.panel_wp);
  const panelsPerString = Number(value.panels_per_string);
  const stringCount = Number(value.string_count);
  const inverterCount = Number(value.inverter_count);
  const mpptPerInverter = Number(value.mppt_per_inverter);
  const inverterRatedKw = Number(value.inverter_rated_kw);

  const candidate: StationEquipment = {
    panel_wp:
      Number.isFinite(panelWp) && panelWp > 0 ? panelWp : fallback.panel_wp,
    panels_per_string:
      Number.isFinite(panelsPerString) && panelsPerString > 0
        ? Math.round(panelsPerString)
        : fallback.panels_per_string,
    string_count:
      Number.isFinite(stringCount) && stringCount > 0
        ? Math.round(stringCount)
        : fallback.string_count,
    inverter_count:
      Number.isFinite(inverterCount) && inverterCount > 0
        ? Math.round(inverterCount)
        : fallback.inverter_count,
    mppt_per_inverter:
      Number.isFinite(mpptPerInverter) && mpptPerInverter > 0
        ? Math.round(mpptPerInverter)
        : fallback.mppt_per_inverter,
    inverter_rated_kw:
      Number.isFinite(inverterRatedKw) && inverterRatedKw > 0
        ? inverterRatedKw
        : fallback.inverter_rated_kw,
  };

  // Reconcile string layout so modules always sum to panel_count.
  if (!equipmentMatchesPanelCount(candidate, panelCount)) {
    const strings = Math.max(1, candidate.string_count);
    const dist = distributeCount(panelCount, strings);
    candidate.string_count = strings;
    candidate.panels_per_string = Math.max(...dist, 1);
  }

  // Keep module Wp aligned with AC capacity (within 5 W steps).
  const alignedWp = Math.max(
    250,
    Math.round(((capacityKw * 1000) / Math.max(1, panelCount)) / 5) * 5,
  );
  if (Math.abs(candidate.panel_wp - alignedWp) > 50) {
    candidate.panel_wp = alignedWp;
  }

  // Inverter AC ratings should sum to plant capacity.
  const ratedSum =
    candidate.inverter_count * candidate.inverter_rated_kw;
  if (Math.abs(ratedSum - capacityKw) > capacityKw * 0.15) {
    candidate.inverter_rated_kw =
      Math.round((capacityKw / candidate.inverter_count) * 10) / 10;
  }

  return candidate;
}

export function totalMpptCount(equipment: StationEquipment): number {
  return equipment.inverter_count * equipment.mppt_per_inverter;
}
