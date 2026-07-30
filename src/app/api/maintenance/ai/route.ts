import { NextResponse } from "next/server";
import {
  analyzeStationPreventive,
  buildFleetSummary,
  readingPerformanceMetrics,
  type PreventiveMaintenanceReport,
} from "@/lib/ai/preventive-maintenance";
import { enrichReportWithLlm } from "@/lib/ai/llm-summary";
import {
  createMaintenanceTicket,
  getAllAlerts,
  getAllStations,
  getAllTickets,
  getStationReadings,
  getStationSolarConfig,
} from "@/lib/db/queries";
import { getUserFromRequest, requireApiRole } from "@/lib/auth/session";

async function buildReport(stationId?: number): Promise<PreventiveMaintenanceReport> {
  const stations = getAllStations().filter((s) =>
    stationId ? s.id === stationId : true,
  );
  const alerts = getAllAlerts();
  const tickets = getAllTickets();

  const insights = stations.map((station) => {
    const config = getStationSolarConfig(station.id);
    const readings = getStationReadings(station.id, 48);
    const pr = config?.performance_ratio ?? 0.82;
    const metrics = readingPerformanceMetrics(
      readings.map((r) => ({
        power_output_kw: r.power_output_kw,
        irradiance: r.irradiance,
        capacity_kw: station.capacity_kw,
      })),
      station.capacity_kw,
      pr,
    );

    return analyzeStationPreventive({
      station,
      config,
      alerts,
      tickets,
      readingEfficiencyAvg: metrics.efficiencyAvg,
      readingPerformanceRatio: metrics.performanceRatio,
    });
  });

  insights.sort((a, b) => b.risk_score - a.risk_score);

  const base: PreventiveMaintenanceReport = {
    generated_at: new Date().toISOString(),
    model: "solarops-predictive-v1",
    fleet_summary: buildFleetSummary(insights),
    stations: insights,
  };

  return enrichReportWithLlm(base);
}

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin", "operator", "technician"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  const { searchParams } = new URL(request.url);
  const stationIdParam = searchParams.get("station_id");
  const stationId = stationIdParam ? Number(stationIdParam) : undefined;

  const report = await buildReport(
    stationId && Number.isFinite(stationId) ? stationId : undefined,
  );
  return NextResponse.json(report);
}

export async function POST(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin", "operator"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  let body: {
    station_id?: number;
    title?: string;
    description?: string;
    priority?: string;
    suggested_days?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { station_id, title, description, priority, suggested_days } = body;
  if (!station_id || !title || !description) {
    return NextResponse.json(
      { error: "station_id, title, and description required" },
      { status: 400 },
    );
  }

  const scheduled = new Date(
    Date.now() + (suggested_days ?? 14) * 24 * 60 * 60 * 1000,
  ).toISOString();

  const ticket = createMaintenanceTicket({
    station_id: Number(station_id),
    title,
    description,
    priority: priority ?? "medium",
    type: "preventive",
    scheduled_date: scheduled,
  });

  return NextResponse.json({ ticket });
}
