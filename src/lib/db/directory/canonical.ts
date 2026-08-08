import { AGADIR_STATIONS } from "@/lib/geo/agadir";
import { normalizeEquipment } from "@/lib/solar/equipment";
import { ensurePlantHardware } from "@/lib/solar/plant-hardware";
import type { Station } from "@/types";
import type { DirectoryState } from "./types";

/**
 * Keep durable directory aligned with the canonical Albarray "01" fleet:
 * add missing sites, remove every other station.
 */
export function syncCanonicalStations(state: DirectoryState): boolean {
  const canonicalByName = new Map(
    AGADIR_STATIONS.map((s) => [s.name.trim().toLowerCase(), s] as const),
  );
  let changed = false;

  const kept: Station[] = [];
  for (const station of state.stations) {
    const key = station.name.trim().toLowerCase();
    const template = canonicalByName.get(key);
    if (!template) {
      changed = true;
      continue;
    }
    // Refresh geo/location from canonical so map markers stay correct.
    if (
      station.location !== template.location ||
      station.latitude !== template.latitude ||
      station.longitude !== template.longitude ||
      station.capacity_kw !== template.capacity_kw ||
      station.panel_count !== template.panel_count
    ) {
      station.location = template.location;
      station.latitude = template.latitude;
      station.longitude = template.longitude;
      station.capacity_kw = template.capacity_kw;
      station.panel_count = template.panel_count;
      changed = true;
    }
    const prevEquipment = JSON.stringify(station.equipment ?? null);
    station.equipment = normalizeEquipment(
      station.equipment ?? template.equipment,
      station.capacity_kw,
      station.panel_count,
    );
    if (JSON.stringify(station.equipment) !== prevEquipment) {
      changed = true;
    }
    const nextHardware = ensurePlantHardware(station);
    if (
      station.hardware !== nextHardware ||
      station.hardware?.totals.module_count !== station.panel_count
    ) {
      station.hardware = nextHardware;
      changed = true;
    }
    kept.push(station);
    canonicalByName.delete(key);
  }
  state.stations = kept;

  for (const template of canonicalByName.values()) {
    state.stations.push({
      id: state.nextStationId++,
      name: template.name,
      location: template.location,
      capacity_kw: template.capacity_kw,
      status: template.status,
      current_output_kw: 0,
      efficiency: template.efficiency,
      panel_count: template.panel_count,
      commissioned_at: template.commissioned_at,
      last_maintenance_at: template.last_maintenance_at,
      latitude: template.latitude,
      longitude: template.longitude,
      created_at: new Date().toISOString(),
      equipment: normalizeEquipment(
        template.equipment,
        template.capacity_kw,
        template.panel_count,
      ),
    });
    const created = state.stations[state.stations.length - 1]!;
    created.hardware = ensurePlantHardware(created);
    changed = true;
  }

  state.stations.sort((a, b) => a.name.localeCompare(b.name, "en"));
  return changed;
}
