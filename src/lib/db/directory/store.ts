import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { normalizeEquipment } from "@/lib/solar/equipment";
import { ensurePlantHardware } from "@/lib/solar/plant-hardware";
import { resolveDynamicStationOps } from "@/lib/solar/station-ops";
import type { Role, Station, StationStatus } from "@/types";
import type { PlantHardware } from "@/types/plant-hardware";
import { syncCanonicalStations } from "./canonical";
import {
  buildDirectoryFromSqlite,
  syncDirectoryToSqlite,
} from "./sqlite-mirror";
import type {
  DirectoryState,
  LoadedDirectory,
  NormalizedDirectory,
} from "./types";

/** Dedicated directory DB blob (stations + users only — not ops). */
export const DIRECTORY_DB_PATH = "directory/db.json";
/** Pre-refactor path; still read for one-time migration. */
export const DIRECTORY_DB_LEGACY_PATH = "ops/directory.json";

const MAX_SAVE_ATTEMPTS = 8;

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

async function readBlobAt(pathname: string): Promise<LoadedDirectory | null> {
  const result = await get(pathname, {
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

/**
 * Load directory DB: prefer dedicated path, fall back to legacy ops path.
 * Legacy loads return etag=undefined so the next write migrates to the new path.
 */
async function readBlob(): Promise<LoadedDirectory | null> {
  const primary = await readBlobAt(DIRECTORY_DB_PATH);
  if (primary) return primary;

  const legacy = await readBlobAt(DIRECTORY_DB_LEGACY_PATH);
  if (!legacy) return null;

  // Force rewrite onto DIRECTORY_DB_PATH (no ifMatch on first migrate write).
  return {
    state: legacy.state,
    etag: undefined,
    hardwareBackfilled: legacy.hardwareBackfilled,
  };
}

async function writeBlob(state: DirectoryState, etag: string | undefined) {
  await put(DIRECTORY_DB_PATH, JSON.stringify(state), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 0,
    ...(etag ? { ifMatch: etag } : {}),
  });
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
