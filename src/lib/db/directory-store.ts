import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { AGADIR_STATIONS } from "@/lib/geo/agadir";
import { getDb } from "@/lib/db/index";
import { normalizeEquipment } from "@/lib/solar/equipment";
import { ensurePlantHardware } from "@/lib/solar/plant-hardware";
import { resolveDynamicStationOps } from "@/lib/solar/station-ops";
import type {
  Role,
  Station,
  StationEquipment,
  StationStatus,
  User,
} from "@/types";
import type { PlantHardware } from "@/types/plant-hardware";

const DIRECTORY_PATH = "ops/directory.json";
const MAX_SAVE_ATTEMPTS = 8;

export type DirectoryState = {
  version: 1;
  stations: Station[];
  users: User[];
  nextStationId: number;
  nextUserId: number;
};

type LoadedDirectory = {
  state: DirectoryState;
  etag: string | undefined;
  hardwareBackfilled: boolean;
};

function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function durableEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function strongEtag(etag: string | undefined): string | undefined {
  if (!etag) return undefined;
  return etag.startsWith("W/") ? etag.slice(2) : etag;
}

async function streamToText(stream: ReadableStream): Promise<string> {
  return new Response(stream).text();
}

let memoryState: DirectoryState | null = null;
/** Set when blob load had to synthesize missing plant hardware twins. */
let lastHardwareBackfilled = false;

type NormalizedDirectory = {
  state: DirectoryState;
  /** True when hardware twins were generated because blob rows lacked them. */
  hardwareBackfilled: boolean;
};

function normalizeState(parsed: DirectoryState): NormalizedDirectory {
  let hardwareBackfilled = false;
  const stations = (parsed.stations ?? []).map((s) => {
    const capacity_kw = Number(s.capacity_kw);
    const panel_count = Number(s.panel_count);
    const equipment = normalizeEquipment(
      s.equipment,
      capacity_kw,
      panel_count,
    );
    const hadHardware = Boolean(s.hardware);
    const base: Station = {
      ...s,
      id: Number(s.id),
      capacity_kw,
      current_output_kw: Number(s.current_output_kw),
      efficiency: Number(s.efficiency),
      panel_count,
      latitude: s.latitude == null ? null : Number(s.latitude),
      longitude: s.longitude == null ? null : Number(s.longitude),
      equipment,
      hardware: (s.hardware as PlantHardware | null | undefined) ?? null,
    };
    const hardware = ensurePlantHardware(base);
    if (!hadHardware || hardware !== base.hardware) {
      hardwareBackfilled = true;
    }
    return {
      ...base,
      hardware,
    };
  });
  return {
    state: {
      version: 1,
      stations,
      users: (parsed.users ?? []).map((u) => ({
        ...u,
        id: Number(u.id),
        email: String(u.email).toLowerCase(),
        role: u.role as Role,
      })),
      nextStationId: Number(parsed.nextStationId) || 1,
      nextUserId: Number(parsed.nextUserId) || 1,
    },
    hardwareBackfilled,
  };
}

export function buildDirectoryFromSqlite(): DirectoryState {
  const db = getDb();
  const stations = toPlain(
    db.prepare("SELECT * FROM stations ORDER BY id ASC").all() as Station[],
  ).map((s) => {
    const id = Number(s.id);
    const equipmentRow = db
      .prepare("SELECT * FROM station_equipment WHERE station_id = ?")
      .get(id) as
      | (StationEquipment & { station_id: number })
      | undefined;
    const { station_id: _sid, ...equipmentFields } = equipmentRow ?? {
      station_id: id,
    };
    const station: Station = {
      ...s,
      id,
      equipment: normalizeEquipment(
        equipmentRow ? equipmentFields : null,
        Number(s.capacity_kw),
        Number(s.panel_count),
      ),
    };
    station.hardware = ensurePlantHardware(station);
    return station;
  });
  const users = toPlain(
    db.prepare("SELECT * FROM users ORDER BY id ASC").all() as User[],
  ).map((u) => ({ ...u, id: Number(u.id) }));

  const maxStation = stations.reduce((m, s) => Math.max(m, s.id), 0);
  const maxUser = users.reduce((m, u) => Math.max(m, u.id), 0);

  return {
    version: 1,
    stations,
    users,
    nextStationId: maxStation + 1,
    nextUserId: maxUser + 1,
  };
}

