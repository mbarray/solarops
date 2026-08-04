import { NextResponse } from "next/server";
import {
  getAllStations,
  getDashboardStats,
  getStationReadings,
} from "@/lib/db/queries";
import {
  ingestTelemetry,
  ingestTelemetryBatch,
} from "@/lib/telemetry/ingest";
import type { TelemetryPayload } from "@/types";
import { getUserFromRequest, requireApiRole } from "@/lib/auth/session";

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin", "operator"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  const { searchParams } = new URL(request.url);
  const stationId = searchParams.get("station_id");

  if (stationId) {
    const readings = getStationReadings(Number(stationId), 24);
    return NextResponse.json({ readings });
  }

  const stations = getAllStations();
  const stats = await getDashboardStats();
  return NextResponse.json({
    fleet_output_kw: stats.currentOutputKw,
    stations: stations.map((s) => ({
      id: s.id,
      name: s.name,
      current_output_kw: s.current_output_kw,
      efficiency: s.efficiency,
      status: s.status,
    })),
    updated_at: new Date().toISOString(),
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const payloads: TelemetryPayload[] = Array.isArray(body)
    ? body
    : [body as TelemetryPayload];

  for (const payload of payloads) {
    if (
      typeof payload.station_id !== "number" ||
      typeof payload.power_output_kw !== "number"
    ) {
      return NextResponse.json(
        { error: "Each payload requires station_id and power_output_kw" },
        { status: 400 },
      );
    }
  }

  const events =
    payloads.length === 1
      ? (() => {
          const event = ingestTelemetry(payloads[0]);
          return event ? [event] : [];
        })()
      : ingestTelemetryBatch(payloads);

  if (events.length === 0) {
    return NextResponse.json({ error: "Station not found" }, { status: 404 });
  }

  return NextResponse.json({
    accepted: events.length,
    events,
  });
}
