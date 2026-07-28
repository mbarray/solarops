import { NextResponse } from "next/server";
import { getAllStations, getDashboardStats } from "@/lib/db/queries";
import { getUserFromRequest, requireApiRole } from "@/lib/auth/session";

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin", "operator", "technician"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  const stats = getDashboardStats();
  const stations = getAllStations();
  return NextResponse.json({ stats, stations });
}
