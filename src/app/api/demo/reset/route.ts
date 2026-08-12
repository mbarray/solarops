import { NextResponse } from "next/server";
import { resetDemoScenario } from "@/lib/demo/scenario";
import { getUserFromRequest, requireApiRole } from "@/lib/auth/session";
import { getServerLocale } from "@/lib/i18n/server";
import { revalidateOpsPages } from "@/lib/ops/revalidate-ops";

/** Admin-only: wipe tickets/tasks and leave 5–8 alerts + 1 AI preventive case. */
export async function POST(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  try {
    const locale = await getServerLocale();
    const result = await resetDemoScenario(locale);
    revalidateOpsPages();

    return NextResponse.json({
      ok: true,
      alertId: result.alertId,
      alertIds: result.alertIds,
      alerts: result.alertIds.length,
      tickets: 0,
      tasks: 0,
      aiStations: result.report.stations.length,
      aiRecommendations: result.report.stations.reduce(
        (sum, s) => sum + s.recommendations.length,
        0,
      ),
      demoMode: true,
    });
  } catch (error) {
    console.error("demo reset failed", error);
    const message =
      error instanceof Error ? error.message : "Could not reset demo";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
