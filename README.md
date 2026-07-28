# SolarOps

A full-stack solar station supervision and maintenance platform. Monitor fleet performance, triage alerts, manage work orders, and track technician tasks — all from one dashboard.

## Features

- **Operations Dashboard** — Fleet KPIs, live output, efficiency, and active incidents at a glance
- **Station Monitoring** — Per-station metrics, 12-hour power charts, and status tracking
- **Alert Management** — Severity-based alerts with acknowledge and resolve workflows
- **Maintenance Tickets** — Preventive, corrective, and inspection work orders with priority levels
- **Technician Tasks** — Field task assignments linked to maintenance tickets
- **Live Telemetry** — MQTT ingestion from inverters with WebSocket updates to the dashboard
- **Auth & Roles** — Admin, operator, and technician permissions with session login

## Demo accounts

| Role | Name | Email | Password |
|------|------|-------|----------|
| Admin | Youssef El Amrani | youssef@solarops.com | admin123 |
| Operator | Nadia El Fassi | nadia@solarops.com | operator123 |
| Technician | Mehdi Alaoui | mehdi@solarops.com | tech123 |

Additional technicians: Salma Idrissi (`salma@solarops.com`), Karim Tazi (`karim@solarops.com`) — password: `tech123`

### Role permissions

- **Admin** — Full access including user management (`/admin/users`)
- **Operator** — Dashboard, stations, alerts, maintenance, live telemetry; can triage alerts and advance tickets
- **Technician** — Dashboard, stations (view), assigned tasks only; can start/complete own tasks

## Tech Stack

- [Next.js 16](https://nextjs.org/) (App Router) + TypeScript
- [Tailwind CSS 4](https://tailwindcss.com/)
- SQLite via Node.js built-in [`node:sqlite`](https://nodejs.org/api/sqlite.html) (no native build tools required)
- [MQTT](https://mqtt.org/) ingestion + [WebSocket](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket) broadcast

## Getting Started

**Requirements:** Node.js 22+ (24 LTS recommended — includes built-in SQLite)

```bash
cd Projects/solarops
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The database is created automatically at `data/solarops.db` and seeded with 8 sample solar stations on first run.

### Live telemetry (3 terminals)

```bash
# Terminal 1 — Next.js app
npm run dev

# Terminal 2 — MQTT subscriber + WebSocket hub (port 3001)
npm run telemetry:hub

# Terminal 3 — Simulated inverter data
npm run telemetry:simulate
```

Open **Live Telemetry** in the sidebar or visit `/telemetry` to watch the event stream. The dashboard and station detail pages update in real time via WebSocket.

Copy `.env.example` to `.env.local` to customize MQTT broker URL and WebSocket port.

### Reset demo data

Delete `data/solarops.db` and restart the dev server, or run:

```bash
npm run db:reset
```

### Solar data generation (real weather)

Station readings are generated from a physics-based solar model using real irradiance, temperature, humidity, and wind from [Open-Meteo](https://open-meteo.com/) for the Agadir basin.

```bash
# Fetch 7 days of real weather + regenerate all station readings
npm run db:generate-solar

# Custom range (days)
SOLAR_DAYS=14 npm run db:generate-solar
```

Each station has plant parameters in `station_solar_config` (tilt, azimuth, performance ratio, tracking type, losses). Output is computed as:

**AC power = (POA irradiance / 1000) × capacity × PR × temperature derating × losses × health factor**

On first run (empty DB), a clear-sky model is used until you run `db:generate-solar` for real Open-Meteo data.

## Project Structure

```
src/
├── app/                  # Pages and API routes
│   ├── api/              # REST endpoints (stations, alerts, tickets, tasks)
│   ├── stations/         # Station list & detail views
│   ├── alerts/           # Alert triage
│   ├── maintenance/      # Work order management
│   └── tasks/            # Technician task board
├── components/           # UI components
├── lib/db/               # Database schema, queries, seed data
└── types/                # Shared TypeScript types
```

## API Endpoints

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/dashboard` | Dashboard stats + all stations |
| GET | `/api/stations?id=1` | Single station with readings |
| GET | `/api/alerts` | List alerts (`?status=open`) |
| PATCH | `/api/alerts` | Update alert status |
| GET | `/api/tickets` | List maintenance tickets |
| PATCH | `/api/tickets` | Advance ticket status |
| GET | `/api/tasks` | List technician tasks |
| PATCH | `/api/tasks` | Update task status |
| GET | `/api/telemetry` | Fleet snapshot or station readings |
| POST | `/api/telemetry` | Ingest inverter telemetry payload |

### Telemetry payload

```json
{
  "station_id": 1,
  "power_output_kw": 2180,
  "irradiance": 850,
  "temperature": 34.2,
  "inverter_id": "INV-01A",
  "timestamp": "2026-07-27T12:00:00.000Z"
}
```

**MQTT topic:** `solarops/stations/{station_id}/telemetry`

**WebSocket:** `ws://localhost:3001` — broadcasts `telemetry` events after successful ingestion.

## License

Private — for demonstration and development purposes.