/** Upsert durable directory into local SQLite (keeps readings; removes deleted rows). */
export function syncDirectoryToSqlite(state: DirectoryState): void {
  const db = getDb();
  const stationIds = new Set(state.stations.map((s) => Number(s.id)));
  const userIds = new Set(state.users.map((u) => Number(u.id)));

  const existingStations = db
    .prepare("SELECT id FROM stations")
    .all() as Array<{ id: number }>;
  for (const row of existingStations) {
    if (stationIds.has(Number(row.id))) continue;
    db.prepare("DELETE FROM readings WHERE station_id = ?").run(row.id);
    db.prepare("DELETE FROM alerts WHERE station_id = ?").run(row.id);
    db.prepare(
      "DELETE FROM technician_tasks WHERE ticket_id IN (SELECT id FROM maintenance_tickets WHERE station_id = ?)",
    ).run(row.id);
    db.prepare("DELETE FROM maintenance_tickets WHERE station_id = ?").run(
      row.id,
    );
    db.prepare("DELETE FROM station_solar_config WHERE station_id = ?").run(
      row.id,
    );
    db.prepare("DELETE FROM station_equipment WHERE station_id = ?").run(
      row.id,
    );
    db.prepare("DELETE FROM stations WHERE id = ?").run(row.id);
  }

  const upsertStation = db.prepare(`
    INSERT INTO stations (
      id, name, location, capacity_kw, status, current_output_kw, efficiency,
      panel_count, commissioned_at, last_maintenance_at, latitude, longitude, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      location = excluded.location,
      capacity_kw = excluded.capacity_kw,
      status = excluded.status,
      current_output_kw = excluded.current_output_kw,
      efficiency = excluded.efficiency,
      panel_count = excluded.panel_count,
      commissioned_at = excluded.commissioned_at,
      last_maintenance_at = excluded.last_maintenance_at,
      latitude = excluded.latitude,
      longitude = excluded.longitude
  `);

  for (const s of state.stations) {
    upsertStation.run(
      s.id,
      s.name,
      s.location,
      s.capacity_kw,
      s.status,
      s.current_output_kw,
      s.efficiency,
      s.panel_count,
      s.commissioned_at,
      s.last_maintenance_at,
      s.latitude,
      s.longitude,
      s.created_at,
    );
    db.prepare(
      `INSERT OR IGNORE INTO station_solar_config (
        station_id, tilt_deg, azimuth_deg, module_efficiency, performance_ratio,
        tracking_type, soiling_loss_pct, inverter_loss_pct, degradation_pct, health_factor
      ) VALUES (?, 30, 180, 0.21, 0.82, 'fixed', 3, 2.5, 3, 0.85)`,
    ).run(s.id);

    const equipment = normalizeEquipment(
      s.equipment,
      s.capacity_kw,
      s.panel_count,
    );
    db.prepare(
      `INSERT INTO station_equipment (
        station_id, panel_wp, panels_per_string, string_count,
        inverter_count, mppt_per_inverter, inverter_rated_kw
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(station_id) DO UPDATE SET
        panel_wp = excluded.panel_wp,
        panels_per_string = excluded.panels_per_string,
        string_count = excluded.string_count,
        inverter_count = excluded.inverter_count,
        mppt_per_inverter = excluded.mppt_per_inverter,
        inverter_rated_kw = excluded.inverter_rated_kw`,
    ).run(
      s.id,
      equipment.panel_wp,
      equipment.panels_per_string,
      equipment.string_count,
      equipment.inverter_count,
      equipment.mppt_per_inverter,
      equipment.inverter_rated_kw,
    );
  }

  const existingUsers = db
    .prepare("SELECT id FROM users")
    .all() as Array<{ id: number }>;
  for (const row of existingUsers) {
    if (!userIds.has(Number(row.id))) {
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(row.id);
      db.prepare("DELETE FROM users WHERE id = ?").run(row.id);
    }
  }

  const upsertUser = db.prepare(`
    INSERT INTO users (id, email, password_hash, name, role, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      email = excluded.email,
      password_hash = excluded.password_hash,
      name = excluded.name,
      role = excluded.role
  `);
  for (const u of state.users) {
    upsertUser.run(
      u.id,
      u.email,
      u.password_hash,
      u.name,
      u.role,
      u.created_at,
    );
  }
}

async function readBlob(): Promise<LoadedDirectory | null> {
  const result = await get(DIRECTORY_PATH, {
    access: "private",
    useCache: false,
  });
  if (!result) return null;
  if (result.statusCode !== 200 || !result.stream) {
    throw new Error(`Unexpected blob status ${result.statusCode}`);
  }
  const text = await streamToText(result.stream);
  const parsed = JSON.parse(text) as DirectoryState;
  if (!parsed?.stations || !Array.isArray(parsed.users)) {
    throw new Error("Invalid directory blob payload");
  }
  const normalized = normalizeState(parsed);
  return {
    state: normalized.state,
    etag: strongEtag(result.blob.etag),
    hardwareBackfilled: normalized.hardwareBackfilled,
  };
}

