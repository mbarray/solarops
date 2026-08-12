import { AGADIR_STATIONS } from "@/lib/geo/agadir";
import { normalizeEquipment } from "@/lib/solar/equipment";
import { ensurePlantHardware } from "@/lib/solar/plant-hardware";
import type { DirectoryState } from "./types";

/**
 * Ensure the Albarray "01" fleet exists after empty/corrupt recovery.
 *
 * Never overwrite admin edits (name/location/capacity/equipment). Missing
 * canonical stations are only inserted when the directory has no stations
 * yet, or when none of the canonical names are present — so deliberate
 * deletes and field edits stick across logout/login.
 */
export function syncCanonicalStations(state: DirectoryState): boolean {
  const canonicalByName = new Map(
    AGADIR_STATIONS.map((s) => [s.name.trim().toLowerCase(), s] as const),
  );
  let changed = false;

  const presentCanonical = new Set<string>();
  for (const station of state.stations) {
    const key = station.name.trim().toLowerCase();
    if (!canonicalByName.has(key)) continue;
    presentCanonical.add(key);
    // Hardware twins are ephemeral — refresh in memory only.
    station.hardware = ensurePlantHardware(station);
  }

  const shouldSeedMissing =
    state.stations.length === 0 || presentCanonical.size === 0;

  if (!shouldSeedMissing) {
    return changed;
  }

  for (const template of AGADIR_STATIONS) {
    const key = template.name.trim().toLowerCase();
    if (presentCanonical.has(key)) continue;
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

  if (changed) {
    state.stations.sort((a, b) => a.name.localeCompare(b.name, "en"));
  }
  return changed;
}

/** Restore any missing canonical plants (admin recovery / first seed). */
export function seedMissingCanonicalStations(state: DirectoryState): boolean {
  const existing = new Set(
    state.stations.map((s) => s.name.trim().toLowerCase()),
  );
  let changed = false;
  for (const template of AGADIR_STATIONS) {
    const key = template.name.trim().toLowerCase();
    if (existing.has(key)) continue;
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
    existing.add(key);
    changed = true;
  }
  if (changed) {
    state.stations.sort((a, b) => a.name.localeCompare(b.name, "en"));
  }
  return changed;
}
