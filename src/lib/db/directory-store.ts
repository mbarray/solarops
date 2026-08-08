/**
 * @deprecated Import from `@/lib/db/directory-db` (CRUD) or `@/lib/db/directory`
 * (internals). This file re-exports for backward compatibility.
 */
export {
  buildDirectoryFromSqlite,
  createStationRecord,
  createUserRecord,
  deleteStationRecord,
  deleteUserRecord,
  ensureDirectoryLoaded,
  getCachedDirectory,
  loadDirectoryState,
  patchStationLiveMetrics,
  refreshDirectoryLiveStatuses,
  syncCanonicalStations,
  syncDirectoryToSqlite,
  updateStationRecord,
  updateUserRecord,
  withDirectoryState,
  type DirectoryState,
} from "@/lib/db/directory";