async function writeBlob(state: DirectoryState, etag: string | undefined) {
  await put(DIRECTORY_PATH, JSON.stringify(state), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 0,
    ...(etag ? { ifMatch: etag } : {}),
  });
}

/**
 * Keep durable directory aligned with the canonical "01" fleet:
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

export async function loadDirectoryState(): Promise<DirectoryState> {
  if (!durableEnabled()) {
    if (!memoryState) memoryState = buildDirectoryFromSqlite();
    syncCanonicalStations(memoryState);
    return memoryState;
  }

  try {
    const loaded = await readBlob();
    if (!loaded) {
      const seeded = buildDirectoryFromSqlite();
      syncCanonicalStations(seeded);
      await writeBlob(seeded, undefined);
      memoryState = seeded;
      lastHardwareBackfilled = false;
      return memoryState;
    }
    memoryState = structuredClone(loaded.state);
    lastHardwareBackfilled = loaded.hardwareBackfilled;
    return memoryState;
  } catch (error) {
    if (memoryState) {
      console.error("loadDirectoryState falling back to memory", error);
      return memoryState;
    }
    throw error;
  }
}

export async function ensureDirectoryLoaded(): Promise<DirectoryState> {
  const state = await loadDirectoryState();
  const canonicalChanged = syncCanonicalStations(structuredClone(state));
  if (canonicalChanged || lastHardwareBackfilled) {
    await withDirectoryState((draft) => {
      syncCanonicalStations(draft);
      for (const station of draft.stations) {
        station.hardware = ensurePlantHardware(station);
      }
    });
    lastHardwareBackfilled = false;
  }
  const ready = memoryState ?? (await loadDirectoryState());
  refreshDirectoryLiveStatuses();
  try {
    syncDirectoryToSqlite(ready);
  } catch (error) {
    console.error("syncDirectoryToSqlite failed", error);
  }
  return ready;
}

export function getCachedDirectory(): DirectoryState | null {
  return memoryState;
}

/** Update live metrics in the in-memory directory (same request/isolate). */
export function patchStationLiveMetrics(
  id: number,
  patch: {
    status?: StationStatus;
    current_output_kw?: number;
    efficiency?: number;
  },
): void {
  if (!memoryState) return;
  const station = memoryState.stations.find((s) => Number(s.id) === Number(id));
  if (!station) return;
  if (patch.status !== undefined) station.status = patch.status;
  if (patch.current_output_kw !== undefined) {
    station.current_output_kw = patch.current_output_kw;
  }
  if (patch.efficiency !== undefined) station.efficiency = patch.efficiency;
}

/** Apply time-based ops status so SSR/map never show permanently stuck plants. */
export function refreshDirectoryLiveStatuses(cloudCoverPct = 20): void {
  if (!memoryState) return;
  const now = new Date();
  for (const station of memoryState.stations) {
    const ops = resolveDynamicStationOps(station, now, cloudCoverPct);
    station.status = ops.status;
    if (ops.status === "offline" || ops.status === "maintenance") {
      station.current_output_kw = 0;
      station.efficiency = 0;
    }
  }
}

