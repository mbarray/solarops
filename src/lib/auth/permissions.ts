import type { Role } from "@/types";

export type Permission =
  | "dashboard"
  | "stations"
  | "map"
  | "alerts"
  | "maintenance"
  | "tasks"
  | "telemetry"
  | "users";

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  admin: [
    "dashboard",
    "stations",
    "map",
    "alerts",
    "maintenance",
    "tasks",
    "telemetry",
    "users",
  ],
  operator: [
    "dashboard",
    "stations",
    "map",
    "alerts",
    "maintenance",
    "tasks",
    "telemetry",
  ],
  technician: ["dashboard", "stations", "map", "tasks", "maintenance"],
};

export function canAccess(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function canManageAlerts(role: Role): boolean {
  return role === "admin" || role === "operator";
}

export function canManageTickets(role: Role): boolean {
  return role === "admin" || role === "operator";
}

export function canManageTasks(role: Role): boolean {
  return true;
}

export function canIngestTelemetry(role: Role): boolean {
  return role === "admin" || role === "operator";
}

export function navItemsForRole(role: Role) {
  const items = [
    { href: "/", permission: "dashboard" as Permission, label: "Dashboard" },
    { href: "/stations", permission: "stations" as Permission, label: "Stations" },
    { href: "/map", permission: "map" as Permission, label: "Fleet Map" },
    { href: "/alerts", permission: "alerts" as Permission, label: "Alerts" },
    { href: "/maintenance", permission: "maintenance" as Permission, label: "Maintenance" },
    { href: "/tasks", permission: "tasks" as Permission, label: "Technician Tasks" },
    { href: "/telemetry", permission: "telemetry" as Permission, label: "Live Telemetry" },
    { href: "/admin/users", permission: "users" as Permission, label: "Users" },
  ];
  return items.filter((item) => canAccess(role, item.permission));
}

export function permissionForPath(path: string): Permission | null {
  if (path === "/") return "dashboard";
  if (path.startsWith("/stations")) return "stations";
  if (path.startsWith("/map")) return "map";
  if (path.startsWith("/alerts")) return "alerts";
  if (path.startsWith("/maintenance")) return "maintenance";
  if (path.startsWith("/tasks")) return "tasks";
  if (path.startsWith("/telemetry")) return "telemetry";
  if (path.startsWith("/admin/users")) return "users";
  return null;
}
