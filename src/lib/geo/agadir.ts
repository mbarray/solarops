import { deriveEquipmentDefaults } from "@/lib/solar/equipment";
import type { Station } from "@/types";

/** Souss-Massa region fleet centered on Agadir, Morocco */
export const AGADIR_CENTER = { lat: 30.4278, lng: -9.5981 } as const;

type StationSeed = Omit<Station, "id" | "created_at" | "equipment">;

function withEquipment(seed: StationSeed): Omit<Station, "id" | "created_at"> {
  return {
    ...seed,
    equipment: deriveEquipmentDefaults(seed.capacity_kw, seed.panel_count),
  };
}

/** Canonical fleet — only site "01" plants. */
export const AGADIR_STATIONS: Omit<Station, "id" | "created_at">[] = [
  withEquipment({
    name: "Agadir 01",
    location: "Agadir",
    capacity_kw: 100,
    status: "online",
    current_output_kw: 0,
    efficiency: 90,
    panel_count: 250,
    commissioned_at: "2023-01-15",
    last_maintenance_at: "2026-05-10",
    latitude: 30.4278,
    longitude: -9.5981,
  }),
  withEquipment({
    name: "Aourir 01",
    location: "Aourir",
    capacity_kw: 250,
    status: "online",
    current_output_kw: 0,
    efficiency: 90,
    panel_count: 625,
    commissioned_at: "2023-03-18",
    last_maintenance_at: "2026-04-12",
    latitude: 30.4925,
    longitude: -9.6363,
  }),
  withEquipment({
    name: "Biougra 01",
    location: "Biougra",
    capacity_kw: 375,
    status: "online",
    current_output_kw: 0,
    efficiency: 88,
    panel_count: 940,
    commissioned_at: "2022-06-10",
    last_maintenance_at: "2026-01-25",
    latitude: 30.2144,
    longitude: -9.3708,
  }),
  withEquipment({
    name: "Dcheira 01",
    location: "Dcheira",
    capacity_kw: 250,
    status: "online",
    current_output_kw: 0,
    efficiency: 91,
    panel_count: 625,
    commissioned_at: "2022-07-14",
    last_maintenance_at: "2026-03-08",
    latitude: 30.385,
    longitude: -9.512,
  }),
  withEquipment({
    name: "Imouzzer 01",
    location: "Imouzzer",
    capacity_kw: 50,
    status: "online",
    current_output_kw: 0,
    efficiency: 90,
    panel_count: 125,
    commissioned_at: "2023-09-08",
    last_maintenance_at: "2026-04-02",
    latitude: 30.6714,
    longitude: -9.4822,
  }),
  withEquipment({
    name: "Inezgane 01",
    location: "Inezgane",
    capacity_kw: 125,
    status: "online",
    current_output_kw: 0,
    efficiency: 89,
    panel_count: 310,
    commissioned_at: "2022-09-22",
    last_maintenance_at: "2026-02-18",
    latitude: 30.3558,
    longitude: -9.5369,
  }),
  withEquipment({
    name: "Taroudant 01",
    location: "Taroudant",
    capacity_kw: 375,
    status: "online",
    current_output_kw: 0,
    efficiency: 88,
    panel_count: 940,
    commissioned_at: "2021-11-05",
    last_maintenance_at: "2026-07-20",
    latitude: 30.4703,
    longitude: -8.877,
  }),
  withEquipment({
    name: "Temsia 01",
    location: "Temsia",
    capacity_kw: 100,
    status: "online",
    current_output_kw: 0,
    efficiency: 90,
    panel_count: 250,
    commissioned_at: "2022-12-01",
    last_maintenance_at: "2025-11-20",
    latitude: 30.365,
    longitude: -9.415,
  }),
  withEquipment({
    name: "Tiznit 01",
    location: "Tiznit",
    capacity_kw: 400,
    status: "online",
    current_output_kw: 0,
    efficiency: 91,
    panel_count: 1000,
    commissioned_at: "2021-11-30",
    last_maintenance_at: "2026-04-12",
    latitude: 29.6974,
    longitude: -9.7316,
  }),
];

export const STATUS_MARKER_COLORS: Record<string, string> = {
  online: "#22c55e",
  degraded: "#f59e0b",
  offline: "#ef4444",
  maintenance: "#3b82f6",
};
