/**
 * Verify Edge Config directory document survives a write + re-read.
 * Loads env from .env.local (no Next runtime).
 */
import fs from "node:fs";
import { get } from "@vercel/edge-config";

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

loadEnv();

const KEY = "solarops_directory_db";
const id = process.env.EDGE_CONFIG_ID;
const token = process.env.SOLAROPS_EDGE_WRITE_TOKEN;
const teamId = process.env.SOLAROPS_TEAM_ID;
if (!process.env.EDGE_CONFIG || !id || !token) {
  throw new Error("EDGE_CONFIG / EDGE_CONFIG_ID / SOLAROPS_EDGE_WRITE_TOKEN required");
}

const marker = `persist-check-${Date.now()}`;
const payload = {
  version: 1,
  stations: [
    {
      id: 1,
      name: "Agadir 01",
      location: "Agadir",
      capacity_kw: 100,
      status: "online",
      current_output_kw: 0,
      efficiency: 90,
      panel_count: 250,
      commissioned_at: "2023-01-15",
      last_maintenance_at: null,
      latitude: 30.4,
      longitude: -9.5,
      created_at: new Date().toISOString(),
    },
    {
      id: 99,
      name: marker,
      location: "Test",
      capacity_kw: 10,
      status: "online",
      current_output_kw: 0,
      efficiency: 80,
      panel_count: 20,
      commissioned_at: "2026-08-10",
      last_maintenance_at: null,
      latitude: 30.4,
      longitude: -9.5,
      created_at: new Date().toISOString(),
    },
  ],
  users: [
    {
      id: 1,
      email: "mohamed@solarops.com",
      name: "Mohamed",
      role: "admin",
      password_hash: "x",
      created_at: new Date().toISOString(),
    },
  ],
  nextStationId: 100,
  nextUserId: 2,
};

const doc = { version: 1, payload };

const writeRes = await fetch(
  `https://api.vercel.com/v1/edge-config/${id}/items?teamId=${teamId}`,
  {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      items: [{ operation: "upsert", key: KEY, value: doc }],
    }),
  },
);
if (!writeRes.ok) {
  throw new Error(`write failed ${writeRes.status}: ${await writeRes.text()}`);
}

// Edge Config is eventually consistent; brief wait then read.
await new Promise((r) => setTimeout(r, 1500));
const readBack = await get(KEY);
const stations = readBack?.payload?.stations ?? readBack?.stations ?? [];
const found = stations.some((s) => s.name === marker);
console.log(
  JSON.stringify({
    writeOk: true,
    foundCustomStation: found,
    stationCount: stations.length,
    marker,
  }),
);
if (!found) process.exit(1);
