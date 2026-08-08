import { normalizeEquipment } from "@/lib/solar/equipment";
import { ensurePlantHardware } from "@/lib/solar/plant-hardware";
import type {
  Role,
  Station,
  StationEquipment,
  StationStatus,
  User,
} from "@/types";
import type { DirectoryState } from "./types";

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

export function deleteStationRecord(
  id: number,
): (state: DirectoryState) => boolean {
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
    if (input.role && input.role !== "admin" && user.role === "admin") {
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