export async function withDirectoryState<T>(
  mutator: (state: DirectoryState) => T,
): Promise<T> {
  if (!durableEnabled()) {
    if (!memoryState) memoryState = buildDirectoryFromSqlite();
    const draft = structuredClone(memoryState);
    const result = mutator(draft);
    memoryState = draft;
    syncDirectoryToSqlite(draft);
    return result;
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < MAX_SAVE_ATTEMPTS; attempt++) {
    const loaded = await readBlob();
    const base = loaded?.state ?? buildDirectoryFromSqlite();
    const etag = loaded?.etag;
    const draft = structuredClone(base);
    const result = mutator(draft);

    try {
      const useEtag = attempt < MAX_SAVE_ATTEMPTS - 1 ? etag : undefined;
      await writeBlob(draft, useEtag);
      memoryState = draft;
      syncDirectoryToSqlite(draft);
      return result;
    } catch (error) {
      lastError = error;
      if (error instanceof BlobPreconditionFailedError) {
        await new Promise((r) => setTimeout(r, 40 * (attempt + 1)));
        continue;
      }
      throw error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Could not save directory after conflicts");
}

export function createStationRecord(input: {
  name: string;
  location: string;
  capacity_kw: number;
  panel_count: number;
  latitude?: number | null;
  longitude?: number | null;
  status?: StationStatus;
  equipment?: Partial<StationEquipment> | null;
}): (state: DirectoryState) => Station {
  return (state) => {
    const capacity_kw = Number(input.capacity_kw);
    const panel_count = Number(input.panel_count);
    const station: Station = {
      id: state.nextStationId++,
      name: input.name.trim(),
      location: input.location.trim(),
      capacity_kw,
      status: input.status ?? "online",
      current_output_kw: 0,
      efficiency: 85,
      panel_count,
      commissioned_at: new Date().toISOString().slice(0, 10),
      last_maintenance_at: null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      created_at: new Date().toISOString(),
      equipment: normalizeEquipment(
        input.equipment,
        capacity_kw,
        panel_count,
      ),
    };
    station.hardware = ensurePlantHardware(station);
    state.stations.push(station);
    return station;
  };
}

export function updateStationRecord(
  id: number,
  input: {
    name: string;
    location: string;
    capacity_kw: number;
    panel_count: number;
    latitude?: number | null;
    longitude?: number | null;
    status?: StationStatus;
    equipment?: Partial<StationEquipment> | null;
  },
): (state: DirectoryState) => Station | null {
  return (state) => {
    const station = state.stations.find((s) => Number(s.id) === Number(id));
    if (!station) return null;
    station.name = input.name.trim();
    station.location = input.location.trim();
    station.capacity_kw = Number(input.capacity_kw);
    station.panel_count = Number(input.panel_count);
    if (input.latitude !== undefined) station.latitude = input.latitude;
    if (input.longitude !== undefined) station.longitude = input.longitude;
    if (input.status) station.status = input.status;
    if (input.equipment !== undefined) {
      station.equipment = normalizeEquipment(
        input.equipment,
        station.capacity_kw,
        station.panel_count,
      );
    } else {
      station.equipment = normalizeEquipment(
        station.equipment,
        station.capacity_kw,
        station.panel_count,
      );
    }
    station.hardware = ensurePlantHardware(station);
    return station;
  };
}

export function deleteStationRecord(id: number): (state: DirectoryState) => boolean {
  return (state) => {
    const before = state.stations.length;
    state.stations = state.stations.filter((s) => Number(s.id) !== Number(id));
    return state.stations.length < before;
  };
}

export function createUserRecord(input: {
  name: string;
  email: string;
  role: Role;
  password_hash: string;
}): (state: DirectoryState) => User {
  return (state) => {
    const email = input.email.trim().toLowerCase();
    if (state.users.some((u) => u.email === email)) {
      throw new Error("Email already exists");
    }
    const user: User = {
      id: state.nextUserId++,
      email,
      name: input.name.trim(),
      role: input.role,
      password_hash: input.password_hash,
      created_at: new Date().toISOString(),
    };
    state.users.push(user);
    return user;
  };
}

export function updateUserRecord(
  id: number,
  input: {
    name: string;
    email: string;
    role?: Role;
    password_hash?: string;
  },
): (state: DirectoryState) => User | null {
  return (state) => {
    const user = state.users.find((u) => Number(u.id) === Number(id));
    if (!user) return null;
    const email = input.email.trim().toLowerCase();
    if (
      state.users.some(
        (u) => u.email === email && Number(u.id) !== Number(id),
      )
    ) {
      throw new Error("Email already exists");
    }
    if (
      input.role &&
      input.role !== "admin" &&
      user.role === "admin"
    ) {
      const admins = state.users.filter((u) => u.role === "admin");
      if (admins.length <= 1) {
        throw new Error("Cannot demote the last admin");
      }
    }
    user.name = input.name.trim();
    user.email = email;
    if (input.role) user.role = input.role;
    if (input.password_hash) user.password_hash = input.password_hash;
    return user;
  };
}

export function deleteUserRecord(
  id: number,
  opts?: { actorId?: number },
): (state: DirectoryState) => boolean {
  return (state) => {
    const user = state.users.find((u) => Number(u.id) === Number(id));
    if (!user) return false;
    if (opts?.actorId && Number(opts.actorId) === Number(id)) {
      throw new Error("Cannot delete your own account");
    }
    if (user.role === "admin") {
      const admins = state.users.filter((u) => u.role === "admin");
      if (admins.length <= 1) {
        throw new Error("Cannot delete the last admin");
      }
    }
    state.users = state.users.filter((u) => Number(u.id) !== Number(id));
    return true;
  };
}
