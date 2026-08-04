import { NextResponse } from "next/server";
import { getUserFromRequest, requireApiRole } from "@/lib/auth/session";
import { runLiveTelemetryTick } from "@/lib/telemetry/live-fleet";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Live fleet tick: Open-Meteo weather → physics model → DB ingest → events. */
export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin", "operator", "technician"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  try {
    const { events, weather } = await runLiveTelemetryTick();
    const { searchParams } = new URL(request.url);
    const stationId = searchParams.get("station_id");
    const filtered = stationId
      ? events.filter((e) => e.station_id === Number(stationId))
      : events;

    return NextResponse.json({
      events: filtered,
      weather,
      updated_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[telemetry/live]", err);
    return NextResponse.json(
      { error: "Live telemetry tick failed" },
      { status: 500 },
    );
  }
}
