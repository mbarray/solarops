import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import {
  durableBlobConfigured,
  durableStoreConfigured,
  forceLocalBlobFallback,
  isBlobUnavailableError,
} from "@/lib/db/blob-durable";
import {
  readSecondaryDocument,
  secondaryDurableConfigured,
  writeSecondaryDocument,
} from "@/lib/db/secondary-durable";
import { normalizeEquipment } from "@/lib/solar/equipment";
import { ensurePlantHardware } from "@/lib/solar/plant-hardware";
import { resolveDynamicStationOps } from "@/lib/solar/station-ops";
import type { Role, Station, StationStatus } from "@/types";
import type { PlantHardware } from "@/types/plant-hardware";
import { syncCanonicalStations } from "./canonical";
import { syncCanonicalDemoUsers } from "./demo-users-sync";
import { mergeDirectoryMutation, toDurableDirectoryState } from "./merge";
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
/** Secondary durable key (Redis / Edge Config) when Blob is unavailable. */
export const DIRECTORY_REDIS_KEY = "solarops_directory_db";

const MAX_SAVE_ATTEMPTS = 16;

function blobEnabled(): boolean {
  return durableBlobConfigured();
}

function secondaryEnabled(): boolean {
  return secondaryDurableConfigured();
}

function strongEtag(etag: string | undefined): string | undefined {
  if (!etag) return undefined;
  return etag.startsWith("W/") ? etag.slice(2) : etag;
}

async function streamToText(stream: ReadableStream): Promise<string> {
  return new Response(stream).text();
}

let memoryState: DirectoryState | null = null;
/** Secondary store document version for CAS (undefined = missing / first write). */
let secondaryDocVersion: number | undefined;
/** Set when blob load had to synthesize missing plant hardware twins. */
let lastHardwareBackfilled = false;

type LoadedSecondary = LoadedDirectory & {
  digest?: string;
  version?: number;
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
  await put(DIRECTORY_DB_PATH, JSON.stringify(toDurableDirectoryState(state)), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 0,
    ...(etag ? { ifMatch: etag } : {}),
  });
}

async function readSecondary(): Promise<LoadedSecondary | null> {
  const doc = await readSecondaryDocument<DirectoryState>(DIRECTORY_REDIS_KEY);
  if (!doc) {
    secondaryDocVersion = undefined;
    return null;
  }
  if (!doc.payload?.stations || !Array.isArray(doc.payload.users)) {
    throw new Error("Invalid directory secondary payload");
  }
  const normalized = normalizeState(doc.payload);
  secondaryDocVersion = doc.version;
  return {
    state: normalized.state,
    etag: undefined,
    hardwareBackfilled: normalized.hardwareBackfilled,
    digest: doc.digest,
    version: doc.version,
  };
}

async function writeSecondary(
  state: DirectoryState,
  expectedVersion: number | undefined,
  force = false,
  digest?: string,
) {
  const result = await writeSecondaryDocument(
    DIRECTORY_REDIS_KEY,
    toDurableDirectoryState(state),
    expectedVersion,
    { force, digest },
  );
  if (!result.ok) {
    throw new Error("SECONDARY_CAS_CONFLICT");
  }
  secondaryDocVersion = result.version;
}

async function loadFromSecondaryOrSeed(): Promise<DirectoryState> {
  const loaded = await readSecondary();
  if (loaded) {
    memoryState = structuredClone(loaded.state);
    lastHardwareBackfilled = loaded.hardwareBackfilled;
    return memoryState;
  }
  const seeded = buildDirectoryFromSqlite();
  syncCanonicalStations(seeded);
  try {
    await writeSecondary(seeded, undefined);
  } catch (error) {
    console.error("directory secondary seed write failed", error);
  }
  // Create may lose a race with another isolate — never keep a local seed
  // over a document that already exists in the durable store.
  const raced = await readSecondary();
  if (raced) {
    memoryState = structuredClone(raced.state);
    lastHardwareBackfilled = raced.hardwareBackfilled;
    return memoryState;
  }
  memoryState = seeded;
  lastHardwareBackfilled = false;
  return memoryState;
}

