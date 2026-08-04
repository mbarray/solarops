import { NextResponse } from "next/server";
import type { PreventiveRecommendation } from "@/lib/ai/preventive-maintenance";
import { getPreventiveReport, runPreventiveScan } from "@/lib/ai/run-preventive-scan";
import { createMaintenanceTicket } from "@/lib/db/queries";
import { getUserFromRequest, requireApiRole } from "@/lib/auth/session";
import { getServerLocale } from "@/lib/i18n/server";
import { revalidateOpsPages } from "@/lib/ops/revalidate-ops";

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin", "operator", "technician"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  const { searchParams } = new URL(request.url);
  const stationIdParam = searchParams.get("station_id");
  const stationId = stationIdParam ? Number(stationIdParam) : undefined;
  const force = searchParams.get("force") === "1";
  const locale = await getServerLocale();

  const report = await getPreventiveReport({
    force,
    stationId: stationId && Number.isFinite(stationId) ? stationId : undefined,
    locale,
  });

  return NextResponse.json(report);
}

export async function POST(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin", "operator"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  let body: {
    action?: string;
    station_id?: number;
    title?: string;
    description?: string;
    priority?: string;
    suggested_days?: number;
    scheduled_date?: string;
    assigned_to?: string;
    notes?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const locale = await getServerLocale();

  if (body.action === "run_scan") {
    const report = await runPreventiveScan({ locale, useLlm: true });
    return NextResponse.json(report);
  }

  if (body.action === "bulk_schedule") {
    const report = await getPreventiveReport({ force: true, locale });
    const created: unknown[] = [];
    const seen = new Set<string>();

    for (const station of report.stations) {
      if (!["critical", "high"].includes(station.risk_level)) continue;
      for (const rec of station.recommendations) {
        if (!["critical", "high"].includes(rec.priority)) continue;
        const key = rec.id;
        if (seen.has(key)) continue;
        seen.add(key);
        const ticket = await scheduleFromRecommendation(
          station.station_id,
          rec,
        );
        created.push(ticket);
      }
    }

    return NextResponse.json({ created: created.length, tickets: created });
  }

  const {
    station_id,
    title,
    description,
    priority,
    suggested_days,
    scheduled_date,
    assigned_to,
    notes,
  } = body;

  if (!station_id || !title || !description) {
    return NextResponse.json(
      { error: "station_id, title, and description required" },
      { status: 400 },
    );
  }

  if (!assigned_to?.trim() || !scheduled_date) {
    return NextResponse.json(
      { error: "scheduled_date and assigned_to required" },
      { status: 400 },
    );
  }

  try {
    const ticket = await scheduleFromRecommendation(Number(station_id), {
      title,
      description,
      priority: (priority ?? "medium") as PreventiveRecommendation["priority"],
      suggested_days: suggested_days ?? 14,
      scheduled_date,
      assigned_to: assigned_to.trim(),
      notes,
    });
    revalidateOpsPages();
    return NextResponse.json({ ticket });
  } catch (error) {
    console.error("scheduleFromRecommendation failed", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Could not schedule ticket",
      },
      { status: 500 },
    );
  }
}

async function scheduleFromRecommendation(
  stationId: number,
  rec: Pick<
    PreventiveRecommendation,
    "title" | "description" | "priority" | "suggested_days"
  > & {
    scheduled_date?: string;
    assigned_to?: string;
    notes?: string;
  },
) {
  const scheduled =
    rec.scheduled_date ??
    new Date(
      Date.now() + (rec.suggested_days ?? 14) * 24 * 60 * 60 * 1000,
    ).toISOString();

  return createMaintenanceTicket({
    station_id: stationId,
    title: rec.title,
    description: rec.description,
    priority: rec.priority,
    type: "preventive",
    scheduled_date: scheduled,
    assigned_to: rec.assigned_to,
    notes: rec.notes,
  });
}
