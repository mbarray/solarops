import type { Role } from "@/types";

/** Canonical demo accounts — always restorable after Blob/SQLite fallback. */
export const DEMO_USERS: ReadonlyArray<{
  email: string;
  password: string;
  name: string;
  role: Role;
}> = [
  {
    email: "youssef@solarops.com",
    password: "admin123",
    name: "Youssef El Amrani",
    role: "admin",
  },
  {
    email: "mohamed@solarops.com",
    password: "admin123",
    name: "Mohamed Barray",
    role: "admin",
  },
  {
    email: "malak@solarops.com",
    password: "admin123",
    name: "Malak Barray",
    role: "operator",
  },
  {
    email: "nadia@solarops.com",
    password: "operator123",
    name: "Nadia El Fassi",
    role: "operator",
  },
  {
    email: "mehdi@solarops.com",
    password: "tech123",
    name: "Mehdi Alaoui",
    role: "technician",
  },
  {
    email: "salma@solarops.com",
    password: "tech123",
    name: "Salma Idrissi",
    role: "technician",
  },
  {
    email: "karim@solarops.com",
    password: "tech123",
    name: "Karim Tazi",
    role: "technician",
  },
];
