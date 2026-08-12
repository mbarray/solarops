import { NextResponse } from "next/server";
import { getUserFromRequest, requireApiRole } from "@/lib/auth/session";
import {
  createStation,
  deleteStation,
  listStations,
  updateStation,
} from "@/lib/db/directory-db";
import { withOpsState } from "@/lib/db/ops-store";
import { revalidateDirectoryPages } from "@/lib/ops/revalidate-ops";
import type { StationEquipment, StationStatus } from "@/types";

const STATUSES: StationStatus[] = [
  "online",
  "degraded",
  "offline",
  "maintenance",
];

type StationBody = {
  id?: number;
  name?: string;
  lookupName?: string;
  location?: string;
  capacity_kw?: number;
  panel_count?: number;
  latitude?: number | null;
  longitude?: number | null;
  status?: StationStatus;
  equipment?: Partial<StationEquipment> | null;
};

function parseEquipment(
  raw: Partial<StationEquipment> | null | undefined,
): Partial<StationEquipment> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  return {
    panel_wp: raw.panel_wp,
    panels_per_string: raw.panels_per_string,
    string_count: raw.string_count,
    inverter_count: raw.inverter_count,
    mppt_per_inverter: raw.mppt_per_inverter,
    inverter_rated_kw: raw.inverter_rated_kw,
  };
}

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  const stations = await listStations();
  return NextResponse.json({ stations });
}

export async function POST(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  let body: StationBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const name = body.name?.trim() ?? "";
  const location = body.location?.trim() ?? "";
  const capacity_kw = Number(body.capacity_kw);
  const panel_count = Number(body.panel_count);

  if (!name || !location) {
    return NextResponse.json(
      { error: "Name and location are required" },
      { status: 400 },
    );
  }
  if (!Number.isFinite(capacity_kw) || capacity_kw <= 0) {
    return NextResponse.json(
      { error: "capacity_kw must be a positive number" },
      { status: 400 },
    );
  }
  if (!Number.isFinite(panel_count) || panel_count <= 0) {
    return NextResponse.json(
      { error: "panel_count must be a positive number" },
      { status: 400 },
    );
  }
  if (body.status && !STATUSES.includes(body.status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const latitude =
    body.latitude == null ? 30.4278 : Number(body.latitude);
  const longitude =
    body.longitude == null ? -9.5981 : Number(body.longitude);

  try {
    const station = await createStation({
      name,
      location,
      capacity_kw,
      panel_count,
      latitude: Number.isFinite(latitude) ? latitude : 30.4278,
      longitude: Number.isFinite(longitude) ? longitude : -9.5981,
      status: body.status,
      equipment: parseEquipment(body.equipment),
    });

    revalidateDirectoryPages();
    return NextResponse.json({ station }, { status: 201 });
  } catch (error) {
    console.error("createStation failed", error);
    const message =
      error instanceof Error ? error.message : "Could not create station";
    const status =
      /unauthorized|invalidToken|Edge Config|durable store unavailable/i.test(
        message,
      )
        ? 503
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function PATCH(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  let body: StationBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const id = Number(body.id);
  const name = body.name?.trim() ?? "";
  const lookupName = body.lookupName?.trim() || undefined;
  const location = body.location?.trim() ?? "";
  const capacity_kw = Number(body.capacity_kw);
  const panel_count = Number(body.panel_count);

  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid station id" }, { status: 400 });
  }
  if (!name || !location) {
    return NextResponse.json(
      { error: "Name and location are required" },
      { status: 400 },
    );
  }
  if (!Number.isFinite(capacity_kw) || capacity_kw <= 0) {
    return NextResponse.json(
      { error: "capacity_kw must be a positive number" },
      { status: 400 },
    );
  }
  if (!Number.isFinite(panel_count) || panel_count <= 0) {
    return NextResponse.json(
      { error: "panel_count must be a positive number" },
      { status: 400 },
    );
  }
  if (body.status && !STATUSES.includes(body.status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const latitude =
    body.latitude == null ? null : Number(body.latitude);
  const longitude =
    body.longitude == null ? null : Number(body.longitude);

  try {
    const station = await updateStation(id, {
      name,
      location,
      capacity_kw,
      panel_count,
      latitude: latitude != null && Number.isFinite(latitude) ? latitude : null,
      longitude:
        longitude != null && Number.isFinite(longitude) ? longitude : null,
      status: body.status,
      equipment: parseEquipment(body.equipment),
      lookup_name: lookupName,
    });

    if (!station) {
      return NextResponse.json({ error: "Station not found" }, { status: 404 });
    }

    revalidateDirectoryPages();
    return NextResponse.json({ station });
  } catch (error) {
    console.error("updateStation failed", error);
    const message =
      error instanceof Error ? error.message : "Could not update station";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  const name = searchParams.get("name")?.trim() || undefined;
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid station id" }, { status: 400 });
  }

  try {
    const deleted = await deleteStation(id, { name });
    if (!deleted) {
      return NextResponse.json({ error: "Station not found" }, { status: 404 });
    }

    await withOpsState((state) => {
      const ticketIds = new Set(
        state.tickets
          .filter((t) => Number(t.station_id) === id)
          .map((t) => Number(t.id)),
      );
      // Also clear ops linked by name-matched durable id if id drifted.
      state.tickets = state.tickets.filter((t) => Number(t.station_id) !== id);
      state.tasks = state.tasks.filter(
        (t) => !ticketIds.has(Number(t.ticket_id)),
      );
      if (state.demoAlerts?.length) {
        state.demoAlerts = state.demoAlerts.filter(
          (a) => Number(a.station_id) !== id,
        );
        state.demoAlert = state.demoAlerts[0] ?? null;
      } else if (state.demoAlert && Number(state.demoAlert.station_id) === id) {
        state.demoAlert = null;
      }
      if (state.preventiveReport) {
        state.preventiveReport = {
          ...state.preventiveReport,
          stations: state.preventiveReport.stations.filter(
            (s) => Number(s.station_id) !== id,
          ),
        };
      }
    });

    revalidateDirectoryPages();
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    console.error("deleteStation failed", error);
    const message =
      error instanceof Error ? error.message : "Could not delete station";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