export async function loadDirectoryState(): Promise<DirectoryState> {
  if (!durableStoreConfigured()) {
    if (!memoryState) memoryState = buildDirectoryFromSqlite();
    syncCanonicalStations(memoryState);
    return memoryState;
  }

  if (blobEnabled()) {
    try {
      const loaded = await readBlob();
      if (!loaded) {
        const seeded = buildDirectoryFromSqlite();
        syncCanonicalStations(seeded);
        try {
          await writeBlob(seeded, undefined);
        } catch (error) {
          if (isBlobUnavailableError(error)) {
            forceLocalBlobFallback(error);
            if (secondaryEnabled()) return loadFromSecondaryOrSeed();
          } else {
            throw error;
          }
        }
        memoryState = seeded;
        lastHardwareBackfilled = false;
        return memoryState;
      }
      memoryState = structuredClone(loaded.state);
      lastHardwareBackfilled = loaded.hardwareBackfilled;
      return memoryState;
    } catch (error) {
      if (isBlobUnavailableError(error)) {
        forceLocalBlobFallback(error);
        if (secondaryEnabled()) return loadFromSecondaryOrSeed();
      } else if (memoryState) {
        console.error("loadDirectoryState falling back to memory", error);
        return memoryState;
      } else {
        throw error;
      }
      if (!memoryState) {
        memoryState = buildDirectoryFromSqlite();
        syncCanonicalStations(memoryState);
      }
      return memoryState;
    }
  }

  if (secondaryEnabled()) {
    try {
      return await loadFromSecondaryOrSeed();
    } catch (error) {
      console.error(
        "loadDirectoryState secondary failed — using SQLite/demo seed",
        error,
      );
      if (!memoryState) {
        memoryState = buildDirectoryFromSqlite();
        syncCanonicalStations(memoryState);
      }
      return memoryState;
    }
  }

  if (!memoryState) memoryState = buildDirectoryFromSqlite();
  syncCanonicalStations(memoryState);
  return memoryState;
}

