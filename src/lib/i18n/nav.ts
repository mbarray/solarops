import type { NavPermissionKey } from "./types";

export const NAV_LABEL_KEY: Record<
  NavPermissionKey,
  keyof import("./types").VisualizationMessages["nav"]
> = {
  dashboard: "dashboard",
  stations: "stations",
  map: "fleetMap",
  alerts: "alerts",
  maintenance: "maintenance",
  tasks: "technicianTasks",
  telemetry: "liveTelemetry",
  users: "users",
};
