import type { Station, User } from "@/types";
import type { DirectoryState } from "./types";

function stationKey(station: Pick<Station, "name">): string {
  return station.name.trim().toLowerCase();
}

function userKey(user: Pick<User, "email">): string {
  return user.email.trim().toLowerCase();
}

function durableStation(station: Station): Omit<Station, "hardware"> {
  const { hardware: _hardware, ...rest } = station;
  return rest;
}

function sameStation(a: Station, b: Station): boolean {
  return JSON.stringify(durableStation(a)) === JSON.stringify(durableStation(b));
}

function sameUser(a: User, b: User): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function nextFreeId(used: Set<number>, ...hints: number[]): number {
  let nextId = Math.max(0, ...used, ...hints);
  while (used.has(nextId)) nextId += 1;
  return nextId;
}

/**
 * Merge a local mutation (derived from `base`) onto the latest `remote`
 * document so concurrent creates/updates are not lost on Edge Config CAS
 * retries / force writes.
 */
export function mergeDirectoryMutation(
  base: DirectoryState,
  local: DirectoryState,
  remote: DirectoryState,
): DirectoryState {
  const baseStations = new Map(
    base.stations.map((s) => [Number(s.id), s] as const),
  );
  const localStations = new Map(
    local.stations.map((s) => [Number(s.id), s] as const),
  );
  const baseUsers = new Map(base.users.map((u) => [Number(u.id), u] as const));
  const localUsers = new Map(
    local.users.map((u) => [Number(u.id), u] as const),
  );

  const deletedStationIds = new Set(
    [...baseStations.keys()].filter((id) => !localStations.has(id)),
  );
  const deletedUserIds = new Set(
    [...baseUsers.keys()].filter((id) => !localUsers.has(id)),
  );

  const stationsById = new Map<number, Station>();
  for (const station of remote.stations) {
    const id = Number(station.id);
    if (deletedStationIds.has(id)) continue;
    const baseStation = baseStations.get(id);
    const localStation = localStations.get(id);
    if (
      localStation &&
      baseStation &&
      !sameStation(localStation, baseStation)
    ) {
      stationsById.set(id, structuredClone(localStation));
    } else {
      stationsById.set(id, structuredClone(station));
    }
  }

  for (const station of local.stations) {
    const id = Number(station.id);
    if (baseStations.has(id)) continue; // updates already applied above

    const nameConflict = [...stationsById.values()].find(
      (s) => stationKey(s) === stationKey(station),
    );
    if (nameConflict) {
      stationsById.set(
        Number(nameConflict.id),
        structuredClone({ ...station, id: Number(nameConflict.id) }),
      );
      continue;
    }

    if (stationsById.has(id)) {
      const remapped = nextFreeId(
        new Set(stationsById.keys()),
        remote.nextStationId,
        local.nextStationId,
        base.nextStationId,
      );
      stationsById.set(remapped, structuredClone({ ...station, id: remapped }));
      continue;
    }

    stationsById.set(id, structuredClone(station));
  }

  const usersById = new Map<number, User>();
  for (const user of remote.users) {
    const id = Number(user.id);
    if (deletedUserIds.has(id)) continue;
    const baseUser = baseUsers.get(id);
    const localUser = localUsers.get(id);
    if (localUser && baseUser && !sameUser(localUser, baseUser)) {
      usersById.set(id, structuredClone(localUser));
    } else {
      usersById.set(id, structuredClone(user));
    }
  }

  for (const user of local.users) {
    const id = Number(user.id);
    const email = userKey(user);
    const existingByEmail = [...usersById.values()].find(
      (u) => userKey(u) === email,
    );
    if (existingByEmail) {
      const existingId = Number(existingByEmail.id);
      const baseUser = baseUsers.get(existingId);
      const localUser = localUsers.get(id) ?? user;
      if (!baseUser || !sameUser(localUser, baseUser)) {
        usersById.set(existingId, structuredClone({ ...localUser, id: existingId }));
      }
      continue;
    }
    if (baseUsers.has(id)) continue;

    if (usersById.has(id)) {
      const remapped = nextFreeId(
        new Set(usersById.keys()),
        remote.nextUserId,
        local.nextUserId,
        base.nextUserId,
      );
      usersById.set(remapped, structuredClone({ ...user, id: remapped }));
      continue;
    }

    usersById.set(id, structuredClone(user));
  }

  const stations = [...stationsById.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "en"),
  );
  const users = [...usersById.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "en"),
  );

  const maxStationId = stations.reduce((m, s) => Math.max(m, Number(s.id)), 0);
  const maxUserId = users.reduce((m, u) => Math.max(m, Number(u.id)), 0);

  return {
    version: 1,
    stations,
    users,
    nextStationId: Math.max(
      remote.nextStationId,
      local.nextStationId,
      base.nextStationId,
      maxStationId + 1,
    ),
    nextUserId: Math.max(
      remote.nextUserId,
      local.nextUserId,
      base.nextUserId,
      maxUserId + 1,
    ),
  };
}

/** Persistable document — hardware twins are regenerated on load. */
export function toDurableDirectoryState(state: DirectoryState): DirectoryState {
  return {
    version: 1,
    nextStationId: state.nextStationId,
    nextUserId: state.nextUserId,
    users: state.users.map((u) => ({ ...u })),
    stations: state.stations.map((station) => durableStation(station)),
  };
}
