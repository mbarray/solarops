/**
 * Dedicated directory database — stations & users CRUD.
 *
 * This is the authoritative store for the admin directory on Vercel.
 * Backed by a private Vercel Blob JSON document (`directory/db.json`),
 * not by ephemeral serverless SQLite and not by the ops assignments blob.
 *
 * Until Neon/Postgres is provisioned, Blob *is* the dedicated directory DB.
 * See docs/SOLAROPS_APPLICATION.md § Dedicated directory database.
 */

import type {
  Role,
  Station,
  StationEquipment,
  StationStatus,
  User,
} from "@/types";
import {
  createStationRecord,
  createUserRecord,
  deleteStationRecord,
  deleteUserRecord,
  ensureDirectoryLoaded,
  getCachedDirectory,
  updateStationRecord,
  updateUserRecord,
  withDirectoryState,
  type DirectoryState,
} from "@/lib/db/directory";

export type {
  DirectoryState,
} from "@/lib/db/directory";

export {
  DIRECTORY_DB_PATH,
  DIRECTORY_DB_LEGACY_PATH,
  ensureDirectoryLoaded,
  getCachedDirectory,
  loadDirectoryState,
  patchStationLiveMetrics,
  refreshDirectoryLiveStatuses,
  withDirectoryState,
  syncCanonicalStations,
  buildDirectoryFromSqlite,
  syncDirectoryToSqlite,
} from "@/lib/db/directory";

function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// ── Stations ───────────────────────────────────────────────────────────────

export async function listStations(): Promise<Station[]> {
  const state = await ensureDirectoryLoaded();
  return toPlain(
    [...state.stations].sort((a, b) => a.name.localeCompare(b.name, "en")),
  );
}

export async function getStation(id: number): Promise<Station | null> {
  const state = await ensureDirectoryLoaded();
  const found = state.stations.find((s) => Number(s.id) === Number(id));
  return found ? toPlain(found) : null;
}

export type StationWriteInput = {
  name: string;
  location: string;
  capacity_kw: number;
  panel_count: number;
  latitude?: number | null;
  longitude?: number | null;
  status?: StationStatus;
  equipment?: Partial<StationEquipment> | null;
  lookup_name?: string;
};

export async function createStation(
  input: StationWriteInput,
): Promise<Station> {
  return withDirectoryState(createStationRecord(input));
}

export async function updateStation(
  id: number,
  input: StationWriteInput,
): Promise<Station | null> {
  return withDirectoryState(updateStationRecord(id, input));
}

export async function deleteStation(
  id: number,
  opts?: { name?: string },
): Promise<boolean> {
  return withDirectoryState(deleteStationRecord(id, opts));
}

// ── Users ──────────────────────────────────────────────────────────────────

export async function listUsers(): Promise<User[]> {
  const state = await ensureDirectoryLoaded();
  return toPlain(
    [...state.users].sort((a, b) => a.name.localeCompare(b.name, "en")),
  );
}

/** Technician picker options for alerts / maintenance / tasks UIs. */
export async function listTechnicianOptions(): Promise<Array<{ name: string }>> {
  const users = await listUsers();
  return users
    .filter((u) => u.role === "technician")
    .map((u) => ({ name: u.name }));
}

export async function getUser(id: number): Promise<User | null> {
  const state = await ensureDirectoryLoaded();
  const found = state.users.find((u) => Number(u.id) === Number(id));
  return found ? toPlain(found) : null;
}

export type UserCreateInput = {
  name: string;
  email: string;
  role: Role;
  password_hash: string;
};

export type UserUpdateInput = {
  name: string;
  email: string;
  role?: Role;
  password_hash?: string;
  lookup_email?: string;
};

export async function createUser(input: UserCreateInput): Promise<User> {
  return withDirectoryState(createUserRecord(input));
}

export async function updateUser(
  id: number,
  input: UserUpdateInput,
): Promise<User | null> {
  return withDirectoryState(updateUserRecord(id, input));
}

export async function deleteUser(
  id: number,
  opts?: { actorId?: number; email?: string },
): Promise<boolean> {
  return withDirectoryState(deleteUserRecord(id, opts));
}

/** Snapshot of the full directory document (stations + users + id counters). */
export async function getDirectorySnapshot(): Promise<DirectoryState> {
  return ensureDirectoryLoaded();
}
