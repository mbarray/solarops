/**
 * Seed Edge Config directory document with demo users + a minimal station set.
 * Full canonical fleet is filled by syncCanonicalStations on app load.
 */
import fs from "node:fs";
import crypto from "node:crypto";

function loadEnv() {
  const text = fs.readFileSync(".env.local", "utf8");
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const i = line.indexOf("=");
    const key = line.slice(0, i);
    let value = line.slice(i + 1);
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

loadEnv();

const demoUsers = [
  ["youssef@solarops.com", "admin123", "Youssef El Amrani", "admin"],
  ["mohamed@solarops.com", "admin123", "Mohamed Barray", "admin"],
  ["malak@solarops.com", "admin123", "Malak Barray", "operator"],
  ["nadia@solarops.com", "operator123", "Nadia El Fassi", "operator"],
  ["mehdi@solarops.com", "tech123", "Mehdi Alaoui", "technician"],
];

const users = demoUsers.map((row, idx) => ({
  id: idx + 1,
  email: row[0],
  password_hash: hashPassword(row[1]),
  name: row[2],
  role: row[3],
  created_at: new Date().toISOString(),
}));

const payload = {
  version: 1,
  stations: [],
  users,
  nextStationId: 1,
  nextUserId: users.length + 1,
};

const doc = { version: 1, payload };
const id = process.env.EDGE_CONFIG_ID;
const token = process.env.SOLAROPS_EDGE_WRITE_TOKEN;
const teamId = process.env.SOLAROPS_TEAM_ID;

const res = await fetch(
  `https://api.vercel.com/v1/edge-config/${id}/items?teamId=${teamId}`,
  {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      items: [
        { operation: "upsert", key: "solarops_directory_db", value: doc },
        {
          operation: "upsert",
          key: "solarops_ops_assignments",
          value: {
            version: 1,
            payload: {
              version: 1,
              tickets: [],
              tasks: [],
              nextTicketId: 1,
              nextTaskId: 1,
              alertOverrides: {},
              demoMode: false,
              preventiveReport: null,
              demoAlerts: null,
              demoAlert: null,
              alertsCleared: false,
            },
          },
        },
      ],
    }),
  },
);
const text = await res.text();
console.log(
  JSON.stringify({
    ok: res.ok,
    status: res.status,
    users: users.length,
    body: text.slice(0, 200),
  }),
);
if (!res.ok) process.exit(1);
