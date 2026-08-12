# SolarOps — Application Documentation

> Product & engineering reference for the SolarOps supervision platform.  
> Generated from the codebase at `C:\Users\moham\Projects\solarops`.  
> Related hardware catalog: [`docs/pv_hardware_configuration.md`](./pv_hardware_configuration.md).

**Audience:** Mohamed (product owner / operator) and future engineers.  
**Production URL:** [https://solarops-iota.vercel.app](https://solarops-iota.vercel.app)  
**Brand:** Albarray Consulting · SolarOps

---

## Table of contents

1. [Product overview](#1-product-overview)
2. [Tech stack](#2-tech-stack)
3. [Architecture](#3-architecture)
4. [Roles & permissions](#4-roles--permissions)
5. [Features by area](#5-features-by-area)
6. [Data model](#6-data-model)
7. [API reference](#7-api-reference)
8. [Live simulation / solar engine](#8-live-simulation--solar-engine)
9. [i18n](#9-i18n)
10. [PWA](#10-pwa)
11. [Auth & sessions](#11-auth--sessions)
12. [Ops workflows](#12-ops-workflows)
13. [Admin operations](#13-admin-operations)
14. [Environment / deployment](#14-environment--deployment)
15. [Local development](#15-local-development)
16. [Known behaviors / caveats](#16-known-behaviors--caveats)
17. [File map](#17-file-map)

---

## 1. Product overview

**SolarOps** is a full-stack solar station supervision and maintenance platform for a PV fleet in the **Agadir / Souss-Massa** region (Morocco). Operators monitor live production, triage alerts, schedule maintenance, and assign technician field work from one app.

**Albarray Consulting** is the brand owner. The UI surfaces Albarray logos (`public/brand/`, `src/components/brand/AlbarrayLogo.tsx`), Open Graph share images, and metadata branded as “SolarOps · Albarray Consulting”.

### Target fleet

Canonical plant list lives in `src/lib/geo/agadir.ts` (`AGADIR_STATIONS`). Sites are the “01” plants only:

| Station | Capacity | Panels (approx.) |
|---------|----------|------------------|
| Agadir 01 | 100 kW | 250 |
| Aourir 01 | 250 kW | 625 |
| Biougra 01 | 375 kW | 940 |
| Dcheira 01 | 250 kW | 625 |
| Imouzzer 01 | 50 kW | 125 |
| Inezgane 01 | 125 kW | 310 |
| Taroudant 01 | 375 kW | 940 |
| Temsia 01 | 100 kW | 250 |
| Tiznit 01 | 400 kW | 1000 |

Map center: `AGADIR_CENTER` ≈ 30.43°N, 9.60°W. Timezone for solar/ops: **Africa/Casablanca** (UTC+1 year-round).

### What the product does

- Fleet KPIs and live power (physics model + Open-Meteo when available)
- Per-station digital twin (Plant → Inverter → MPPT → String)
- Alert triage → corrective ticket → technician task
- Preventive AI recommendations (rule engine + optional OpenAI)
- Admin directory CRUD for users and stations
- Demo clear / reset for presentations
- Installable PWA with FR/EN UI

---

## 2. Tech stack

| Layer | Choice |
|-------|--------|
| Framework | **Next.js 16.2** App Router (`next@16.2.12`) |
| UI | **React 19**, Tailwind CSS 4, Lucide icons |
| Language | TypeScript 5 |
| Runtime | **Node.js 24.x** (`engines.node` in `package.json`) |
| Hosting | **Vercel** |
| Durable state | **Vercel Blob** (`@vercel/blob`) — `ops/assignments.json`, `ops/directory.json` |
| Local / cold-start DB | **SQLite** via Node built-in `node:sqlite` (`DatabaseSync`) |
| Auth | HMAC-signed httpOnly cookie (`solarops_session`) |
| Maps | **Leaflet** + **react-leaflet** |
| PWA | `src/app/manifest.ts`, `public/sw.js`, install banner |
| i18n | FR (default) / EN message catalogs + `solarops-locale` cookie |
| Weather | Open-Meteo forecast API (live tick + historical generation) |
| Optional LLM | OpenAI via `OPENAI_API_KEY` for preventive scan summaries |
| Optional MQTT | Local scripts (`telemetry:hub`, `telemetry:simulate`) — not required for Vercel live tick |

---

## 3. Architecture

### High-level request flow

```text
Browser (RSC pages + client islands)
    │
    ├─► proxy.ts          cookie gate for HTML routes (not /api)
    │
    ├─► App Router pages  requireUser / requirePermission (server)
    │     └─► queries + directory/ops stores
    │
    └─► /api/*            getUserFromRequest + requireApiRole
          ├─► directory-db     (stations/users → dedicated Blob directory DB)
          ├─► ops-store        (tickets/tasks/alerts → Blob)
          └─► SQLite           (readings, weather, seed bootstrap)
```

### Server vs client components

- **Server components (default):** pages under `src/app/**/page.tsx` load data via `src/lib/db/queries.ts`, wrap UI in `AppShell`, and pass initial props to client widgets.
- **Client components:** live charts, map (`"use client"`), boards (alerts/maintenance/tasks), locale switcher, PWA, admin directory manager, telemetry feed.
- **Root layout** (`src/app/layout.tsx`) calls `ensureDirectoryLoaded()` so each serverless isolate hydrates the dedicated directory DB before RSC reads.

### Proxy / middleware

There is **no** `middleware.ts`. Auth edge gating is in **`src/proxy.ts`** (Next.js 16 proxy convention):

- Redirects unauthenticated HTML navigations to `/login?from=…`
- Always allows `/login` (avoids cookie↔login redirect loops when session verify fails)
- Matcher **skips** `/api/*`, Next internals, PWA assets (`sw.js`, `manifest.webmanifest`, `offline.html`, brand/icons, static images)

API routes enforce auth themselves. Fine-grained role checks happen in page `requirePermission` / API `requireApiRole`.

### Durable state model

| Concern | Authoritative store | Ephemeral / helper |
|---------|---------------------|--------------------|
| Stations + users | **Dedicated directory DB** → Blob `directory/db.json` | SQLite mirror via `syncDirectoryToSqlite` (telemetry FKs only) |
| Tickets, tasks, alert overrides, demo alerts, AI report | Blob `ops/assignments.json` | SQLite seed/bootstrap; alerts table re-seeded on cold start |
| Readings, weather_observations, solar configs | SQLite | Lost on Vercel cold start unless regenerated |
| Sessions | Signed cookie only | `sessions` SQLite table unused for verify |

**Without `BLOB_READ_WRITE_TOKEN`:** both stores fall back to **in-process memory** seeded from SQLite (fine for local single-process `next dev`).

**With Blob:** `withOpsState` / `withDirectoryState` use ETag `ifMatch` retries (up to 8) to reduce lost updates under concurrency.

### Dedicated directory database

Stations and users have their **own dedicated store**, separate from:

- ephemeral SQLite (`node:sqlite` on Vercel `/tmp` — seed/telemetry only)
- the ops Blob (`ops/assignments.json` — tickets/tasks/alerts)

**Module layout**

| Path | Role |
|------|------|
| `src/lib/db/directory-db.ts` | Public CRUD repository: `list/get/create/update/delete` for stations & users |
| `src/lib/db/directory/` | Internals: Blob persistence, Albarray canonical sync, SQLite mirror, record mutators |
| `src/lib/db/directory-store.ts` | Thin compatibility re-export |

Admin APIs (`/api/admin/stations`, `/api/admin/users`) call `directory-db` exclusively.

**Blob path:** `directory/db.json` (primary). On first load, if only the legacy `ops/directory.json` exists, it is read and rewritten to the primary path (one-time migration).

**Why Blob / Redis (not Postgres yet):** Production durability prefers private Vercel Blob (`BLOB_READ_WRITE_TOKEN`). When Blob is suspended or missing, Upstash Redis (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`) is the durable fallback for the same JSON documents. No `DATABASE_URL` / Neon yet.

**Postgres migration path (when ready)**

1. Link Neon (or another Postgres) via Vercel Marketplace → sets `DATABASE_URL` (+ usually `DATABASE_URL_UNPOOLED`).
2. Add a SQL schema for `stations`, `station_equipment` / hardware JSON, and `users` (keep password hashes + roles).
3. Implement a Postgres adapter behind the same `directory-db` CRUD surface; keep Blob as fallback or one-shot import source.
4. Env vars needed: `DATABASE_URL` (required), optionally `DIRECTORY_DB_DRIVER=postgres|blob`.

Do **not** add a second ephemeral SQLite file on Vercel as “durable” storage — cold starts wipe `/tmp`.

### Canonical fleet sync

`syncCanonicalStations` in `src/lib/db/directory/canonical.ts` keeps durable stations aligned with `AGADIR_STATIONS` (add missing “01” sites, refresh geo/capacity/equipment/hardware for matches). Admin-created stations with other names are preserved.

---

## 4. Roles & permissions

Defined in `src/lib/auth/permissions.ts` and `Role` in `src/types/index.ts`.

| Capability | Admin | Operator | Technician |
|------------|:-----:|:--------:|:----------:|
| Dashboard `/` | ✓ | ✓ | ✓ |
| Stations `/stations` | ✓ | ✓ | ✓ |
| Fleet Map `/map` | ✓ | ✓ | ✓ |
| Alerts `/alerts` | ✓ | ✓ | — |
| Maintenance `/maintenance` (+ AI) | ✓ | ✓ | ✓ |
| Technician Tasks `/tasks` | ✓ | ✓ | ✓ (own tasks only) |
| Live Telemetry `/telemetry` | ✓ | ✓ | — |
| Directory `/admin/users` | ✓ | — | — |
| Manage alerts (assign/close) | ✓ | ✓ | — |
| Manage tickets (schedule/status) | ✓ | ✓ | — |
| Update tasks | ✓ | ✓ | ✓ (assigned to self) |
| Ingest telemetry (UI role helper) | ✓ | ✓ | — |
| Clear ops / reset demo / CRUD directory | ✓ | — | — |

Nav items are filtered by `navItemsForRole`. Page access uses `permissionForPath` + `requireUserForPath` in `AppShell` / session helpers.

**Note:** Technicians can open Maintenance (view / limited) but cannot call alert or ticket mutation APIs. Task list is filtered server-side to `technician_name === user.name`.

---

## 5. Features by area

### Dashboard — `/`

- Live fleet stats (`LiveDashboardStats`) refreshed from `/api/dashboard` / live hooks
- Preventive maintenance widget
- Ops panels: recent open alerts + active tickets (`DashboardOpsPanels`)

### Stations — `/stations`, `/stations/[id]`

- Grid of plants with live status/output
- Detail: metrics, daytime power chart, weather panel, equipment card, **PlantHardwareTree** digital twin
- Hardware hierarchy: Plant → weather/grid/transformer/AC/meter → Inverters → MPPT → Strings (+ module datasheet)
- Live twin measurements/health/alarms via `buildPlantTwinLive` (see hardware doc)

### Fleet Map — `/map`

- Leaflet map centered on Agadir basin
- Status-colored markers (`STATUS_MARKER_COLORS`)
- Loading/legend components under `src/components/map/`
- Post-login default redirect target (`/map`); PWA `start_url` also `/map`

### Alerts — `/alerts`

- `AlertsBoard` + `AlertRow` + assign modal
- Assign work → creates corrective ticket + pending task; acknowledges alert
- Close without ticket → resolve alert (cancels linked open ticket if any)
- Durable demo fleet: 5–8 alerts/day (Morocco calendar day seed)

### Maintenance tickets — `/maintenance`

- `MaintenanceBoard`, ticket cards, assignee filter
- Schedule open tickets onto a technician + date
- Status advances with linked tasks (see [Ops workflows](#12-ops-workflows))

### AI preventive maintenance — `/maintenance/ai`

- Risk scoring + recommendations (`src/lib/ai/preventive-maintenance.ts`)
- Demo mode: single Biougra 01 cleaning case from Blob
- Optional LLM polish via `OPENAI_API_KEY`
- Schedule recommendation → preventive ticket + task
- Bulk schedule for high/critical recommendations

### Technician tasks — `/tasks`

- Operators/admins see all; technicians see own
- Start / complete updates task and syncs parent ticket (+ linked alert)

### Telemetry — `/telemetry`

- Live fleet tick via `/api/telemetry/live` (Open-Meteo → model → ingest)
- Historical/snapshot via `/api/telemetry`
- Optional local MQTT hub + simulator scripts for streaming demos

### Admin directory — `/admin/users`

- `AdminDirectoryManager`: users CRUD, stations CRUD, clear ops, reset demo
- Role guide (`AdminRoleGuide`)

### Demo clear / reset

| Action | Effect |
|--------|--------|
| **Clear all** (`POST /api/admin/ops/clear`) | Empty alerts/tickets/tasks; `alertsCleared=true`; no auto-heal |
| **Reset demo** (`POST /api/demo/reset`) | Wipe tickets/tasks; reload 5–8 demo alerts + 1 AI preventive case |

---

## 6. Data model

Primary TypeScript shapes: `src/types/index.ts`, plant twin: `src/types/plant-hardware.ts`.

### Core entities

| Entity | Key fields | Notes |
|--------|------------|-------|
| **User** | id, email, password_hash, name, role, created_at | Roles: `admin` \| `operator` \| `technician` |
| **UserPublic** | id, email, name, role, created_at | Session / API safe |
| **Station** | name, location, capacity_kw, status, current_output_kw, efficiency, panel_count, lat/lng, equipment?, hardware? | Status: online/degraded/offline/maintenance |
| **StationEquipment** | panel_wp, panels_per_string, string_count, inverter_count, mppt_per_inverter, inverter_rated_kw | Compact topology counts |
| **Reading** | station_id, timestamp, power_output_kw, irradiance, temperature | SQLite time series |
| **Alert** | station_id, severity, type, title, message, status, ticket_id? | Severity: critical/warning/info; status: open/acknowledged/resolved |
| **MaintenanceTicket** | station_id, title, priority, status, type, assigned_to, scheduled_date, assigned_at? | Types: preventive/corrective/inspection |
| **TechnicianTask** | ticket_id, technician_name, title, status, due_date, notes | Status: pending/in_progress/completed |
| **StationSolarConfig** | tilt, azimuth, PR, losses, health_factor, tracking | Per-plant physics params |
| **WeatherObservation** | region, ghi/dni/dhi, temps, cloud, source | Cached Open-Meteo / clear-sky |

### Plant hardware twin (`PlantHardware`)

Versioned schema (`version: 2`, `schema_ref: docs/pv_hardware_configuration.md`):

- Plant metadata + `module_spec`
- Balance of plant: weather station, grid, transformer, AC board, energy meter
- `inverters[]` → `mppts[]` → `strings[]`
- Optional `battery_storage`, `ev_chargers`
- `totals` (module/string/mppt/inverter counts)

Runtime builder: `ensurePlantHardware` in `src/lib/solar/plant-hardware.ts`. Catalogs/constants: `src/lib/solar/pv-hardware-config.ts`. Full property tables: **[`docs/pv_hardware_configuration.md`](./pv_hardware_configuration.md)** (do not duplicate here).

### Live twin overlays

`buildPlantTwinLive` adds measurements, health scores, and asset alarms derived from station live metrics + open alerts/tickets (`src/lib/solar/twin-live.ts`).

### Durable Blob payloads

**DirectoryState** (`directory/db.json`, legacy `ops/directory.json`): `{ version: 1, stations, users, nextStationId, nextUserId }`

**OpsState** (`ops/assignments.json`): `{ version: 1, tickets, tasks, nextTicketId, nextTaskId, alertOverrides, demoMode?, preventiveReport?, demoAlerts?, alertsCleared? }`

### SQLite schema (bootstrap)

Created in `src/lib/db/index.ts`: `stations`, `readings`, `alerts`, `maintenance_tickets`, `technician_tasks`, `users`, `sessions` (legacy), `station_solar_config`, `station_equipment`, `weather_observations`, `preventive_ai_reports`, `app_meta`.

On Vercel: DB path is `/tmp/solarops-data/solarops.db` (ephemeral). Locally: `data/solarops.db`.

---

## 7. API reference

Auth: cookie `solarops_session` and/or `Authorization: Bearer <token>`. Proxy does **not** protect `/api`; each route checks roles.

| Method | Route | Auth roles | Purpose |
|--------|-------|------------|---------|
| `POST` | `/api/auth/login` | Public | Authenticate; set session cookie; return `{ user, token }` |
| `POST` | `/api/auth/logout` | Public (cookie optional) | Clear session cookie |
| `GET` | `/api/auth/me` | Any logged-in | Current user |
| `GET` | `/api/dashboard` | admin, operator, technician | `{ stats, stations }` |
| `GET` | `/api/stations` | admin, operator, technician | All stations (+ hardware) |
| `GET` | `/api/stations?id=` | same | Station + readings |
| `GET` | `/api/stations?view=hardware-config` | same | Measurement catalogs / alarm codes |
| `GET` | `/api/stations?id=&view=hardware` | same | Static twin topology |
| `GET` | `/api/stations?id=&view=twin` | same | Hardware + live twin |
| `GET` | `/api/stations?id=&view=inverters` | same | Inverters + live |
| `GET` | `/api/stations?id=&view=alarms` | same | Twin asset alarms |
| `GET` | `/api/alerts` | admin, operator | List (`?status=`) |
| `PATCH` | `/api/alerts` | admin, operator | `action: assign` \| `close` (or status equivalents) |
| `GET` | `/api/tickets` | admin, operator, technician | List tickets |
| `PATCH` | `/api/tickets` | admin, operator | Schedule or update status |
| `GET` | `/api/tasks` | admin, operator, technician | List (tech filtered to self) |
| `PATCH` | `/api/tasks` | admin, operator, technician | Update task status (tech: own only) |
| `GET` | `/api/telemetry` | admin, operator | Fleet snapshot or `?station_id=` readings |
| `POST` | `/api/telemetry` | **None in route** | Ingest one or many telemetry payloads |
| `GET` | `/api/telemetry/live` | admin, operator, technician | Live tick: weather → physics → ingest → events |
| `GET` | `/api/weather` | stations permission | Latest weather (+ optional solar_config) |
| `GET` | `/api/maintenance/ai` | admin, operator, technician | Get preventive report (`?force=1`, `?station_id=`) |
| `POST` | `/api/maintenance/ai` | admin, operator | `run_scan`, `bulk_schedule`, or schedule one recommendation |
| `GET/POST/PATCH/DELETE` | `/api/admin/users` | admin | User directory CRUD |
| `GET/POST/PATCH/DELETE` | `/api/admin/stations` | admin | Station directory CRUD (delete cleans ops for that plant) |
| `POST` | `/api/admin/ops/clear` | admin | Clear all alerts/tickets/tasks |
| `POST` | `/api/demo/reset` | admin | Reset demo scenario |

### Alert PATCH shapes (conceptual)

- **Assign:** `{ id, action: "assign", assigned_to, scheduled_date, notes? }`
- **Close:** `{ id, action: "close" }` or `{ id, status: "resolved" }`

### Ticket PATCH shapes

- **Schedule:** `{ id, action: "schedule", assigned_to, scheduled_date, notes? }`
- **Status:** `{ id, status: "in_progress" | "completed" | … }`

### Telemetry ingest body

```json
{
  "station_id": 1,
  "power_output_kw": 85.2,
  "irradiance": 800,
  "temperature": 34.1,
  "inverter_id": "INV-01",
  "timestamp": "2026-08-04T12:00:00.000Z",
  "status": "online"
}
```

Array body accepted for batch ingest. **Security note:** `POST /api/telemetry` currently has no role check in the route (ingestion is open to callers who can reach the deployment). Prefer network restrictions or adding auth if exposing publicly.

After mutations that change ops boards, handlers call `revalidateOpsPages()` / `revalidateDirectoryPages()`.

---

## 8. Live simulation / solar engine

### Morocco time

`src/lib/solar/morocco-time.ts`:

- `MOROCCO_UTC_OFFSET_H = 1`
- `moroccoCalendarDay` — stable YYYY-MM-DD in Africa/Casablanca (demo alert count seed)
- `moroccoLocalHour` / `moroccoHourFromIso` — fractional/local hour for curves and station-ops

### Physics & curves

| Module | Role |
|--------|------|
| `solar/model.ts` | Zenith/elevation, clear-sky GHI, AC power from POA × capacity × PR × temp/losses/health |
| `solar/daytime.ts` | Expected daily shape / production hours |
| `solar/realistic-curve.ts` | Minute-resolution chart curves with cloud drift noise |
| `solar/generate.ts` | Seed / regenerate readings (1 day on Vercel cold start, 7 local) |
| `solar/weather-fetch.ts` | Open-Meteo history with clear-sky fallback |
| `solar/config.ts` | Defaults for plant solar params |
| `solar/equipment.ts` | Derive/normalize compact equipment from capacity & panel count |
| `solar/station-ops.ts` | Time-varying status: planned maintenance windows, transient faults, degraded derate |
| `solar/live-metrics.ts` | Night zeroing, efficiency, active station counts, fleet sum |
| `solar/twin-live.ts` | Live digital-twin measurements & alarms |
| `solar/fleet-sim.ts` | Client/fleet simulation helpers |
| `telemetry/live-fleet.ts` | Server live tick: Open-Meteo → ops multiplier → ingest batch |
| `telemetry/ingest.ts` | Persist reading + patch in-memory directory metrics |

### Live tick path

`GET /api/telemetry/live` → `runLiveTelemetryTick()`:

1. `ensureDirectoryLoaded`
2. Fetch Agadir weather (Open-Meteo; fallback clear-sky)
3. Per station: solar config + `resolveDynamicStationOps` × weather → power
4. `ingestTelemetryBatch`
5. Return events + weather snapshot

Client hooks: `useLiveFleet`, `useLiveStation`, `useFleetSolarSimulation`, `useStationSolarSimulation`, `useTelemetry`, `useSolarDaytime`.

---

## 9. i18n

### Locale storage

- Cookie / localStorage key: **`solarops-locale`** (`en` \| `fr`)
- Default: **`fr`** (`DEFAULT_LOCALE` in `src/lib/i18n/messages/index.ts`)
- Server: `getServerLocale()` reads cookie for RSC + APIs that localize demo strings
- Client: `LocaleProvider` syncs cookie ↔ localStorage and `router.refresh()` on mismatch

### Catalogs

- Types: `src/lib/i18n/types.ts` (`VisualizationMessages`)
- Messages: `src/lib/i18n/messages/fr.ts`, `en.ts`
- Sections include: `common`, `pwa`, `nav`, `station`, `equipment`, `hardware`, `status`, `pages`, `alerts`, `maintenance`, `tasks`, `telemetry`, `auth`, `admin`, …
- Date formatting: `src/lib/i18n/date.ts` (date-fns `fr` / `enUS`)
- Nav label helper: `src/lib/i18n/nav.ts`

### PageHeader pattern

`src/components/layout/PageHeader.tsx` resolves `titleKey` / `descriptionKey` against the **client** message catalog so titles track the locale switcher (RSC-only strings would stay FR otherwise). Pages pass keys like `pages.dashboardTitle` into `AppShell`.

### What localizes vs what stays stable

| Localizes | Locale-stable |
|-----------|---------------|
| UI chrome, nav, buttons, empty states | Numeric KPIs (kW, %, counts) |
| Demo alert titles/messages via `localizeDemoText` | Station names / geo identifiers |
| Demo AI report text (FR/EN builders) | IDs, ISO timestamps (formatted for display) |
| Status / sun-phase labels | Hardware IDs, protocols, alarm codes |

Known residual risk: some server-seeded French ops strings (e.g. follow-up ticket titles `Suivi — …`) are mapped in `localizeDemoText` but **arbitrary user-entered** titles are not auto-translated.

---

## 10. PWA

| Piece | Location | Behavior |
|-------|----------|----------|
| Manifest | `src/app/manifest.ts` → `/manifest.webmanifest` | name SolarOps, `start_url: /map`, standalone, dark theme `#020617`, FR lang |
| Service worker | `public/sw.js` | Precache offline + icons; network-first navigations; SWR for static; **never cache `/api` or `/login`** |
| Register | `PwaRegister` | Registers in production or localhost |
| Install UX | `PwaInstallBanner` | `beforeinstallprompt`; dismiss via sessionStorage |
| Offline page | `public/offline.html` | Fallback when navigation fails offline |
| Icons | `public/icons/*` | 192/512/maskable + apple-touch |
| Headers | `next.config.ts` | SW + manifest `must-revalidate`; `Service-Worker-Allowed: /` |

Scripts: `npm run pwa:icons`, `npm run pwa:share`.

---

## 11. Auth & sessions

### Mechanism

1. Login verifies email/password against directory (Blob cache or SQLite)
2. `createSignedSessionToken` — HMAC-SHA256 over base64url JSON (`id`, `email`, `name`, `role`, `exp`) using `SESSION_SECRET` or `SOLAROPS_SESSION_SECRET` (fallback demo secret for local only)
3. Cookie `solarops_session`: httpOnly, SameSite=Lax, Secure on production/Vercel, **7-day** maxAge
4. Verify is stateless — works across serverless instances without shared session DB
5. Logout clears cookie only (`deleteSession` is a no-op)

Helpers: `src/lib/auth/session.ts`, `signed-session.ts`, `password.ts`, `users.ts`.

### Seed / demo users

Seeded only when the users table is empty (`seedUsers` in `src/lib/auth/users.ts`). Passwords below are **demo credentials** already present in seed/README — not production secrets:

| Role | Name | Email | Password |
|------|------|-------|----------|
| Admin | Youssef El Amrani | youssef@solarops.com | admin123 |
| Admin | Mohamed Barray | mohamed@solarops.com | admin123 |
| Operator | Malak Barray | malak@solarops.com | admin123 |
| Operator | Nadia El Fassi | nadia@solarops.com | operator123 |
| Technician | Mehdi Alaoui | mehdi@solarops.com | tech123 |
| Technician | Salma Idrissi | salma@solarops.com | tech123 |
| Technician | Karim Tazi | karim@solarops.com | tech123 |

On Vercel with Blob directory, durable users may diverge from local SQLite seed after admin CRUD; Blob is authoritative once loaded.

---

## 12. Ops workflows

Canonical lifecycle documented in `src/lib/ops/status-sync.ts`:

### Alert → ticket → task

1. **Assign work** (Alerts UI / `PATCH /api/alerts` assign)  
   Alert → `acknowledged` + `ticket_id`  
   Ticket → `scheduled` (corrective) + assignee/date  
   Task → `pending` for that technician
2. **Close alert without ticket**  
   Alert → `resolved`  
   Linked open ticket (if any) → cancelled
3. **Technician Start**  
   Task → `in_progress` · Ticket → `in_progress`
4. **Technician Complete**  
   Task → `completed` · Ticket → `completed` · linked Alert → `resolved`  
   Optional **follow-up ticket** auto-opened (unless `alertsCleared`)

### Schedule from Maintenance / AI

- Open ticket + technician + date → ticket `scheduled` + task `pending`
- AI recommendation schedule creates **preventive** ticket similarly

### Status sync / healing

`reconcileTicketTaskSync` in ops-store:

- Derives ticket status from linked tasks
- Demotes orphan `scheduled` tickets with no assignee/tasks back to `open`
- Heals cases where tasks completed but ticket stayed scheduled

### Clear vs reset demo

| | Clear | Reset demo |
|---|-------|------------|
| Alerts | Gone | 5–8 open demo alerts |
| Tickets/tasks | Gone | Empty |
| AI report | Cleared | One Biougra cleaning case |
| Auto-heal alerts | Disabled (`alertsCleared`) | Enabled (`demoMode`) |

---

## 13. Admin operations

UI: `/admin/users` → `AdminDirectoryManager`.

### Directory CRUD

Repository: `src/lib/db/directory-db.ts` (Blob-backed dedicated directory DB).

- **Users:** create/update/delete; cannot delete self; cannot demote/delete last admin; unique emails; password min 6 chars
- **Stations:** create/update/delete; default lat/lng Agadir if omitted; regenerates plant hardware twin; deleting a station also prunes that plant’s tickets/tasks/demo alerts/AI station rows in ops Blob

### Clear ops

`POST /api/admin/ops/clear` → `clearAllOpsWork()` — SQLite deletes + empty Blob ops with `alertsCleared: true`.

### Reset demo

`POST /api/demo/reset` → `resetDemoScenario(locale)` — durable demo fleet + preventive report; boards ready for a walkthrough.

---

## 14. Environment / deployment

### Platform

- Deployed on **Vercel** (production URL above; also used as default `metadataBase` fallback in `layout.tsx`)
- Node **24.x**
- `serverExternalPackages: ["node:sqlite"]` in `next.config.ts`

### Important env var **names** (values not documented here)

| Variable | Role |
|----------|------|
| `BLOB_READ_WRITE_TOKEN` | Enables durable Blob directory DB + ops (preferred when store is active) |
| `EDGE_CONFIG` / `EDGE_CONFIG_ID` / `SOLAROPS_EDGE_WRITE_TOKEN` / `SOLAROPS_TEAM_ID` | Edge Config durable fallback for directory + ops JSON |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Optional Redis durable fallback (preferred over Edge Config when set) |
| `DATABASE_URL` | (Future) Neon/Postgres for directory tables — not linked yet |
| `SESSION_SECRET` | HMAC session signing (preferred) |
| `SOLAROPS_SESSION_SECRET` | Alternate session secret name |
| `NEXT_PUBLIC_SITE_URL` | Canonical site URL for metadata |
| `VERCEL` / `VERCEL_URL` / `VERCEL_PROJECT_PRODUCTION_URL` | Platform-injected |
| `OPENAI_API_KEY` | Optional LLM for preventive scans |
| `OPENAI_MODEL` | Optional model override (default `gpt-4o-mini`) |
| `NODE_ENV` | Cookie Secure flag / SW registration |
| `SOLAR_DAYS` | Days for `db:generate-solar` script |

See `.env.example` for local MQTT demo vars and Blob token notes.

### Blob paths

- `directory/db.json` — dedicated stations & users directory DB (primary)
- `ops/directory.json` — legacy directory path (auto-migrated on read)
- `ops/assignments.json` — tickets, tasks, demo alerts, AI report

Private Blob access; writes use `allowOverwrite` + optional strong ETag.

---

## 15. Local development

**Requirements:** Node.js 22+ (24 LTS recommended for built-in SQLite).

```bash
npm install
npm run dev          # next dev -H 0.0.0.0 → http://localhost:3000
```

DB auto-creates at `data/solarops.db` and seeds stations/users/alerts on first empty run.

### Scripts (`package.json`)

| Script | Purpose |
|--------|---------|
| `dev` | Dev server on all interfaces |
| `build` / `start` | Production build & serve |
| `lint` | ESLint |
| `db:reset` | Delete/recreate SQLite demo DB |
| `db:migrate-agadir` | Geo/fleet migration helper |
| `db:migrate-names` | Moroccan name migration |
| `db:migrate-emails` | Email migration |
| `db:generate-solar` | Regenerate readings from Open-Meteo |
| `pwa:icons` / `pwa:share` | Generate PWA/OG assets |
| `telemetry:hub` | Local MQTT→WS hub (port 3001) |
| `telemetry:simulate` | Simulated inverter publisher |

Optional 3-terminal live MQTT demo: `dev` + `telemetry:hub` + `telemetry:simulate` (see README). Vercel live UI primarily uses `/api/telemetry/live` instead.

Without Blob token, ops/directory mutations stay in process memory — restart loses durable ops unless you only use SQLite paths.

---

## 16. Known behaviors / caveats

1. **Serverless SQLite is ephemeral** on Vercel (`/tmp`). Readings/weather reset on cold starts; durable truth for directory is **Blob `directory/db.json`**; ops stay on **Blob `ops/assignments.json`**.
2. **Alerts in SQLite alone are not durable** — ops Blob holds `demoAlerts` + `alertOverrides`.
3. **Multi-admin concurrency:** ETag retries mitigate lost updates; last attempt may force overwrite. Rapid dual editors can still race.
4. **`POST /api/telemetry` is unauthenticated** in code — treat as a public ingest surface unless gated at the edge.
5. **Proxy only gates HTML** — APIs must check roles (they do, except telemetry POST).
6. **Login always allowed** even with a cookie — intentional to avoid black-screen redirect loops.
7. **Canonical station sync** can remove non-“01” plants from the durable directory.
8. **Follow-up tickets** after completion are French by default (localized on read when matching known patterns).
9. **i18n gaps:** user-authored free text; some SSR chrome historically lagged client locale (mitigated by `PageHeader` keys + cookie sync). Keep `fr.ts` / `en.ts` / `types.ts` in lockstep when adding strings.
10. **Demo mode vs clear:** after clear, boards stay empty until reset demo — `ensureDemoAlertFleet` respects `alertsCleared`.
11. **MQTT/WebSocket hub** is a local-dev path; production live path is HTTP polling of `/api/telemetry/live`.
12. **Default session secret** exists for demos — set a real `SESSION_SECRET` in production.
13. **Hardware twin backfill:** loading directory without `hardware` regenerates twins and may rewrite Blob when backfill detected.

---

## 17. File map

### `src/app/`

| Path | Role |
|------|------|
| `layout.tsx` | Root HTML, fonts, metadata, directory hydrate, providers |
| `manifest.ts` | Web app manifest |
| `page.tsx` | Dashboard |
| `login/page.tsx` | Sign-in UI |
| `map/page.tsx` | Fleet map |
| `stations/page.tsx` | Station list |
| `stations/[id]/page.tsx` | Station detail + twin |
| `alerts/page.tsx` | Alert board |
| `maintenance/page.tsx` | Tickets board |
| `maintenance/ai/page.tsx` | Preventive AI UI |
| `tasks/page.tsx` | Technician tasks |
| `telemetry/page.tsx` | Live telemetry |
| `admin/users/page.tsx` | Directory admin |
| `api/**/route.ts` | REST endpoints (see §7) |

### `src/components/`

| Path | Role |
|------|------|
| `admin/` | Directory manager, role guide |
| `alerts/` | Alert board, row, assign modal |
| `brand/` | Albarray logo |
| `dashboard/` | Ops summary panels |
| `i18n/` | Locale provider, switcher, client providers |
| `layout/` | AppShell, Sidebar, PageHeader, UserMenu |
| `maintenance/` | Boards, tickets, AI widgets/forms |
| `map/` | Leaflet map, legend, loading |
| `ops/` | Assignment process guide |
| `pwa/` | SW register, install banner |
| `stations/` | Cards, grid, hardware tree, weather, equipment |
| `tasks/` | Task row, technician assignments view |
| `telemetry/` | Charts, live stats, feed |
| `ui/` | Shared controls (StatusBadge, PasswordField, …) |

### `src/lib/`

| Path | Role |
|------|------|
| `auth/` | Sessions, permissions, passwords, users |
| `db/` | SQLite, seed, queries, directory-db + directory/, ops-store |
| `demo/` | Demo alert templates, clear/reset scenario |
| `geo/` | Agadir fleet seed + map colors |
| `i18n/` | Locales, messages, dates, format |
| `ops/` | Status sync, ticket status helpers, revalidate |
| `solar/` | Physics, curves, hardware, twin-live, station-ops |
| `telemetry/` | Ingest + live fleet tick |
| `ai/` | Preventive analysis, scans, LLM, localize report |
| `utils.ts` | `cn` and misc helpers |
| `refresh-interval.ts` | Client refresh timing |

### `src/hooks/`

Live fleet/station simulation and telemetry subscriptions for client islands.

### `src/types/`

Shared domain types + plant-hardware twin interfaces.

### Repo root (selected)

| Path | Role |
|------|------|
| `src/proxy.ts` | Auth gate for page navigations |
| `next.config.ts` | SQLite externalization, PWA cache headers |
| `public/sw.js` | Service worker |
| `public/brand/`, `public/icons/`, `public/og/` | Branding & PWA assets |
| `scripts/` | DB reset/migrate, solar generate, PWA assets, MQTT tools |
| `docs/pv_hardware_configuration.md` | PV hardware catalog (source of truth) |
| `docs/SOLAROPS_APPLICATION.md` | This document |
| `README.md` | Quickstart (partially older; prefer this doc for Blob/ops) |

---

## Appendix A — Pages inventory (verified)

| Route | File |
|-------|------|
| `/` | `src/app/page.tsx` |
| `/login` | `src/app/login/page.tsx` |
| `/map` | `src/app/map/page.tsx` |
| `/stations` | `src/app/stations/page.tsx` |
| `/stations/[id]` | `src/app/stations/[id]/page.tsx` |
| `/alerts` | `src/app/alerts/page.tsx` |
| `/maintenance` | `src/app/maintenance/page.tsx` |
| `/maintenance/ai` | `src/app/maintenance/ai/page.tsx` |
| `/tasks` | `src/app/tasks/page.tsx` |
| `/telemetry` | `src/app/telemetry/page.tsx` |
| `/admin/users` | `src/app/admin/users/page.tsx` |

## Appendix B — API inventory (verified)

All `src/app/api/**/route.ts` files enumerated in §7. No additional route folders were found beyond: `auth`, `dashboard`, `stations`, `alerts`, `tickets`, `tasks`, `telemetry` (+ `live`), `weather`, `maintenance/ai`, `admin/users`, `admin/stations`, `admin/ops/clear`, `demo/reset`.

---

*End of SolarOps application documentation.*
