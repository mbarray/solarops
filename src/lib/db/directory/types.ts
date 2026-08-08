import type { Station, User } from "@/types";

/**
 * Durable directory document (stations + users).
 * Authoritative on Vercel via Blob path `directory/db.json`
 * (legacy: `ops/directory.json`). Not mixed with ops or telemetry SQLite.
 */
export type DirectoryState = {
  version: 1;
  stations: Station[];
  users: User[];
  nextStationId: number;
  nextUserId: number;
};

export type LoadedDirectory = {
  state: DirectoryState;
  etag: string | undefined;
  hardwareBackfilled: boolean;
};

export type NormalizedDirectory = {
  state: DirectoryState;
  /** True when hardware twins were generated because rows lacked them. */
  hardwareBackfilled: boolean;
};
