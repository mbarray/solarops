/**
 * Production smoke: login → create station → list → create user → list.
 */
const BASE = process.env.SOLAROPS_BASE || "https://solarops-iota.vercel.app";
const marker = `EdgePlant ${Date.now()}`;
const userEmail = `persist.${Date.now()}@solarops.com`;

function collectCookies(res) {
  const raw = res.headers.getSetCookie?.() ?? [];
  if (raw.length) {
    return raw.map((c) => c.split(";")[0]).join("; ");
  }
  const single = res.headers.get("set-cookie");
  return single ? single.split(",").map((c) => c.split(";")[0].trim()).join("; ") : "";
}

const loginRes = await fetch(`${BASE}/api/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    email: "mohamed@solarops.com",
    password: "admin123",
  }),
});
const loginBody = await loginRes.json().catch(() => ({}));
const cookie = collectCookies(loginRes);
console.log(
  JSON.stringify({
    step: "login",
    status: loginRes.status,
    ok: loginRes.ok,
    hasCookie: Boolean(cookie),
    error: loginBody.error ?? null,
  }),
);
if (!loginRes.ok || !cookie) process.exit(1);

const createStation = await fetch(`${BASE}/api/admin/stations`, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    cookie,
  },
  body: JSON.stringify({
    name: marker,
    location: "Agadir Test",
    capacity_kw: 42,
    panel_count: 100,
    latitude: 30.42,
    longitude: -9.59,
  }),
});
const stationBody = await createStation.json().catch(() => ({}));
console.log(
  JSON.stringify({
    step: "createStation",
    status: createStation.status,
    name: stationBody.station?.name ?? null,
    error: stationBody.error ?? null,
  }),
);
if (!createStation.ok) process.exit(1);

const listStations = await fetch(`${BASE}/api/admin/stations`, {
  headers: { cookie },
});
const stationsJson = await listStations.json();
const stationFound = (stationsJson.stations ?? []).some(
  (s) => s.name === marker,
);
console.log(
  JSON.stringify({
    step: "listStations",
    status: listStations.status,
    count: stationsJson.stations?.length ?? 0,
    found: stationFound,
  }),
);

const createUser = await fetch(`${BASE}/api/admin/users`, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    cookie,
  },
  body: JSON.stringify({
    name: "Persist Tester",
    email: userEmail,
    role: "technician",
    password: "tech1234",
  }),
});
const userBody = await createUser.json().catch(() => ({}));
console.log(
  JSON.stringify({
    step: "createUser",
    status: createUser.status,
    email: userBody.user?.email ?? null,
    error: userBody.error ?? null,
  }),
);
if (!createUser.ok) process.exit(1);

// Re-list after a short delay (cross-isolate + any CDN lag).
await new Promise((r) => setTimeout(r, 1500));
const again = await fetch(`${BASE}/api/admin/stations`, { headers: { cookie } });
const againJson = await again.json();
const stillThere = (againJson.stations ?? []).some((s) => s.name === marker);
console.log(
  JSON.stringify({
    step: "relistStations",
    count: againJson.stations?.length ?? 0,
    found: stillThere,
  }),
);

const listUsers = await fetch(`${BASE}/api/admin/users`, {
  headers: { cookie },
});
const usersJson = await listUsers.json();
const userFound = (usersJson.users ?? []).some((u) => u.email === userEmail);
console.log(
  JSON.stringify({
    step: "listUsers",
    status: listUsers.status,
    count: usersJson.users?.length ?? 0,
    found: userFound,
    pass: stillThere && userFound,
  }),
);
if (!(stillThere && userFound)) process.exit(1);