export async function ensureDirectoryLoaded(): Promise<DirectoryState> {
  try {
    const state = await loadDirectoryState();
    const emailsBefore = new Set(
      state.users.map((u) => u.email.trim().toLowerCase()),
    );
    const stationNamesBefore = new Set(
      state.stations.map((s) => s.name.trim().toLowerCase()),
    );
    syncCanonicalStations(state);
    syncCanonicalDemoUsers(state);
    lastHardwareBackfilled = false;
    for (const station of state.stations) {
      station.hardware = ensurePlantHardware(station);
    }
    memoryState = state;
    refreshDirectoryLiveStatuses();
    try {
      syncDirectoryToSqlite(state);
    } catch (error) {
      console.error("syncDirectoryToSqlite failed", error);
    }

    // Demo/canonical rows must live in the durable store. Otherwise the admin
    // UI lists in-memory IDs that PATCH/DELETE cannot find on Edge Config.
    const usersAdded = state.users.some(
      (u) => !emailsBefore.has(u.email.trim().toLowerCase()),
    );
    const stationsAdded = state.stations.some(
      (s) => !stationNamesBefore.has(s.name.trim().toLowerCase()),
    );
    if (usersAdded || stationsAdded) {
      try {
        const { secondaryDurableWritable } = await import(
          "@/lib/db/secondary-durable"
        );
        if (!secondaryDurableWritable() && !durableBlobConfigured()) {
          console.error(
            "Skipping canonical directory persist — no writable durable store (Edge Config quota / no Redis)",
          );
        } else {
          await withDirectoryState((draft) => {
            syncCanonicalStations(draft);
            syncCanonicalDemoUsers(draft);
          });
        }
      } catch (error) {
        console.error("persist canonical directory sync failed", error);
      }
    }

    return memoryState ?? state;
  } catch (error) {
    console.error("ensureDirectoryLoaded hard fallback", error);
    if (!memoryState) {
      memoryState = buildDirectoryFromSqlite();
      syncCanonicalStations(memoryState);
      syncCanonicalDemoUsers(memoryState);
    }
    return memoryState;
  }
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

function resolveMutatorResult<T>(result: T, state: DirectoryState): T {
  if (!result || typeof result !== "object") return result;
  const record = result as Record<string, unknown>;
  if (typeof record.email === "string" && "role" in record) {
    const found = state.users.find(
      (u) => u.email === String(record.email).toLowerCase(),
    );
    return (found as T) ?? result;
  }
  if (typeof record.name === "string" && "panel_count" in record) {
    const found = state.stations.find((s) => s.name === record.name);
    return (found as T) ?? result;
  }
  return result;
}

export async function withDirectoryState<T>(
  mutator: (state: DirectoryState) => T,
): Promise<T> {
  if (!durableStoreConfigured()) {
    if (!memoryState) memoryState = buildDirectoryFromSqlite();
    const draft = structuredClone(memoryState);
    const result = mutator(draft);
    memoryState = draft;
    syncDirectoryToSqlite(draft);
    return result;
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < MAX_SAVE_ATTEMPTS; attempt++) {
    let base: DirectoryState;
    let etag: string | undefined;
    let secondaryVersion: number | undefined;
    let secondaryDigest: string | undefined;
    let usingSecondary = false;

    if (blobEnabled()) {
      try {
        const loaded = await readBlob();
        base = loaded?.state ?? buildDirectoryFromSqlite();
        etag = loaded?.etag;
      } catch (error) {
        if (isBlobUnavailableError(error)) {
          forceLocalBlobFallback(error);
          if (secondaryEnabled()) {
            const loaded = await readSecondary();
            base = loaded?.state ?? buildDirectoryFromSqlite();
            secondaryVersion = loaded?.version;
            secondaryDigest = loaded?.digest;
            usingSecondary = true;
          } else {
            throw new Error(
              "Directory durable store unavailable (Blob down, no secondary)",
            );
          }
        } else {
          throw error;
        }
      }
    } else if (secondaryEnabled()) {
      const loaded = await readSecondary();
      base = loaded?.state ?? buildDirectoryFromSqlite();
      secondaryVersion = loaded?.version;
      secondaryDigest = loaded?.digest;
      usingSecondary = true;
    } else {
      throw new Error("Directory durable store is not configured");
    }

    const draft = structuredClone(base!);
    const result = mutator(draft);

    // Re-read immediately before write; merge if another isolate won the race.
    let toWrite = draft;
    if (usingSecondary) {
      const latest = await readSecondary();
      if (latest) {
        if (
          secondaryVersion == null ||
          latest.version == null ||
          latest.version !== secondaryVersion
        ) {
          toWrite = mergeDirectoryMutation(base!, draft, latest.state);
          secondaryVersion = latest.version;
          secondaryDigest = latest.digest;
          base = latest.state;
        }
      }
    }

    try {
      if (blobEnabled() && !usingSecondary) {
        // Never drop If-Match — blind overwrites lose concurrent creates.
        await writeBlob(toWrite, etag);
      } else if (secondaryEnabled()) {
        // Never force-write: Edge Config / Redis must win via CAS + merge retry.
        await writeSecondary(toWrite, secondaryVersion, false, secondaryDigest);
      }
      // Re-hydrate hardware in the in-memory view after durable strip/write.
      for (const station of toWrite.stations) {
        station.hardware = ensurePlantHardware(station);
      }
      memoryState = toWrite;
      syncDirectoryToSqlite(toWrite);
      return resolveMutatorResult(result, toWrite);
    } catch (error) {
      lastError = error;
      if (error instanceof BlobPreconditionFailedError) {
        await new Promise((r) =>
          setTimeout(r, 30 * (attempt + 1) + Math.floor(Math.random() * 40)),
        );
        continue;
      }
      if (
        error instanceof Error &&
        error.message === "SECONDARY_CAS_CONFLICT"
      ) {
        await new Promise((r) =>
          setTimeout(r, 30 * (attempt + 1) + Math.floor(Math.random() * 40)),
        );
        continue;
      }
      if (isBlobUnavailableError(error)) {
        forceLocalBlobFallback(error);
        if (secondaryEnabled()) {
          // Fall through to secondary path on next attempt (blob forced local).
          continue;
        }
        throw new Error(
          "Directory durable store unavailable (Blob down, no secondary)",
        );
      }
      throw error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Could not save directory after conflicts");
}
