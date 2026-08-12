/**
 * Dedicated directory database internals.
 *
 * Production durability: Vercel Blob JSON document (see `DIRECTORY_DB_PATH`).
 * SQLite is only a local/ephemeral mirror for telemetry FKs — never the
 * authoritative stations/users store on Vercel.
 */

export type { DirectoryState, LoadedDirectory, NormalizedDirectory } from "./types";

export {
  DIRECTORY_DB_PATH,
  DIRECTORY_DB_LEGACY_PATH,
  ensureDirectoryLoaded,
  getCachedDirectory,
  loadDirectoryState,
  patchStationLiveMetrics,
  refreshDirectoryLiveStatuses,
  withDirectoryState,
} from "./store";

export { syncCanonicalStations } from "./canonical";
export { syncCanonicalDemoUsers } from "./demo-users-sync";
export {
  buildDirectoryFromSqlite,
  syncDirectoryToSqlite,
} from "./sqlite-mirror";
export {
  createStationRecord,
  createUserRecord,
  deleteStationRecord,
  deleteUserRecord,
  updateStationRecord,
  updateUserRecord,
} from "./records";
